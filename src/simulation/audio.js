import { note,playlist } from './music.js';

export const defaults={Footsteps:.36,Crowd:.45,Engines:.38,Horns:.35,Microbus:.55,Environment:.35};

export function bearing(listener,source){
  const dx=source.x-listener.x,dz=source.z-listener.z;
  const distance=Math.hypot(dx,dz);
  return {distance,pan:(-dx*Math.cos(listener.heading)+dz*Math.sin(listener.heading))/Math.max(1,distance)};
}

export function horn(ctx,out,kind,random=Math.random){
  const base=({Motorcycle:510,Scooter:580,Microbus:305,Bus:230}[kind]??390)*(1+random()*.09);
  const duration=random()<.68?.23:.65;
  for(const ratio of [1,1.24]) note(ctx,out,ctx.currentTime,base*ratio,duration,.13,'sawtooth');
  return ctx.currentTime+4+random()*7;
}

export function mixer(ctx,listener,actors){
  const master=ctx.createGain();
  master.gain.value=0;
  master.connect(ctx.destination);
  const channels={};
  for(const name of Object.keys(defaults)){
    channels[name]=ctx.createGain();
    channels[name].connect(master);
  }
  // A single dry speaker and a quiet early reflection inside the passenger cabin.
  const grille=ctx.createBiquadFilter(),speaker=ctx.createStereoPanner();
  grille.type='lowpass';
  grille.frequency.value=3900;
  const echo=ctx.createDelay(.1),returnGain=ctx.createGain();
  echo.delayTime.value=.026;
  returnGain.gain.value=.16;
  grille.connect(speaker).connect(channels.Microbus);
  grille.connect(echo).connect(returnGain).connect(channels.Microbus);
  channels.Microbus.gain.value=0;
  const bus=playlist(ctx,grille);
  const clips=[];
  const abort=new AbortController();
  for(let i=0;i<12;i++) fetch('/voices/'+i+'.wav',{signal:abort.signal})
    .then(r=>r.arrayBuffer()).then(data=>ctx.decodeAudioData(data)).then(clip=>{clips[i]=clip;})
    .catch(error=>{if(!abort.signal.aborted) console.warn('Voice unavailable',error);});
  const pan=(channel,actor)=>{
    const {pan,distance}=bearing(listener.current,actor);
    const stereo=ctx.createStereoPanner(),gain=ctx.createGain();
    stereo.pan.value=pan;
    gain.gain.value=1/(1+distance*.14);
    stereo.connect(gain).connect(channels[channel]);
    return stereo;
  };
  let nextStep=0;
  let nextVoice=2,nextHorn=5,nextManual=0,last=-1,nextWind=0,enabled=false,onboard=false;
  function tick(){
    if(!enabled || ctx.state!=='running') return;
    const now=ctx.currentTime;
    if(onboard){
      speaker.pan.setTargetAtTime(Math.sin(listener.current?.shuttle?.yaw??0)*.61,now,.08);
      bus();
    }
    if(now>=nextWind){
      nextWind=now+1+Math.random()*3;
      const f=1550+Math.random()*960;
      for(let i=0;i<3;i++) note(ctx,channels.Environment,now+i*.19,f,.16,.024,'sine',f*(1.1+Math.random()*.36));
    }
    const ear=listener.current;
    if(!ear) return;
    if(!onboard && ear.kind==='Walk' && Math.abs(ear.speed)>.27 && now>=nextStep){
      nextStep=now+(Math.abs(ear.speed)>3?.258:.4);
      note(ctx,channels.Footsteps,now,117+Math.random()*28,.096,.125,'triangle',44);
    }
    let walker,car,walkRange=34,carRange=42;
    for(const actor of actors.current){
      if(actor.hidden) continue;
      const d=Math.hypot(ear.x-actor.x,ear.z-actor.z);
      if(actor.kind==='Walk'){
        if(d<walkRange){walker=actor;walkRange=d;}
      } else if(d<carRange){car=actor;carRange=d;}
    }
    if(car && now>=nextHorn) nextHorn=horn(ctx,pan('Horns',car),car.kind);
    if(walker && now>=nextVoice){
      const vendor=walker.role==='vendor' || Math.random()<.22;
      let id=vendor?8+Math.floor(Math.random()*4):2*Math.floor(Math.random()*4);
      if(id===last) id=vendor?8+(id-7)%4:(id+2)%8;
      last=id;
      const out=pan('Crowd',walker);
      let time=now;
      for(const clip of vendor?[clips[id]]:[clips[id],clips[id+1]]){
        if(!clip) continue;
        const src=ctx.createBufferSource();
        src.buffer=clip;
        src.connect(out);
        src.start(time);
        time+=clip.duration+.19;
      }
      nextVoice=time+3+Math.random()*6;
    }
    const engine=ear.kind && ear.kind!=='Walk'?ear:car;
    if(engine){
      const f=(engine.kind==='Microbus'?42:60)+Math.abs(engine.speed??0)*5;
      engineTone.frequency.setTargetAtTime(f,now,.12);
    }
    engineGain.gain.setTargetAtTime(engine ? .08/(1+(engine===ear?0:carRange)*.15) : 0,now,.15);
  }
  const engineGain=ctx.createGain(),engineTone=ctx.createOscillator();
  engineGain.gain.value=0;
  engineTone.type='triangle';
  engineTone.connect(engineGain).connect(channels.Engines);
  engineTone.start();
  const timer=window.setInterval(tick,90);
  return {
    set(active,levels,riding){
      enabled=active;
      onboard=active && riding && levels.Microbus>0;
      master.gain.setTargetAtTime(active?1:0,ctx.currentTime,.045);
      for(const [name,value] of Object.entries(levels)){
        const cabin=name==='Microbus';
        const gain=cabin?(onboard?value:0):value*(riding?.52:1);
        channels[name].gain.setTargetAtTime(gain,ctx.currentTime,cabin && !onboard?.036:.13);
      }
    },
    honk(kind){
      if(enabled && ctx.currentTime>=nextManual){
        nextHorn=horn(ctx,channels.Horns,kind);
        nextManual=ctx.currentTime+1.2;
      }
    },
    close(){
      abort.abort();
      window.clearInterval(timer);
      engineTone.stop();
      return ctx.close();
    },
  };
}
