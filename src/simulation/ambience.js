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
    filter.type='lowpass';
    filter.frequency.setValueAtTime(center,t);
    filter.frequency.exponentialRampToValueAtTime(center*.57,t+length);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(volume,t+length*.27);
    gain.gain.exponentialRampToValueAtTime(.0001,t+length);
    source.connect(filter).connect(gain).connect(out);
    source.start(t,Math.random()*(3-length),length);
  }
  // Only a soft, low lap of water near the shore; no broadband wind or market hiss.
  let wave=0;
  return ear=>{
    const t=ctx.currentTime;
    if(ear.lake && t>=wave){
      wave=t+2.1+Math.random()*1.6;
      wash(channels.Environment,420+Math.random()*120,2.4,.05);
      if(ear.kind==='Sail') wash(channels.Environment,700,1.2,.04,.5);
    }
  };
}

// A shower: a soft patter bed with only a little hiss, plus individual drops, drips and gutter
// trickles, kept below nearby voices. Inside the microbus the street is muffled and the roof drums softly.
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
      if(level>0 && !loops.length) loops=[loop(bed,'bandpass',3200,.6,.97,.025),loop(bed,'bandpass',900,.8,1.04,.12),
        loop(lake,'bandpass',2400,.7,.9,.03),loop(roof,'lowpass',320,.7,.8,.22)];
      else if(!level && loops.length && now-dry>9){
        for(const source of loops) source.stop();
        loops=[];
      }
      bed.gain.setTargetAtTime(1.1*level**.9,now,1.1);
      shell.frequency.setTargetAtTime(inside?850:12000,now,.25);
      roof.gain.setTargetAtTime(inside?level*.35:0,now,.6);
      lake.gain.setTargetAtTime(water && !inside?.8:0,now,1.5);
      if(level<.02) return;
      // Drops landing nearby: short, soft taps of noise, denser in a downpour.
      for(let i=Math.min(3,Math.floor(level*3+random()));i>0;i--)
        burst(now+random()*.09,sides[Math.floor(random()*3)],1500+random()*2500,4+random()*4,.012+random()*.018,(.018+random()*.025)*level);
      if(random()<level*.18){
        const f=1050+random()*950;
        note(ctx,sides[Math.floor(random()*3)],now+random()*.09,f,.075,.026*level,'sine',f*.62);
      }
      if(random()<level*.04) burst(now,sides[Math.floor(random()*3)],520+random()*300,1.4,.35+random()*.4,.025*level);
      if(inside) for(let i=Math.min(4,Math.floor(level*4+random()));i>0;i--){
        const t=now+random()*.09;
        burst(t,roof,240+random()*300,2.2,.05,.06*level);
        if(random()<.3) note(ctx,roof,t,150+random()*90,.07,.022*level,'triangle',110);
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
  if(delay<1.2){
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=crack;
    filter.type='highpass';
    filter.frequency.value=inside?500:1300;
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.32*near*muffle,t+.008);
    gain.gain.exponentialRampToValueAtTime(.02*near,t+.12);
    gain.gain.setValueAtTime(.1*near*muffle,t+.13);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.55);
    source.playbackRate.value=.8;
    source.connect(filter).connect(gain).connect(out);
    source.start(t,random()*3,.6);
  }
  const length=3+random()*5,peak=(.14+.18*near)*muffle;
  const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),floor=ctx.createBiquadFilter(),gain=ctx.createGain();
  source.buffer=rumble;
  source.playbackRate.value=.7+random()*.25;
  filter.type='lowpass';
  filter.frequency.value=(inside?150:200)+near*300;
  // Cut the sub-bass so small speakers roll rather than boom.
  floor.type='highpass';
  floor.frequency.value=65;
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(peak*.7,t+.35+(1-near)*.6);
  for(let k=1;k<9;k++) gain.gain.linearRampToValueAtTime(peak*(.25+random()*.75)*(1-k/11),t+length*k/9);
  gain.gain.linearRampToValueAtTime(0,t+length);
  source.connect(floor).connect(filter).connect(gain).connect(out);
  source.start(t,random()*2,length+.05);
  return t;
}
