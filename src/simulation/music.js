// Original six-beat melodies, played with a plucked lead, drone and two drum pitches.
const songs = [
  [0,4,7,9,7,4,2,4,0,-5,0,2,4,7,9,12,9,7,4,2,4,0,-5,0],
  [7,9,12,14,12,9,7,4,2,4,7,9,7,4,0,2,4,7,4,2,0,-3,-5,0],
  [4,2,0,-5,0,2,7,4,9,7,4,0,9,12,14,16,14,12,9,7,4,2,0,0],
];

export function nextTrack(previous,random=Math.random){
  return previous<0 ? Math.floor(random()*songs.length) :
    (previous+1+Math.floor(random()*(songs.length-1)))%songs.length;
}

export function note(ctx,out,time,freq,duration,volume,type='sine',end=freq){
  const osc=ctx.createOscillator(),gain=ctx.createGain();
  osc.type=type;
  osc.frequency.setValueAtTime(freq,time);
  osc.frequency.exponentialRampToValueAtTime(end,time+duration);
  gain.gain.setValueAtTime(0,time);
  gain.gain.linearRampToValueAtTime(volume,time+.013);
  gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
  osc.connect(gain).connect(out);
  osc.start(time);
  osc.stop(time+duration+.01);
}

export function playlist(ctx,out){
  let track=-1,index=0,time=ctx.currentTime;
  return ()=>{
    if(time<ctx.currentTime) time=ctx.currentTime;
    while(time<ctx.currentTime+.18){
      if(!index) track=nextTrack(track);
      const beat=.23+track*.018;
      const pitch=294*2**(songs[track][index%24]/12);
      note(ctx,out,time,pitch,beat*2,.105,'triangle');
      // Offset the second voice like a bowed response near the cadence.
      if(index%12>=9) note(ctx,out,time+.027,pitch*.5,beat*2.6,.057,'triangle',pitch*.506);
      if(index%6===0) note(ctx,out,time,147,beat*7,.08);
      if(index%3!==2) note(ctx,out,time,index%3?230:140,.16,.13,'sine',66);
      index=(index+1)%96;
      time+=beat;
    }
  };
}
