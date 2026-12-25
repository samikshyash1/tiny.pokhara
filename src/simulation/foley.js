// Procedural foley. Every renderer here is pure: a sample rate and a random source in, a
// Float32Array out. The mixer renders each one once per AudioContext and replays the buffers,
// so ticks only start small buffer sources instead of building sounds from oscillators.

const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));
const span=(random,low,high)=>low+random()*(high-low);

// RBJ cookbook coefficients. The bandpass has a 0 dB peak so Q never changes its level.
function biquad(type,frequency,q,rate){
  const f=clamp(frequency,10,rate*.45),w=2*Math.PI*f/rate,cos=Math.cos(w),alpha=Math.sin(w)/(2*q),a0=1+alpha;
  const b=type==='lowpass'?[(1-cos)/2,1-cos,(1-cos)/2]:type==='highpass'?[(1+cos)/2,-(1+cos),(1+cos)/2]:[alpha,0,-alpha];
  return [b[0]/a0,b[1]/a0,b[2]/a0,-2*cos/a0,(1-alpha)/a0];
}

// Filters in place. A looping buffer is run through twice so its seam carries the settled state.
function filter(samples,type,frequency,q,rate,loop=false){
  const [b0,b1,b2,a1,a2]=biquad(type,frequency,q,rate);
  let x1=0,x2=0,y1=0,y2=0;
  for(let pass=loop?2:1;pass>0;pass--){
    for(let i=0;i<samples.length;i++){
      const x=samples[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;
      x2=x1;x1=x;y2=y1;y1=y;
      if(pass===1) samples[i]=y;
    }
  }
  return samples;
}

function normalize(samples,peak=.9){
  let top=0;
  for(const sample of samples) top=Math.max(top,Math.abs(sample));
  if(top>0) for(let i=0;i<samples.length;i++) samples[i]*=peak/top;
  return samples;
}

function noise(length,random=Math.random){
  const samples=new Float32Array(length);
  for(let i=0;i<length;i++) samples[i]=random()*2-1;
  return samples;
}

// Adds a burst at a sample offset; looping buffers wrap it around their end.
function add(out,burst,at,gain=1,wrap=false){
  const length=out.length;
  for(let i=0;i<burst.length;i++){
    let j=at+i;
    if(wrap) j=(j%length+length)%length;
    else if(j>=length) break;
    if(j>=0) out[j]+=burst[i]*gain;
  }
  return out;
}

// Fades both ends so one-shots never click.
function edges(samples,rate,tail=.012){
  const head=Math.min(samples.length,Math.ceil(rate*.0015)),end=Math.min(samples.length,Math.ceil(rate*tail));
  for(let i=0;i<head;i++) samples[i]*=i/head;
  for(let i=0;i<end;i++) samples[samples.length-1-i]*=i/end;
  return samples;
}

// A noise burst shaped by a fast attack and exponential decay, optionally band limited.
function hit(rate,random,{length,decay,low=0,high=0,center=0,q=1,attack=.0008}){
  const n=Math.max(2,Math.floor(rate*length)),burst=noise(n,random);
  if(center) filter(burst,'bandpass',center,q,rate);
  if(low) filter(burst,'highpass',low,.7,rate);
  if(high) filter(burst,'lowpass',high,.7,rate);
  const fall=Math.exp(-1/(decay*rate));
  let level=1;
  for(let i=0;i<n;i++){
    burst[i]*=Math.min(1,i/(attack*rate))*level;
    level*=fall;
  }
  return burst;
}

// A decaying partial. Steady tones use a two-multiply recurrence; glides integrate phase.
function ring(rate,{length,frequency,decay,end=frequency,phase=0}){
  const n=Math.max(2,Math.floor(rate*length)),out=new Float32Array(n),fall=Math.exp(-1/(decay*rate));
  let level=1;
  if(end===frequency){
    const w=2*Math.PI*clamp(frequency,1,rate*.45)/rate,c=2*Math.cos(w);
    let y1=Math.sin(phase-w),y2=Math.sin(phase-2*w);
    for(let i=0;i<n;i++){
      const y=c*y1-y2;
      y2=y1;y1=y;
      out[i]=y*level;
      level*=fall;
    }
  } else {
    let p=phase;
    for(let i=0;i<n;i++){
      out[i]=Math.sin(p)*level;
      p+=2*Math.PI*clamp(frequency*(end/frequency)**(i/n),1,rate*.45)/rate;
      level*=fall;
    }
  }
  return out;
}

// ---- Footsteps ---------------------------------------------------------------------------------

export function stepInterval(speed){
  return clamp(.62-.06*Math.abs(speed||0),.28,.56);
}

// A walking step is a heel strike (grit, sole scuff and a soft thud through the body) and the
// sole rolling onto the toe about 90 ms later. Running lands on the forefoot, harder and shorter.
export function footstep(rate,{run=false,random=Math.random}={}){
  const out=new Float32Array(Math.floor(rate*(run?.17:.24)));
  add(out,hit(rate,random,{length:.06,decay:span(random,.006,.011)*(run?1.3:1),low:span(random,180,260),high:span(random,1900,2600)}),0);
  add(out,ring(rate,{length:.09,frequency:span(random,74,96)*(run?1.15:1),end:span(random,48,62),decay:run?.022:.016}),0,run?.8:.55);
  const toe=Math.floor(rate*(run?span(random,.035,.055):span(random,.075,.115)));
  add(out,hit(rate,random,{length:.04,decay:span(random,.004,.008),low:span(random,450,700),high:span(random,2200,2800)}),toe,run?.35:span(random,.4,.6));
  // A few grains of sand and gravel under the sole.
  for(let k=Math.floor(span(random,2,6));k>0;k--)
    add(out,hit(rate,random,{length:.004,decay:.0006,low:2000,high:5000}),Math.floor(rate*span(random,.003,.09)),span(random,.05,.14));
  return normalize(edges(out,rate),.9);
}

// Wet ground: a short wash of spray and a couple of little droplets.
export function splash(rate,random=Math.random){
  const out=new Float32Array(Math.floor(rate*.16));
  add(out,hit(rate,random,{length:.13,decay:.025,low:900,high:4500,attack:.004}),0,.6);
  for(let k=Math.floor(span(random,2,4));k>0;k--){
    const f=span(random,900,1500);
    add(out,ring(rate,{length:.03,frequency:f,end:f*span(random,1.6,2.1),decay:.007}),Math.floor(rate*span(random,.005,.08)),span(random,.2,.45));
  }
  return normalize(edges(out,rate),.8);
}

// ---- Engines -----------------------------------------------------------------------------------

// Firing rate of each rendered loop at its reference rpm. A four-stroke fires every second turn
// per cylinder, so a four cylinder at 1200 rpm fires 40 times a second and a single at 3000, 25.
export const engines={
  // Toyota Hiace style diesel: heavy exhaust thump, injector knock and a ticking valve train.
  diesel:{firing:40,rpm:1200,cylinders:4,pulse:.0016,body:[[92,.014,.5],[185,.01,.42],[340,.006,.26]],knock:[2600,.0014,.9],tick:[3900,.0006,.22],bed:[700,.2],spread:.12},
  // Small petrol hatchback or taxi: smoother, almost no knock.
  petrol:{firing:40,rpm:1200,cylinders:4,pulse:.0014,body:[[128,.01,.5],[260,.008,.36],[520,.004,.16]],knock:[3000,.0008,.08],tick:[4200,.0005,.05],bed:[950,.12],spread:.06},
  // 125-150 cc single: a sharp bark per firing, muffler buzz and uneven pulses.
  bike:{firing:25,rpm:3000,cylinders:1,pulse:.0009,body:[[165,.009,.7],[410,.006,.48]],knock:[1700,.003,.5],tick:[3600,.0007,.15],bed:[2200,.1],spread:.2},
};

export function engineLoop(rate,name,random=Math.random,seconds=1.6){
  const spec=engines[name],length=Math.floor(rate*seconds);
  const count=Math.max(spec.cylinders,Math.round(seconds*spec.firing/spec.cylinders)*spec.cylinders);
  const out=new Float32Array(length),period=length/count,cycle=period/rate;
  // Each cylinder keeps a slightly different strength, which gives the engine its lope.
  const cylinders=Array.from({length:spec.cylinders},()=>1+(random()-.5)*spec.spread);
  const pulse=new Float32Array(Math.ceil(period*1.5));
  for(let i=0;i<pulse.length;i++){const t=i/rate/spec.pulse;pulse[i]=t*Math.exp(1-t);}
  for(let k=0;k<count;k++){
    const at=Math.round(k*period+(random()-.5)*period*.04);
    const gain=cylinders[k%spec.cylinders]*(1+(random()-.5)*spec.spread);
    add(out,pulse,at,gain,true);
    for(const [f,decay,level] of spec.body)
      add(out,ring(rate,{length:cycle*1.5,frequency:f*(1+(random()-.5)*.04),decay}),at,gain*level,true);
    const [knock,knockDecay,knockLevel]=spec.knock,[tick,tickDecay,tickLevel]=spec.tick,[bed,bedLevel]=spec.bed;
    add(out,hit(rate,random,{length:.008,decay:knockDecay,center:knock*(1+(random()-.5)*.3),q:1.2}),at+Math.round(rate*.0015),gain*knockLevel,true);
    add(out,hit(rate,random,{length:.004,decay:tickDecay,center:tick,q:1.5}),at+Math.round(period/2),tickLevel*(.7+random()*.6),true);
    add(out,hit(rate,random,{length:cycle,decay:cycle*.45,center:bed,q:.8,attack:.001}),at,gain*bedLevel,true);
  }
  // Below 45 Hz there is only pressure that small speakers cannot play and the limiter would chase.
  filter(out,'highpass',45,.7,rate,true);
  return normalize(out,.9);
}

// Tyres and road: a loop of rolling low rumble with a little grit on top.
export function roadNoise(rate,random=Math.random,seconds=2.3){
  const length=Math.floor(rate*seconds),rumble=filter(noise(length,random),'lowpass',90,.7,rate,true);
  const grit=filter(noise(length,random),'lowpass',520,.6,rate,true);
  normalize(rumble,1);
  normalize(grit,1);
  for(let i=0;i<length;i++) rumble[i]=rumble[i]*.8+grit[i]*.45;
  return normalize(filter(rumble,'highpass',30,.7,rate,true),.9);
}

// Gear ratios in metres per second per 1000 rpm, with gentle shift points.
export const vehicles={
  Microbus:{engine:'diesel',idle:750,top:3200,gears:[1.95,3.3,5.3,7.5,9.7],up:2300,down:1100,pitch:1},
  Delivery:{engine:'diesel',idle:750,top:3200,gears:[1.85,3.2,5.2,7.4,9.6],up:2300,down:1100,pitch:.94},
  Bus:{engine:'diesel',idle:650,top:2600,gears:[1.6,2.9,4.8,7,9.5],up:1900,down:950,pitch:.8},
  Car:{engine:'petrol',idle:800,top:5500,gears:[2.1,3.8,5.9,8.2,10.6],up:2800,down:1300,pitch:1},
  Taxi:{engine:'petrol',idle:850,top:5500,gears:[2.1,3.8,5.9,8.2,10.6],up:3000,down:1300,pitch:1.06},
  Motorcycle:{engine:'bike',idle:1400,top:8500,gears:[1,1.6,2.2,2.8,3.4],up:6000,down:3000,pitch:1},
  Scooter:{engine:'bike',idle:1600,top:8000,cvt:true,pitch:1.12},
};

// The gear and engine speed for a road speed; the previous gear gives the shifts hysteresis.
export function drivetrain(kind,speed,gear=1){
  const spec=vehicles[kind]??vehicles.Car,v=Math.abs(speed||0);
  if(spec.cvt) return {gear:1,rpm:v<.15?spec.idle:clamp(3600+v*520,3600,spec.top)};
  const rpm=g=>1000*v/spec.gears[g-1];
  let g=clamp(Math.round(gear)||1,1,spec.gears.length);
  while(g<spec.gears.length && rpm(g)>spec.up) g++;
  while(g>1 && rpm(g)<spec.down) g--;
  // The clutch slips above idle while pulling away.
  return {gear:g,rpm:clamp(Math.max(v>.15?spec.idle*1.45:spec.idle,rpm(g)),spec.idle,spec.top)};
}

// Playback rate, brightness and level of an engine loop. Load is 0 off the throttle, 1 flat out.
export function engineTone(kind,rpm,load,{inside=false,distance=0,shifting=false}={}){
  const spec=vehicles[kind]??vehicles.Car,reference=engines[spec.engine].rpm;
  const climb=clamp((rpm-spec.idle)/(spec.top-spec.idle),0,1),pull=shifting?0:clamp(load,0,1);
  const cutoff=inside?420+380*climb+200*pull:(800+2300*climb+900*pull)/(1+Math.max(0,distance-6)*.03);
  return {engine:spec.engine,rate:rpm/reference*spec.pitch,cutoff,level:(.42+.38*pull+.2*climb)*(shifting?.55:1)};
}

// ---- Microbus cabin ----------------------------------------------------------------------------

// Loose panels and seat frames buzzing over the road: a quick run of small metal ticks.
export function rattle(rate,random=Math.random){
  const out=new Float32Array(Math.floor(rate*span(random,.25,.45)));
  for(let at=0;at<out.length-rate*.03;at+=Math.floor(rate*span(random,.012,.045))){
    const gain=span(random,.3,1)*(1-at/out.length*.5);
    for(let k=0;k<2;k++) add(out,ring(rate,{length:.03,frequency:span(random,900,2800),decay:span(random,.004,.012)}),at,gain);
  }
  return normalize(edges(out,rate),.8);
}

// A creak is stick-slip: a train of tiny impulses at a drifting rate ringing a panel resonance.
export function creak(rate,random=Math.random){
  const seconds=span(random,.35,.7),length=Math.floor(rate*seconds),clicks=new Float32Array(length);
  const start=span(random,35,60),end=start*span(random,.7,1.5);
  for(let at=0;at<length;){
    const x=at/length;
    clicks[at]+=Math.sin(Math.PI*x)**.7*(.6+random()*.4);
    at+=Math.max(1,Math.round(rate/(start+(end-start)*x)*(1+(random()-.5)*.25)));
  }
  const wood=filter(clicks.slice(),'bandpass',span(random,650,1100),6,rate);
  filter(clicks,'bandpass',span(random,1500,2300),8,rate);
  for(let i=0;i<length;i++) wood[i]+=clicks[i]*.5;
  return normalize(edges(wood,rate,.03),.8);
}

// The khalasi's palm on the sheet-metal side of the van: a smack and the panel's low boom.
export function slap(rate,random=Math.random){
  const out=new Float32Array(Math.floor(rate*.4));
  add(out,hit(rate,random,{length:.03,decay:.004,center:span(random,1100,1500),q:.9}),0,.7);
  for(const [f,decay,gain] of [[span(random,82,96),.09,.9],[span(random,150,175),.07,.55],[span(random,240,270),.05,.35],[span(random,390,430),.04,.22],[span(random,600,680),.03,.12]])
    add(out,ring(rate,{length:.4,frequency:f,decay,phase:random()*6}),0,gain);
  return normalize(edges(out,rate,.05),.9);
}

// The sliding door rolling on its track: a low rumble with roller bumps.
export function doorRoll(rate,random=Math.random,seconds=.72){
  const length=Math.floor(rate*seconds),out=filter(filter(noise(length,random),'lowpass',700,.7,rate),'highpass',90,.7,rate);
  normalize(out,.6);
  const bump=span(random,18,26);
  for(let at=Math.floor(rate*.03);at<length;at+=Math.floor(rate/bump*span(random,.85,1.15)))
    add(out,hit(rate,random,{length:.012,decay:.002,center:1600,q:1.2}),at,span(random,.15,.35));
  for(let i=0;i<length;i++){
    const t=i/rate;
    out[i]*=Math.min(1,t/.08)*(1-.3*t/seconds)*(.75+.25*Math.sin(2*Math.PI*7*t));
  }
  return normalize(edges(out,rate,.04),.7);
}

// The door reaching its stop: latch click and the body's thud.
export function doorThunk(rate,random=Math.random){
  const out=new Float32Array(Math.floor(rate*.4));
  add(out,hit(rate,random,{length:.01,decay:.002,center:2500,q:1.5}),0,.5);
  add(out,hit(rate,random,{length:.01,decay:.002,center:3200,q:1.5}),Math.floor(rate*.008),.3);
  for(const [f,decay,gain] of [[span(random,70,85),.07,1],[span(random,135,150),.05,.5],[span(random,220,240),.035,.3]])
    add(out,ring(rate,{length:.38,frequency:f,decay}),0,gain);
  return normalize(edges(out,rate,.04),.9);
}

// ---- Horns -------------------------------------------------------------------------------------

// What a horn plays. Disc horns are buzzy diaphragms whose sound is shaped by a horn resonance,
// so every plan names a waveform, a formant, a drive into saturation and a small pitch wobble.
export function hornPlan(kind,random=Math.random){
  if(kind==='Motorcycle' || kind==='Scooter'){
    const f=kind==='Scooter'?span(random,430,480):span(random,380,430),taps=random()<.4?2:1,step=span(random,.17,.22);
    return {wave:'square',formant:span(random,2100,2500),q:2.4,bright:4200,drive:1.2,level:.22,wobble:span(random,5,8),cents:9,
      notes:Array.from({length:taps},(_,i)=>({at:i*step,length:span(random,.09,.16),freqs:[f]}))};
  }
  if(['Microbus','Bus','Delivery'].includes(kind)){
    if(random()<.22){
      // The tune horns fitted to Nepali and Indian buses.
      const sa=span(random,470,560),tunes=[[0,4,7,12,7],[0,2,4,7,4,0],[7,7,9,7,4],[0,4,7,4,0,4,7]];
      const tune=tunes[Math.floor(random()*tunes.length)],step=span(random,.15,.19);
      return {wave:'sawtooth',formant:1500,q:1.6,bright:3800,drive:1.1,level:.2,wobble:5.5,cents:6,
        notes:tune.map((semi,i)=>({at:i*step,length:step*(i===tune.length-1?2.2:.82),freqs:[sa*2**(semi/12)]}))};
    }
    const f=kind==='Bus'?span(random,205,230):span(random,240,270),length=span(random,.42,.8),taps=random()<.3?2:1;
    return {wave:'sawtooth',formant:span(random,950,1150),q:1.3,bright:3200,drive:1.8,level:.38,wobble:span(random,4,6),cents:7,
      notes:Array.from({length:taps},(_,i)=>({at:i*(length*.45+.16),length:taps>1 && !i?length*.45:length,freqs:[f,f*1.26]}))};
  }
  const f=span(random,395,430),long=random()<.4,taps=!long && random()<.45?2:1;
  return {wave:'sawtooth',formant:span(random,1750,2050),q:1.6,bright:4000,drive:1.5,level:.3,wobble:span(random,5,7),cents:8,
    notes:Array.from({length:taps},(_,i)=>({at:i*.24,length:long?span(random,.45,.7):span(random,.14,.22),freqs:[f,f*1.19]}))};
}

// ---- Street life -------------------------------------------------------------------------------

// Level and air absorption for a sound some distance away; walls and glass muffle it inside.
export function distanceTone(distance,inside=false){
  const d=Math.max(0,distance||0);
  return {gain:1/(1+d*.05),cutoff:clamp(16000/(1+d/22),700,16000)*(inside?.3:1)};
}

// A sawtooth glottal source with period jitter and alternating pulse strength (roughness).
function voiced(rate,random,length,pitch,{jitter=.05,rough=.7,breath=.35}={}){
  const out=new Float32Array(length);
  let phase=0,wobble=1,amp=1,cycle=0;
  for(let i=0;i<length;i++){
    phase+=pitch(i/length)*wobble/rate;
    if(phase>=1){
      phase-=1;
      cycle++;
      wobble=1+(random()-.5)*jitter;
      amp=(cycle%2?rough:1)*(1+(random()-.5)*.2);
    }
    out[i]=(1-2*phase)*amp+(random()*2-1)*breath;
  }
  return out;
}

// One harsh, nasal "kaa" of a house crow.
export function caw(rate,random=Math.random){
  const seconds=span(random,.26,.4),length=Math.floor(rate*seconds);
  const f0=span(random,520,640),rise=span(random,1.05,1.15),fall=span(random,.78,.88);
  // The call rises a little, then sags as it ends.
  const source=voiced(rate,random,length,x=>x<.3?f0*(1+(rise-1)*x/.3):f0*(rise+(fall-rise)*(x-.3)/.7),{jitter:.06,rough:.72,breath:.35});
  const a=filter(source.slice(),'bandpass',span(random,1150,1350),4,rate);
  const b=filter(source.slice(),'bandpass',span(random,1850,2150),5,rate);
  const c=filter(source,'bandpass',span(random,2800,3200),6,rate);
  const out=new Float32Array(length);
  for(let i=0;i<length;i++){
    const t=i/rate;
    out[i]=(a[i]+.8*b[i]+.35*c[i])*Math.min(1,t/.025)*Math.min(1,(seconds-t)/.07)*(1-.25*Math.sin(2*Math.PI*35*t)**2);
  }
  return normalize(edges(out,rate),.9);
}

// A dog's "woof", meant to be heard from a few lanes away.
export function bark(rate,random=Math.random){
  const seconds=span(random,.13,.2),length=Math.floor(rate*seconds),high=span(random,420,520),low=span(random,240,300);
  const source=voiced(rate,random,length,x=>high*(low/high)**x,{jitter:.08,rough:.8,breath:.5});
  const a=filter(source.slice(),'bandpass',span(random,600,800),2.5,rate);
  const b=filter(source,'bandpass',span(random,1300,1600),3,rate);
  const out=new Float32Array(length);
  for(let i=0;i<length;i++){
    const t=i/rate;
    out[i]=(a[i]+.6*b[i])*Math.min(1,t/.008)*Math.exp(-t/(seconds*.35));
  }
  return normalize(edges(out,rate),.9);
}

// A bronze temple bell: inharmonic partials, the strong ones as slowly beating pairs, and a
// bright strike. Each partial is rendered only until it has died away.
export function bell(rate,random=Math.random,frequency=span(random,560,720)){
  const seconds=3.6,length=Math.floor(rate*seconds),out=new Float32Array(length);
  for(const [ratio,gain,decay] of [[.5,.22,2.6],[1,1,2],[1.19,.45,1.5],[1.5,.32,1.1],[2,.4,.9],[2.52,.18,.6],[3.01,.12,.45]]){
    const tail=Math.min(seconds,decay*6),pair=gain>=.4;
    add(out,ring(rate,{length:tail,frequency:frequency*ratio,decay,phase:random()*6}),0,pair?gain/2:gain);
    if(pair) add(out,ring(rate,{length:tail,frequency:frequency*ratio+span(random,.4,1.2),decay,phase:random()*6}),0,gain/2);
  }
  add(out,hit(rate,random,{length:.02,decay:.003,low:2500}),0,.15);
  return normalize(edges(out,rate,.4),.8);
}

// A pressure-cooker whistle from a kitchen: steam hiss and a rising whistle shaken by the weight.
export function cooker(rate,random=Math.random){
  const seconds=span(random,2,2.8),length=Math.floor(rate*seconds),hiss=filter(noise(length,random),'bandpass',span(random,2300,2700),2.5,rate);
  normalize(hiss,1);
  const start=span(random,1700,1900),top=span(random,2300,2700),shake=span(random,11,16),out=new Float32Array(length);
  let phase=0,drift=0;
  for(let i=0;i<length;i++){
    const t=i/rate;
    if(i%64===0) drift=drift*.9+(random()-.5)*6;
    phase+=2*Math.PI*((t<.5?start+(top-start)*t/.5:top)+drift)/rate;
    const swell=Math.min(1,t*t/.16)*Math.min(1,(seconds-t)/.12),wobble=1-.35*(.5+.5*Math.sin(2*Math.PI*shake*t));
    out[i]=(hiss[i]*.55+(Math.sin(phase)+.3*Math.sin(2*phase))*.6)*swell*wobble;
  }
  return normalize(edges(out,rate),.8);
}

// Small birds: a bulbul's quick whistled phrase or a run of sparrow chirps, with a weak second
// harmonic and fast pitch flutter so they are not pure sine tones.
export function chirp(rate,random=Math.random,kind=random()<.5?'bulbul':'sparrow'){
  const bulbul=kind==='bulbul',count=Math.floor(bulbul?span(random,3,5):span(random,3,7));
  const notes=Array.from({length:count},()=>bulbul
    ?{length:span(random,.07,.13),from:span(random,1500,2300),to:span(random,1900,3100),gap:span(random,.03,.08),harmonic:.18}
    :{length:span(random,.03,.05),from:span(random,4800,5600),to:span(random,3000,3600),gap:span(random,.06,.12),harmonic:.1});
  const out=new Float32Array(Math.floor(rate*notes.reduce((sum,n)=>sum+n.length+n.gap,0))+1);
  let at=0;
  for(const n of notes){
    const length=Math.floor(rate*n.length),flutter=span(random,25,40);
    let phase=0;
    for(let i=0;i<length && at+i<out.length;i++){
      const x=i/length,t=i/rate;
      const f=(n.from+(n.to-n.from)*Math.sin(Math.PI*x/2))*(1+.02*Math.sin(2*Math.PI*flutter*t));
      phase+=2*Math.PI*clamp(f,1,rate*.45)/rate;
      out[at+i]+=(Math.sin(phase)+n.harmonic*Math.sin(2*phase)+(bulbul?0:.08*(random()*2-1)))*Math.sin(Math.PI*x)**1.5;
    }
    at+=Math.floor(rate*(n.length+n.gap));
  }
  return normalize(out,.8);
}

// ---- Outdoor acoustics -------------------------------------------------------------------------

// The impulse response of a Pokhara street: discrete early reflections off the shop fronts on
// either side (a different set per ear), then a short diffuse tail off the far facades that
// darkens as it decays, because walls and air soak up the highs first. No direct sound: the dry
// path is mixed separately. Returns [left,right].
export function streetImpulse(rate,random=Math.random,seconds=1.1){
  const length=Math.floor(rate*seconds),ears=[new Float32Array(length),new Float32Array(length)];
  ears.forEach((ear,side)=>{
    // Facades 3 to 14 m away, first and second order bounces.
    for(let k=0;k<9;k++){
      const at=Math.floor(rate*(.006+k*.0075+random()*.006+side*.002));
      if(at<length) ear[at]+=(random()<.5?-1:1)/(1+k*.45);
    }
    // The tail decays about 60 dB in a second, and its corner frequency slides from about
    // 9 kHz down to 1.5 kHz. Both envelopes advance by one multiply per sample.
    const start=Math.floor(rate*.018),rise=rate*.012,fall=Math.exp(-7.2/rate),darken=Math.exp(-5/rate);
    let low=0,level=.08,bright=7500;
    for(let i=start;i<length;i++){
      const w=2*Math.PI*(1500+bright)/rate,a=w/(1+w);
      low+=a*((random()*2-1)-low);
      ear[i]+=low*level*Math.min(1,(i-start)/rise);
      level*=fall;
      bright*=darken;
    }
    edges(ear,rate,.08);
  });
  return ears;
}

// Many voices layered into a seamless stereo loop: the indistinct talk of a crowded street.
// Each phrase is a slice of a clip, resampled to a slightly different pitch, panned, dulled by a
// distance lowpass and wrapped around the loop end so the seam never shows. `voices` are mono
// Float32Arrays at `sourceRate`; returns [left,right] at `rate`, levelled to a fixed RMS.
// wallaSteps yields after every phrase so a caller can spread the work over several frames.
export function walla(...args){
  const steps=wallaSteps(...args);
  let step;
  do step=steps.next(); while(!step.done);
  return step.value;
}
export function* wallaSteps(voices,sourceRate,rate,random=Math.random,{seconds=15,density=4.5}={}){
  const length=Math.floor(rate*seconds),out=[new Float32Array(length),new Float32Array(length)];
  if(!voices.length) return out;
  // Phrases last about 2.3 s, so this keeps `density` people talking at once on average.
  const gap=2.3/density;
  for(let at=0;at<seconds;at+=gap*(.4+random()*1.2)){
    const voice=voices[Math.floor(random()*voices.length)];
    const pitch=.86+random()*.26,step=pitch*sourceRate/rate;
    const span=Math.min(voice.length-1,Math.floor(sourceRate*(1.2+random()*2.2)));
    const from=Math.floor(random()*Math.max(1,voice.length-1-span)),count=Math.floor(span/step);
    const angle=(random()*1.7-.85+1)*Math.PI/4,gain=.35+random()*.65;
    const left=Math.cos(angle)*gain,right=Math.sin(angle)*gain;
    const a=1-Math.exp(-2*Math.PI*(900+random()*1900)/rate),fade=Math.max(1,Math.floor(rate*.08));
    const [l,r]=out;
    let low=0,k=Math.floor(at*rate)%length;
    for(let i=0;i<count;i++){
      const p=from+i*step,j=p|0,x=voice[j]+(voice[j+1]-voice[j])*(p-j);
      low+=a*(x-low);
      const y=low*(i<fade?i/fade:count-i<fade?(count-i)/fade:1);
      l[k]+=y*left;
      r[k]+=y*right;
      if(++k===length) k=0;
    }
    yield;
  }
  let energy=0;
  for(const ear of out) for(const sample of ear) energy+=sample*sample;
  const scale=energy?.1/Math.sqrt(energy/(2*length)):0;
  for(const ear of out) for(let i=0;i<length;i++) ear[i]*=scale;
  return out;
}

// ---- Web Audio glue ----------------------------------------------------------------------------

// Long or dull sounds render at a lower rate; the context resamples them on playback.
export const renderRate=(ctx,full=false)=>full || ctx.sampleRate<32000?ctx.sampleRate:Math.round(ctx.sampleRate/2);

export function toBuffer(ctx,samples,rate=ctx.sampleRate){
  const buffer=ctx.createBuffer(1,samples.length,rate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

export function toStereo(ctx,[left,right],rate=ctx.sampleRate){
  const buffer=ctx.createBuffer(2,left.length,rate);
  buffer.getChannelData(0).set(left);
  buffer.getChannelData(1).set(right);
  return buffer;
}

// Plays a pre-rendered buffer once, through an optional lowpass and panner.
export function shot(ctx,out,buffer,{at=ctx.currentTime,rate=1,gain=1,pan=0,cutoff=0}={}){
  const source=ctx.createBufferSource(),level=ctx.createGain();
  source.buffer=buffer;
  source.playbackRate.value=rate;
  level.gain.value=gain;
  let tail=source;
  if(cutoff && cutoff<15000){
    const tone=ctx.createBiquadFilter();
    tone.type='lowpass';
    tone.frequency.value=cutoff;
    tail=tail.connect(tone);
  }
  if(pan){
    const stereo=ctx.createStereoPanner();
    stereo.pan.value=clamp(pan,-1,1);
    tail=tail.connect(stereo);
  }
  tail.connect(level).connect(out);
  source.start(at);
  return source;
}
