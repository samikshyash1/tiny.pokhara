import { note } from './music.js';

// Shuffled exchanges are consumed once per cycle. Keep vendor calls separate.
export function shuffleBag(items,random=Math.random){
  let bag=[],last;
  return ()=>{
    if(!bag.length){
      bag=[...items];
      for(let i=bag.length-1;i>0;i--){
        const j=Math.floor(random()*(i+1));
        [bag[i],bag[j]]=[bag[j],bag[i]];
      }
      if(bag.length>1 && bag.at(-1)===last) bag.unshift(bag.pop());
    }
    last=bag.pop();
    return last;
  };
}

export function whiteNoise(ctx,seconds,brown=false){
  const buffer=ctx.createBuffer(1,Math.floor(ctx.sampleRate*seconds),ctx.sampleRate);
  const samples=buffer.getChannelData(0);
  let low=0;
  for(let i=0;i<samples.length;i++){
    const white=Math.random()*2-1;
    // Leaky integration gives the deep, rolling brown noise used for thunder.
    if(brown){low=(low+.02*white)/1.02;samples[i]=low*3.5;} else samples[i]=white;
  }
  return buffer;
}

export function atmosphere(ctx,channels){
  const noise=whiteNoise(ctx,3);
  function wash(out,center,length,volume,delay=0){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    const t=ctx.currentTime+delay;
    source.buffer=noise;
    filter.type='bandpass';
    filter.frequency.setValueAtTime(center,t);
    filter.frequency.exponentialRampToValueAtTime(center*.57,t+length);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(volume,t+length*.27);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t,Math.random()*(3-length),length);
  }
  let gust=0,wave=0,market=0;
  return (ear,count)=>{
    const t=ctx.currentTime;
    if(t>=gust){
      gust=t+1.7+Math.random();
      wash(channels.Environment,290+Math.random()*210,2.98,.095);
      if(ear.green) wash(channels.Environment,3200,1.55,.041,.5);
    }
    if(ear.lake && t>=wave){
      wave=t+.78+Math.random()*.92;
      wash(channels.Environment,790,1.81,.143);
      wash(channels.Environment,2700,.87,.043,.17);
      if(ear.kind==='Sail') wash(channels.Environment,1570,.57,.13,.39);
    }
    if(count>3 && t>=market){
      market=t+1.15+Math.random();
      for(let i=0;i<3;i++) wash(channels.Crowd,400+i*225,1.96,Math.min(count,12)*.005,i*.24);
    }
  };
}

// A shower: continuous hiss and patter scaled by intensity, plus individual drops, drips and
// gutter trickles. Inside the microbus the street wash is muffled and the metal roof drums.
export function rainfall(ctx,out,random=Math.random){
  const noise=whiteNoise(ctx,4.1);
  const bed=ctx.createGain(),shell=ctx.createBiquadFilter(),roof=ctx.createGain(),lake=ctx.createGain();
  bed.gain.value=roof.gain.value=lake.gain.value=0;
  shell.type='lowpass';
  shell.frequency.value=12000;
  bed.connect(shell).connect(out);
  roof.connect(out);
  lake.connect(bed);
  const sides=[-.75,0,.75].map(value=>{
    const pan=ctx.createStereoPanner();
    pan.pan.value=value;
    pan.connect(shell);
    return pan;
  });
  let loops=[],dry=0;
  function loop(target,type,frequency,q,rate,volume){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=noise;
    source.loop=true;
    source.playbackRate.value=rate;
    filter.type=type;
    filter.frequency.value=frequency;
    filter.Q.value=q;
    gain.gain.value=volume;
    source.connect(filter).connect(gain).connect(target);
    source.start(ctx.currentTime,random()*4);
    return source;
  }
  function burst(time,target,center,q,length,volume){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=noise;
    filter.type='bandpass';
    filter.frequency.value=center;
    filter.Q.value=q;
    gain.gain.setValueAtTime(volume,time);
    gain.gain.exponentialRampToValueAtTime(.0001,time+length);
    source.connect(filter).connect(gain).connect(target);
    source.start(time,random()*4,length+.01);
  }
  return {
    bed,noise,
    update(rain,{inside=false,water=false}={}){
      const now=ctx.currentTime,level=Math.max(0,Math.min(1,rain||0));
      if(level>0) dry=now;
      if(level>0 && !loops.length) loops=[loop(bed,'highpass',2600,.5,.97,.13),loop(bed,'bandpass',1150,.6,1.04,.09),
        loop(lake,'bandpass',4300,.5,.9,.1),loop(roof,'lowpass',380,.7,.8,.5)];
      else if(!level && loops.length && now-dry>9){
        for(const source of loops) source.stop();
        loops=[];
      }
      bed.gain.setTargetAtTime(level**.8,now,1.1);
      shell.frequency.setTargetAtTime(inside?850:12000,now,.25);
      roof.gain.setTargetAtTime(inside?level*.55:0,now,.6);
      lake.gain.setTargetAtTime(water && !inside?.8:0,now,1.5);
      if(level<.02) return;
      // Drops landing nearby: short, bright bands of noise, denser in a downpour.
      for(let i=Math.min(5,Math.floor(level*4.5+random()));i>0;i--)
        burst(now+random()*.09,sides[Math.floor(random()*3)],2200+random()*4300,3+random()*5,.012+random()*.02,(.04+random()*.06)*level);
      if(random()<level*.13){
        const f=1050+random()*950;
        note(ctx,sides[Math.floor(random()*3)],now+random()*.09,f,.075,.028*level,'sine',f*.62);
      }
      if(random()<level*.05) burst(now,sides[Math.floor(random()*3)],520+random()*300,1.4,.35+random()*.4,.045*level);
      if(inside) for(let i=Math.min(6,Math.floor(level*6+random()));i>0;i--){
        const t=now+random()*.09;
        burst(t,roof,260+random()*380,2.2,.05,.16*level);
        if(random()<.4) note(ctx,roof,t,150+random()*90,.07,.05*level,'triangle',110);
      }
    },
    stop(){
      for(const source of loops) source.stop();
      loops=[];
    },
  };
}

// Thunder after a flash: a crack when the strike is close, then a long low rolling rumble.
export function thunder(ctx,out,delay,{inside=false,random=Math.random,rumble,crack=rumble}={}){
  const t=ctx.currentTime+Math.max(0,delay),near=Math.max(0,Math.min(1,1-(delay-.3)/5.7));
  const muffle=inside?.6:1;
  if(delay<2.2){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=crack;
    filter.type='highpass';
    filter.frequency.value=inside?500:1300;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.9*near*muffle,t+.008);
    gain.gain.exponentialRampToValueAtTime(.05*near,t+.12);
    gain.gain.setValueAtTime(.3*near*muffle,t+.13);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.55);
    source.playbackRate.value=.8;
    source.connect(filter).connect(gain).connect(out);
    source.start(t,random()*3,.6);
  }
  const length=3+random()*5,peak=(.35+.45*near)*muffle;
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=rumble;
  source.playbackRate.value=.65+random()*.3;
  filter.type='lowpass';
  filter.frequency.value=(inside?110:160)+near*420;
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(peak*.7,t+.12+(1-near)*.6);
  for(let k=1;k<9;k++) gain.gain.linearRampToValueAtTime(peak*(.25+random()*.75)*(1-k/11),t+length*k/9);
  gain.gain.linearRampToValueAtTime(0,t+length);
  source.connect(filter).connect(gain).connect(out);
  source.start(t,random()*2,length+.05);
  return t;
}
