import { atmosphere,rainfall,shuffleBag,thunder,whiteNoise } from './ambience.js';
import { note,playlist } from './music.js';

export const defaults={Footsteps:.36,Crowd:.5,Engines:.38,Horns:.35,Microbus:.55,Environment:.35,Rain:.5};
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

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

// Clips listed in public/voices/index.json, decoded on first use. Each bag holds one exchange
// ahead so it is already decoded when its turn comes.
export function voiceBank(ctx,signal,random=Math.random){
  const decoded=new Map(),started=new Set(),groups=new Map(),bags={},queued={},talk=[];
  const load=clip=>{
    if(started.has(clip.id)) return;
    started.add(clip.id);
    fetch('/voices/'+clip.file,{signal}).then(r=>r.arrayBuffer()).then(data=>ctx.decodeAudioData(data)).then(buffer=>{
      decoded.set(clip.id,buffer);
      if(clip.kind==='talk') talk.push(buffer);
    }).catch(error=>{
      clip.failed=true;
      if(!signal.aborted) console.warn('Voice unavailable',clip.file,error);
    });
  };
  const ready=fetch('/voices/index.json',{signal}).then(r=>r.json()).then(({clips})=>{
    for(const clip of clips){
      const key=clip.kind+(clip.cue?':'+clip.cue:'');
      if(!groups.has(clip.group)) groups.set(clip.group,{key,clips:[]});
      groups.get(clip.group).clips.push(clip);
    }
    const keys={};
    for(const [id,group] of groups){
      group.clips.sort((a,b)=>a.order-b.order);
      (keys[group.key]??=[]).push(id);
    }
    for(const [key,ids] of Object.entries(keys)){
      bags[key]=shuffleBag(ids,random);
      queued[key]=groups.get(bags[key]());
      queued[key].clips.forEach(load);
    }
    // A few extra exchanges give the distant murmur something to draw on from the start.
    for(let i=0;i<4 && bags.talk;i++) groups.get(bags.talk()).clips.forEach(load);
  }).catch(error=>{if(!signal.aborted) console.warn('Voice list unavailable',error);});
  return {
    ready,talk,
    take(key){
      let group=queued[key];
      if(!group) return null;
      if(group.clips.some(clip=>clip.failed)) group=queued[key]=groups.get(bags[key]());
      group.clips.forEach(load);
      if(!group.clips.every(clip=>decoded.has(clip.id))) return null;
      queued[key]=groups.get(bags[key]());
      queued[key].clips.forEach(load);
      return group.clips.map(clip=>({...clip,buffer:decoded.get(clip.id)}));
    },
  };
}

// Optional personal radio track: the dev server serves local/bus-radio.mp3 here (see vite.config.js).
function radioTrack(ctx,out,signal){
  const radio={available:false,element:null,gain:null,seek:true,timer:0};
  if(typeof window.Audio!=='function') return radio;
  fetch('/music/bus-radio.mp3',{method:'HEAD',signal}).then(r=>{
    radio.available=r.ok && /^audio\//.test(r.headers.get('content-type')??'');
  }).catch(()=>{});
  radio.play=random=>{
    window.clearTimeout(radio.timer);
    if(!radio.element){
      radio.element=new window.Audio('/music/bus-radio.mp3');
      radio.element.loop=true;
      radio.element.preload='metadata';
      radio.gain=ctx.createGain();
      radio.gain.gain.value=0;
      ctx.createMediaElementSource(radio.element).connect(radio.gain).connect(out);
    }
    const element=radio.element;
    if(radio.seek){
      radio.seek=false;
      const jump=()=>{element.currentTime=random()*Math.max(0,element.duration-20);};
      if(Number.isFinite(element.duration)) jump(); else element.addEventListener('loadedmetadata',jump,{once:true});
    }
    radio.gain.gain.setTargetAtTime(1,ctx.currentTime,.25);
    if(element.paused) element.play().catch(error=>{if(error?.name!=='AbortError') radio.available=false;});
  };
  radio.pause=()=>{
    if(!radio.element || radio.element.paused) return;
    radio.gain.gain.setTargetAtTime(0,ctx.currentTime,.06);
    window.clearTimeout(radio.timer);
    radio.timer=window.setTimeout(()=>radio.element.pause(),320);
  };
  return radio;
}

export function mixer(ctx,listener,actors,random=Math.random){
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
  const abort=new AbortController();
  const bus=playlist(ctx,grille);
  const radio=radioTrack(ctx,grille,abort.signal);
  const ambience=atmosphere(ctx,channels);
  const rain=rainfall(ctx,channels.Rain);
  const bank=voiceBank(ctx,abort.signal,random);
  let rumble;
  const lightning=event=>{
    if(!enabled || ctx.state!=='running') return;
    rumble??=whiteNoise(ctx,8,true);
    thunder(ctx,channels.Rain,clamp(Number(event.detail?.delay)||2,0,8),{inside:riding,rumble,crack:rain.noise});
  };
  window.addEventListener?.('lightning',lightning);

  // Conversations stay attached to the people speaking, so level, pan and muffling follow
  // them while the listener walks past. Each speaker in an exchange stands a little apart.
  const talking=[];
  function speak(lines,place){
    const tone=ctx.createBiquadFilter(),gain=ctx.createGain(),spots={};
    tone.type='lowpass';
    tone.frequency.value=place.cabin?5200:9000;
    gain.gain.value=0;
    tone.connect(gain).connect(channels.Crowd);
    let time=ctx.currentTime+.05;
    for(const line of lines){
      if(!spots[line.voice]){
        const pan=ctx.createStereoPanner();
        pan.connect(tone);
        spots[line.voice]={pan,offset:(Object.keys(spots).length%2?.16:-.16)+(place.cabin?random()*.8-.4:0)};
      }
      const source=ctx.createBufferSource();
      source.buffer=line.buffer;
      source.connect(spots[line.voice].pan);
      source.start(time);
      // Replies sometimes overlap the end of a line, as they do in a real street.
      time+=line.buffer.duration+(random()<.2?-.12:.18+random()*.45);
    }
    const talk={...place,tone,gain,spots:Object.values(spots),end:time};
    talking.push(talk);
    place.cabin ? place.cabin(talk) : follow(talk,ctx.currentTime,true);
    return time;
  }
  function follow(talk,now,instant){
    const ear=listener.current,source=talk.actor??talk;
    if(!ear || talk.cabin) return;
    const {distance,pan}=bearing(ear,source),far=distance+(talk.far??0);
    const set=(param,value)=>instant ? param.setValueAtTime(value,now) : param.setTargetAtTime(value,now,.2);
    set(talk.gain.gain,(talk.level??1)/(1+far*.13));
    set(talk.tone.frequency,clamp(9500/(1+far*.085),650,9500)*(riding?.3:1));
    for(const spot of talk.spots) set(spot.pan.pan,clamp(pan*(1-1/(2+far))+spot.offset/(1+far*.1),-1,1));
  }
  function cabin(talk){
    talk.gain.gain.value=1.7;
    talk.spots.forEach((spot,i)=>{spot.pan.pan.value=clamp(spot.offset+(i?-.3:.35),-1,1);});
  }
  function murmur(count,now){
    const buffer=bank.talk[Math.floor(random()*bank.talk.length)];
    if(!buffer) return;
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),pan=ctx.createStereoPanner(),gain=ctx.createGain();
    const length=Math.min(buffer.duration,1.4+random()*1.6),offset=random()*Math.max(0,buffer.duration-length);
    source.buffer=buffer;
    source.playbackRate.value=.92+random()*.14;
    filter.type='lowpass';
    filter.frequency.value=520+random()*380;
    pan.pan.value=random()*1.6-.8;
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(.42*Math.min(1,(count-4)/8),now+.25);
    gain.gain.setValueAtTime(.42*Math.min(1,(count-4)/8),now+length-.3);
    gain.gain.linearRampToValueAtTime(0,now+length);
    source.connect(filter).connect(pan).connect(gain).connect(channels.Crowd);
    source.start(now,offset,length);
  }

  let nextStep=0,nextVoice=1,nextHorn=5,nextManual=0,nextShop=2,nextBird=0,nextMurmur=0,nextCabin=0;
  let enabled=false,onboard=false,riding=false,wasRiding=false,wet=0,remark=false,cue=null,lastState,requested=false;
  function cabinCue(key,now){cue={key,until:now+4};}
  function tick(){
    if(!enabled || ctx.state!=='running') return;
    const now=ctx.currentTime,ear=listener.current;
    if(onboard){
      speaker.pan.setTargetAtTime(Math.sin(ear?.shuttle?.yaw??0)*.61,now,.08);
      if(radio.available) radio.play(random); else bus();
    }
    const shower=clamp(ear?.rain??0,0,1);
    rain.update(shower,{inside:riding,water:ear?.lake});
    if(now>=nextBird && shower<.3){
      nextBird=now+4+random()*10;
      const f=1550+random()*960;
      for(let i=0;i<3;i++) note(ctx,channels.Environment,now+i*.19,f,.16,.024,'sine',f*(1.1+random()*.36));
    }
    for(let i=talking.length-1;i>=0;i--){
      if(talking[i].end<now) talking.splice(i,1); else follow(talking[i],now);
    }
    if(!ear) return;
    if(!riding && ear.kind==='Walk' && Math.abs(ear.speed)>.27 && now>=nextStep){
      nextStep=now+(Math.abs(ear.speed)>3?.258:.4);
      note(ctx,channels.Footsteps,now,117+random()*28,.096,.125,'triangle',44);
      if(shower>.2) note(ctx,channels.Footsteps,now+.02,900+random()*500,.06,.03*shower,'sine',400);
    }
    let shop,car,count=0,carRange=42;
    const near=[];
    for(const actor of actors.current){
      if(actor.hidden) continue;
      const d=Math.hypot(ear.x-actor.x,ear.z-actor.z);
      if(actor.kind==='Walk'){
        if(d<30){count++;near.push(actor);}
        if(d<20 && ['vendor','shopping','tea'].includes(actor.role) && (!shop || actor.role==='vendor')) shop=actor;
      } else if(d<carRange){car=actor;carRange=d;}
    }
    ambience(ear,count);
    if(car && now>=nextHorn) nextHorn=horn(ctx,pan('Horns',car),car.kind);
    // A fresh shower starts people talking about it; heavy rain sends them under the eaves.
    if(shower>.2 && wet<=.2){nextVoice=Math.min(nextVoice,now+1.2);remark=true;}
    const rainy=shower>.2 && (remark || random()<.35*shower);
    wet=shower;
    if(riding){
      const bus=ear.shuttle,state=bus?.state;
      if(state!==lastState){
        if(state==='boarding') cabinCue('conductor:board',now);
        if(state==='closing') cabinCue('conductor:go',now);
        if(state==='exiting') cabinCue('conductor:exit',now);
        if(state==='riding') nextCabin=now+5+random()*5;
        lastState=state;
      }
      if(bus?.request && !requested) cabinCue('conductor:stop',now);
      requested=Boolean(bus?.request);
      if(!cue && state==='riding' && now>=nextCabin){
        cabinCue(random()<.55?'passenger':'conductor:ride',now);
        nextCabin=now+10+random()*10;
      }
      if(cue && !talking.some(talk=>talk.cabin)){
        const lines=bank.take(cue.key);
        if(lines){speak(lines,{cabin});cue=null;}
        else if(now>cue.until) cue=null;
      }
    } else if(near.length && now>=nextVoice){
      // Up to three exchanges at once, some from people a little beyond the visible crowd.
      const busy=talking.filter(talk=>!talk.cabin);
      if(busy.length<Math.min(shower>.55?1:3,1+Math.floor(count/4))){
        const free=near.filter(actor=>!busy.some(talk=>talk.actor===actor));
        const actor=free[Math.floor(random()*free.length)];
        const lines=actor && bank.take(rainy?'rain':'talk');
        if(lines){speak(lines,{actor,far:random()<.35?8+random()*22:0});remark&&=!rainy;}
      }
      nextVoice=now+(1.2+random()*3.5)*(1+shower*2.5);
    }
    if(!riding && shop && now>=nextShop && shower<.6){
      const lines=bank.take('vendor');
      if(lines) speak(lines,{actor:shop,level:1.15});
      else if(random()<.4){
        const out=pan('Environment',shop);
        note(ctx,out,now,2210,.16,.084);
        note(ctx,out,now+.132,1660,.207,.056);
      }
      nextShop=now+5+random()*9;
    }
    if(!riding && count>=5 && now>=nextMurmur){
      nextMurmur=now+.7+random()*1.3;
      if(random()>shower*.7) murmur(count,now);
    }
    const engine=['Car','Microbus','Scooter','Motorcycle','Fly'].includes(ear.kind)?ear:car;
    if(engine){
      const bike=['Scooter','Motorcycle'].includes(engine.kind);
      const f=(bike?98:engine.kind==='Microbus'?42:60)+Math.abs(engine.speed??0)*(bike?9:5);
      enginePan.pan.setTargetAtTime(engine===ear?0:bearing(ear,engine).pan,now,.15);
      engineTone.frequency.setTargetAtTime(f,now,.12);
    }
    engineGain.gain.setTargetAtTime(engine ? .08/(1+(engine===ear?0:carRange)*.15) : 0,now,.15);
  }
  function pan(channel,actor){
    const {pan,distance}=bearing(listener.current,actor);
    const stereo=ctx.createStereoPanner(),gain=ctx.createGain();
    stereo.pan.value=pan;
    gain.gain.value=1/(1+distance*.14);
    stereo.connect(gain).connect(channels[channel]);
    return stereo;
  }
  const enginePan=ctx.createStereoPanner();
  const engineGain=ctx.createGain(),engineTone=ctx.createOscillator();
  engineGain.gain.value=0;
  engineTone.type='triangle';
  engineTone.connect(engineGain).connect(enginePan).connect(channels.Engines);
  engineTone.start();
  const timer=window.setInterval(tick,90);
  return {
    set(active,levels,inside){
      enabled=active;
      riding=active && inside;
      onboard=riding && levels.Microbus>0;
      if(inside && !wasRiding) radio.seek=true;
      if(!inside){lastState=undefined;cue=null;}
      wasRiding=inside;
      if(!onboard) radio.pause?.();
      master.gain.setTargetAtTime(active?1:0,ctx.currentTime,.045);
      for(const [name,value] of Object.entries(levels)){
        const cabin=name==='Microbus';
        const gain=cabin?(onboard?value:0):value*(inside && name!=='Rain'?.52:1);
        channels[name]?.gain.setTargetAtTime(gain,ctx.currentTime,cabin && !onboard?.036:.13);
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
      window.removeEventListener?.('lightning',lightning);
      window.clearTimeout(radio.timer);
      radio.element?.pause();
      rain.stop();
      engineTone.stop();
      return ctx.close();
    },
  };
}
