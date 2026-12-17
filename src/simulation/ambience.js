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
      if(bag.at(-1)===last) bag.unshift(bag.pop());
    }
    last=bag.pop();
    return last;
  };
}

export function atmosphere(ctx,channels){
  const noise=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate);
  const samples=noise.getChannelData(0);
  for(let i=0;i<samples.length;i++) samples[i]=Math.random()*2-1;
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
      for(let i=0;i<3;i++) wash(channels.Crowd,400+i*225,1.96,Math.min(count,12)*.008,i*.24);
    }
  };
}
