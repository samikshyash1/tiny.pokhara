import { atmosphere,rainfall,shuffleBag,thunder,whiteNoise } from './ambience.js';
import { note,playlist,recordedRadio } from './music.js';
import { creak,distanceTone,doorRoll,doorThunk,drivetrain,engineLoop,engineTone,footstep,hornPlan,engines,rattle,
  renderRate,roadNoise,shot,slap,splash,stepInterval,streetImpulse,toBuffer,toStereo,vehicles,wallaSteps } from './foley.js';

export const defaults={Footsteps:.22,Crowd:.6,Engines:.28,Horns:.2,Microbus:.55,Environment:.2,Rain:.3};
const clamp=(value,low,high)=>Math.max(low,Math.min(high,value));

export function bearing(listener,source){
  const dx=source.x-listener.x,dz=source.z-listener.z;
  const distance=Math.hypot(dx,dz);
  return {distance,pan:(-dx*Math.cos(listener.heading)+dz*Math.sin(listener.heading))/Math.max(1,distance)};
}

const saturation=new WeakMap();
function softClip(ctx){
  if(!saturation.has(ctx)){
    const curve=new Float32Array(1024);
    for(let i=0;i<curve.length;i++) curve[i]=Math.tanh(2.2*(i/511.5-1))/Math.tanh(2.2);
    saturation.set(ctx,curve);
  }
  return saturation.get(ctx);
}

// A horn: buzzy oscillators scoop up to pitch, wobble slightly, saturate like a diaphragm and
// sound through a horn resonance. Distance and the cabin walls take the edge off.
export function horn(ctx,out,kind,random=Math.random,{distance=0,inside=false}={}){
  const plan=hornPlan(kind,random),now=ctx.currentTime;
  const shaper=ctx.createWaveShaper(),formant=ctx.createBiquadFilter(),body=ctx.createBiquadFilter(),bodyGain=ctx.createGain();
  const air=ctx.createBiquadFilter(),level=ctx.createGain(),wobble=ctx.createOscillator(),depth=ctx.createGain();
  shaper.curve=softClip(ctx);
  shaper.oversample='2x';
  formant.type='bandpass';
  formant.frequency.value=plan.formant;
  formant.Q.value=plan.q;
  body.type='lowpass';
  body.frequency.value=plan.formant*.8;
  bodyGain.gain.value=.5;
  air.type='lowpass';
  air.frequency.value=Math.min(plan.bright,distanceTone(distance,inside).cutoff);
  level.gain.value=plan.level;
  shaper.connect(formant).connect(air);
  shaper.connect(body).connect(bodyGain).connect(air);
  air.connect(level).connect(out);
  wobble.frequency.value=plan.wobble;
  depth.gain.value=plan.cents;
  wobble.connect(depth);
  let end=now;
  for(const step of plan.notes){
    const t=now+step.at,envelope=ctx.createGain();
    envelope.gain.setValueAtTime(0,t);
    envelope.gain.linearRampToValueAtTime(plan.drive,t+.012);
    envelope.gain.setValueAtTime(plan.drive,t+step.length);
    envelope.gain.linearRampToValueAtTime(0,t+step.length+.045);
    envelope.connect(shaper);
    for(const f of step.freqs){
      const osc=ctx.createOscillator();
      osc.type=plan.wave;
      osc.frequency.setValueAtTime(f*.965,t);
      osc.frequency.exponentialRampToValueAtTime(f,t+.035);
      depth.connect(osc.detune);
      osc.connect(envelope);
      osc.start(t);
      osc.stop(t+step.length+.06);
    }
    end=Math.max(end,t+step.length+.06);
  }
  wobble.start(now);
  wobble.stop(end);
  return now+4+random()*7;
}

// One continuous engine: a looping firing-pulse buffer through a lowpass, and tyre rumble beside it.
// Sources start on first use, swap with a short crossfade when the engine type changes, and stop
// after a few seconds of silence.
function engineVoice(ctx,out,library){
  const stereo=ctx.createStereoPanner(),tone=ctx.createBiquadFilter(),level=ctx.createGain();
  const road=ctx.createBiquadFilter(),roadLevel=ctx.createGain();
  tone.type=road.type='lowpass';
  level.gain.value=roadLevel.gain.value=0;
  tone.connect(level).connect(stereo).connect(out);
  road.connect(roadLevel).connect(stereo);
  let engine=null,surface=null,quiet=null;
  function loop(buffer,target,rate,now){
    const source=ctx.createBufferSource(),fade=ctx.createGain();
    source.buffer=buffer;
    source.loop=true;
    source.playbackRate.value=rate;
    fade.gain.value=0;
    fade.gain.setTargetAtTime(1,now,.04);
    source.connect(fade).connect(target);
    source.start(now,Math.random()*buffer.duration);
    return {source,fade};
  }
  function release(voice,now){
    if(!voice) return;
    voice.fade.gain.setTargetAtTime(0,now,.04);
    voice.source.stop(now+.3);
  }
  return {
    actor:null,gear:1,speed:0,time:0,shift:0,
    play(now,{engine:name,rate,cutoff,gain,rough=0,roadCutoff=400,pan=0}){
      quiet=null;
      if(engine?.name!==name){
        release(engine,now);
        engine={name,...loop(library.engine(name),tone,rate,now)};
      }
      surface??=loop(library.road(),road,1,now);
      engine.source.playbackRate.setTargetAtTime(rate,now,.1);
      tone.frequency.setTargetAtTime(cutoff,now,.12);
      level.gain.setTargetAtTime(gain,now,.12);
      road.frequency.setTargetAtTime(roadCutoff,now,.2);
      roadLevel.gain.setTargetAtTime(rough,now,.25);
      stereo.pan.setTargetAtTime(clamp(pan,-1,1),now,.12);
    },
    hush(now){
      this.actor=null;
      if(!engine && !surface) return;
      level.gain.setTargetAtTime(0,now,.15);
      roadLevel.gain.setTargetAtTime(0,now,.15);
      quiet??=now;
      if(now-quiet>3){
        release(engine,now);
        release(surface,now);
        engine=surface=null;
      }
    },
    stop(){
      engine?.source.stop();
      surface?.source.stop();
      engine=surface=null;
    },
  };
}

// Clips listed in public/voices/index.json, decoded on first use. Each bag holds one exchange
// ahead so it is already decoded when its turn comes.
function voiceBank(ctx,signal,random=Math.random){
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
    // Extra exchanges give the crowd bed enough different voices to draw on from the start.
    for(let i=0;i<8 && bags.talk;i++) groups.get(bags.talk()).clips.forEach(load);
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
  const radio={available:false,element:null,gain:null,seek:true,timer:0,url:'/music/bus-radio.mp3',own:false};
  if(typeof window.Audio!=='function') return radio;
  // A song the player picked on this device replaces the bundled one.
  radio.use=url=>{
    radio.own=true;
    radio.pending=false;
    radio.url=url;
    radio.available=true;
    radio.seek=true;
    if(radio.element){ radio.element.src=url; }
  };
  // Until the dev server answers, nothing plays, so the bundled music never cuts in first.
  radio.pending=true;
  fetch('/music/bus-radio.mp3',{method:'HEAD',signal}).then(r=>{
    if(radio.own) return;
    radio.available=r.ok && /^audio\//.test(r.headers.get('content-type')??'');
  }).catch(()=>{}).finally(()=>{radio.pending=false;});
  radio.play=random=>{
    window.clearTimeout(radio.timer);
    if(!radio.element){
      radio.element=new window.Audio(radio.url);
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
  // A gentle compressor keeps thunder, horns and close voices from peaking harshly.
  const limiter=ctx.createDynamicsCompressor?.();
  if(limiter){
    limiter.threshold.value=-16;
    limiter.knee.value=14;
    limiter.ratio.value=3;
    limiter.attack.value=.012;
    limiter.release.value=.3;
    master.connect(limiter).connect(ctx.destination);
  } else master.connect(ctx.destination);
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
  const records=recordedRadio(ctx,grille,random);
  // Outdoor acoustics: talk and horns reflect off the shop fronts and die away down the street.
  const verbs={};
  if(ctx.createConvolver){
    const impulse=toStereo(ctx,streetImpulse(ctx.sampleRate,random),ctx.sampleRate);
    for(const name of ['Crowd','Horns']){
      verbs[name]=ctx.createConvolver();
      verbs[name].buffer=impulse;
      verbs[name].connect(channels[name]);
    }
  }
  const ambience=atmosphere(ctx,channels,random);
  const rain=rainfall(ctx,channels.Rain);
  const bank=voiceBank(ctx,abort.signal,random);
  // Foley buffers are rendered once per context: one per tick in the background, or straight
  // away if a sound is needed before its turn.
  const library=(()=>{
    const cache={},full=renderRate(ctx,true),half=renderRate(ctx);
    const once=(key,rate,render)=>()=>cache[key]??=toBuffer(ctx,render(rate),rate);
    const variants=(key,count,rate,render)=>()=>cache[key]??=Array.from({length:count},()=>toBuffer(ctx,render(rate),rate));
    const engine=Object.fromEntries(Object.keys(engines).map(name=>[name,once('engine:'+name,half,rate=>engineLoop(rate,name))]));
    const sounds={
      road:once('road',half,roadNoise),roll:once('roll',half,doorRoll),thunk:once('thunk',half,doorThunk),
      walk:variants('walk',6,full,footstep),run:variants('run',4,full,rate=>footstep(rate,{run:true})),
      splash:variants('splash',3,full,splash),rattle:variants('rattle',3,full,rattle),
      creak:variants('creak',3,half,creak),slap:variants('slap',2,half,slap),
    };
    const queue=[...Object.values(engine),...Object.values(sounds)];
    return {...sounds,engine:name=>engine[name](),warm(){queue.shift()?.();}};
  })();
  const picked={};
  // A random variant, never the same one twice running.
  function pick(key){
    const list=library[key]();
    let i=Math.floor(random()*list.length);
    if(list.length>1 && i===picked[key]) i=(i+1)%list.length;
    picked[key]=i;
    return list[i];
  }
  const cabinEngine=engineVoice(ctx,channels.Engines,library);
  const streetEngines=[engineVoice(ctx,channels.Engines,library),engineVoice(ctx,channels.Engines,library)];
  let rumble;
  const lightning=event=>{
    if(!enabled || ctx.state!=='running') return;
    rumble??=whiteNoise(ctx,8,true);
    thunder(ctx,channels.Rain,clamp(Number(event.detail?.delay)||2,0,8),{inside:riding,rumble,crack:rain.noise});
  };
  window.addEventListener?.('lightning',lightning);

  // Conversations stay attached to the people speaking, so level, pan, muffling and echo follow
  // them while the listener walks past. Each speaker in an exchange stands a little apart. The
  // player's own lines (self) stay centred and close.
  const talking=[];
  function speak(lines,place,start=ctx.currentTime+.05){
    const tone=ctx.createBiquadFilter(),gain=ctx.createGain(),wet=ctx.createGain(),spots={};
    tone.type='lowpass';
    tone.frequency.value=place.cabin?5200:16000;
    gain.gain.value=wet.gain.value=0;
    tone.connect(gain).connect(channels.Crowd);
    if(verbs.Crowd && !place.cabin) tone.connect(wet).connect(verbs.Crowd);
    let time=start;
    for(const line of lines){
      if(!spots[line.voice]){
        const pan=ctx.createStereoPanner();
        pan.connect(tone);
        spots[line.voice]={pan,offset:place.self?0:(Object.keys(spots).length%2?.16:-.16)+(place.cabin?random()*.8-.4:0)};
      }
      const source=ctx.createBufferSource();
      source.buffer=line.buffer;
      source.connect(spots[line.voice].pan);
      source.start(time);
      // Natural turn-taking: a short breath between lines, now and then a quick reply.
      time+=line.buffer.duration+(random()<.15?.05:.3+random()*.45);
    }
    const talk={...place,tone,gain,wet,spots:Object.values(spots),end:time};
    talking.push(talk);
    place.cabin ? place.cabin(talk) : follow(talk,ctx.currentTime,true);
    return time;
  }
  function follow(talk,now,instant){
    const ear=listener.current;
    if(!ear || talk.cabin) return;
    const source=talk.actor ?? (Number.isFinite(talk.x)?talk:null);
    // Someone answering the player stands about an arm's length away.
    const {distance,pan}=talk.self?{distance:.4,pan:0}:source?bearing(ear,source):{distance:1.5,pan:0};
    const far=distance+(talk.far??0);
    const set=(param,value)=>instant ? param.setValueAtTime(value,now) : param.setTargetAtTime(value,now,.2);
    // About 6 dB quieter per doubling of distance beyond 3.5 m. Air, bodies and stalls in the way
    // take the top off further out, and the share of sound reflected off the facades grows.
    set(talk.gain.gain,(talk.level??1)*Math.min(1,(3.5/Math.max(.5,far))**.9));
    set(talk.tone.frequency,clamp(18000/(1+far/18),2200,16000)*(riding && !talk.self?.25:1));
    set(talk.wet.gain,riding?.03:talk.self?.05:.08+.4*far/(far+15));
    for(const spot of talk.spots) set(spot.pan.pan,clamp(pan*(1-1/(2+far))+spot.offset/(1+far*.1),-1,1));
  }
  function cabin(talk){
    talk.gain.gain.value=talk.self?1.5:1.7;
    talk.spots.forEach((spot,i)=>{spot.pan.pan.value=talk.self?0:clamp(spot.offset+(i?-.3:.35),-1,1);});
  }

  // The crowd: talk clips layered into two loops of different lengths that play together, so
  // the babble never lines up the same way twice. Its level follows how many people are near,
  // and most of it is heard through the street reverb, as from people further off.
  const crowd={tone:ctx.createBiquadFilter(),level:ctx.createGain(),loops:[],job:null};
  crowd.tone.type='lowpass';
  crowd.tone.frequency.value=3000;
  crowd.level.gain.value=0;
  crowd.tone.connect(crowd.level);
  const crowdDry=ctx.createGain();
  crowdDry.gain.value=verbs.Crowd?.45:1;
  crowd.level.connect(crowdDry).connect(channels.Crowd);
  if(verbs.Crowd) crowd.level.connect(verbs.Crowd);
  // Each loop renders a few phrases per tick, at a third of the context rate: the babble is
  // dulled below 3 kHz anyway.
  const crowdRate=Math.round(ctx.sampleRate/3);
  function gather(){
    if(!crowd.job){
      if(crowd.loops.length>=2 || bank.talk.length<(crowd.loops.length?18:8)) return;
      const clips=bank.talk.filter(buffer=>buffer.getChannelData);
      if(!clips.length) return;
      crowd.job=wallaSteps(clips.map(buffer=>buffer.getChannelData(0)),clips[0].sampleRate??ctx.sampleRate,crowdRate,random,
        {seconds:crowd.loops.length?17:13,density:3});
    }
    let step;
    for(let n=0;n<3 && !step?.done;n++) step=crowd.job.next();
    if(!step.done) return;
    crowd.job=null;
    const source=ctx.createBufferSource();
    source.buffer=toStereo(ctx,step.value,crowdRate);
    source.loop=true;
    source.playbackRate.value=.97+random()*.06;
    source.connect(crowd.tone);
    source.start(ctx.currentTime,random()*source.buffer.duration);
    crowd.loops.push(source);
  }

  let nextStep=0,nextVoice=1,nextFar=0,nextHorn=5,nextManual=0,nextShop=2,nextCabin=0,nextBusHorn=0,cuedUntil=0;
  let enabled=false,onboard=false,riding=false,wasRiding=false,showered=0,puddles=0,foot=1,remark=false,cue=null,lastState,requested=false;
  let doorState,ride={speed:0,heading:0,time:0};
  function cabinCue(key,now){cue={key,until:now+4};}
  function tick(){
    if(!enabled || ctx.state!=='running') return;
    const now=ctx.currentTime,ear=listener.current;
    if(onboard){
      speaker.pan.setTargetAtTime(Math.sin(ear?.shuttle?.yaw??0)*.61,now,.08);
      // A song picked on this device or the local dev song first, then the recorded Nepali
      // music, and the made-up tunes only if neither can play.
      if(radio.available){records?.pause();radio.play(random);}
      else if(!radio.pending){
        if(records?.available) records.play(); else bus();
      }
    }
    const shower=clamp(ear?.rain??0,0,1);
    rain.update(shower,{inside:riding,water:ear?.lake});
    for(let i=talking.length-1;i>=0;i--){
      if(talking[i].end<now) talking.splice(i,1); else follow(talking[i],now);
    }
    library.warm();
    gather();
    if(!ear) return;
    // The ground stays wet for a minute or so after a shower passes.
    puddles=Math.max(shower,puddles-.0012);
    const pace=Math.abs(ear.speed??0);
    if(!riding && ear.kind==='Walk' && pace>.27 && now>=nextStep){
      const run=pace>3.4;
      nextStep=now+stepInterval(pace)*(.94+random()*.12);
      foot=-foot;
      shot(ctx,channels.Footsteps,pick(run?'run':'walk'),{rate:.93+random()*.14,gain:(run?.45:.34)*(.8+random()*.25),pan:foot*.07});
      if(puddles>.15) shot(ctx,channels.Footsteps,pick('splash'),{at:now+.004,rate:.9+random()*.2,gain:.22*puddles*(run?1.4:1),pan:foot*.07});
    }
    let shop,car,count=0,carRange=42;
    const near=[],traffic=[];
    for(const actor of actors.current){
      if(actor.hidden) continue;
      const d=Math.hypot(ear.x-actor.x,ear.z-actor.z);
      if(actor.kind==='Walk'){
        if(d<30){count++;near.push(actor);}
        if(d<20 && ['vendor','shopping','tea'].includes(actor.role) && (!shop || actor.role==='vendor')) shop=actor;
      } else {
        if(d<45 && Object.hasOwn(vehicles,actor.kind)) traffic.push({actor,d});
        if(d<carRange){car=actor;carRange=d;}
      }
    }
    ambience(ear,riding,{people:count,traffic:traffic.length});
    const density=Math.max(0,Math.min(1,(count-1)/12))**.8;
    crowd.level.gain.setTargetAtTime(.35*density*(1-.7*shower)*(riding?.4:1),now,1.5);
    crowd.tone.frequency.setTargetAtTime(riding?650:3000,now,.3);
    if(car && now>=nextHorn) nextHorn=horn(ctx,pan('Horns',car),car.kind,random,{distance:carRange,inside:riding})+6+random()*10;
    motors(ear,now,traffic);
    shuttleSounds(ear,now);
    // A fresh shower starts people talking about it; heavy rain sends them under the eaves.
    if(shower>.2 && showered<=.2){nextVoice=Math.min(nextVoice,now+1.2);remark=true;}
    const rainy=shower>.2 && (remark || random()<.35*shower);
    showered=shower;
    const cued=talking.some(talk=>talk.cued);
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
      if(!cue && !cued && state==='riding' && now>=nextCabin){
        cabinCue(random()<.55?'passenger':'conductor:ride',now);
        nextCabin=now+10+random()*10;
      }
      if(cue && !talking.some(talk=>talk.cabin)){
        const lines=bank.take(cue.key);
        if(lines){speak(lines,{cabin});cue=null;}
        else if(now>cue.until) cue=null;
      }
    } else if(near.length){
      // Now and then one exchange you can follow, between people a few metres off who face each
      // other rather than you; in a crowd, sometimes a second, fainter one further away. The
      // crowd bed carries the street in between.
      const busy=talking.filter(talk=>talk.street);
      const away=actor=>Math.hypot(actor.x-ear.x,actor.z-ear.z);
      const free=near.filter(actor=>!busy.some(talk=>talk.actor===actor)).sort((a,b)=>away(a)-away(b));
      const apart=free.filter(actor=>away(actor)>=3);
      if(!busy.length && now>=nextVoice){
        const lines=bank.take(rainy?'rain':'talk');
        if(lines){
          const pool=apart.length?apart:free;
          const end=speak(lines,{actor:pool[Math.floor(random()*Math.min(5,pool.length))],street:true,far:2+random()*5,level:.85});
          remark&&=!rainy;
          nextVoice=end+(7+random()*9)*(1+shower*.8);
          nextFar=now+1+random()*3;
        }
      } else if(busy.length===1 && !cued && free.length && count>=6 && shower<.55 && now>=nextFar){
        nextFar=now+9+random()*9;
        const lines=random()<.5 && bank.take('talk');
        if(lines) speak(lines,{actor:free.at(-1),street:true,far:12+random()*14,level:.6});
      }
    }
    if(!riding && shop && !cued && now>=nextShop && shower<.6){
      const lines=bank.take('vendor');
      if(lines) speak(lines,{actor:shop,level:.85});
      else if(random()<.4){
        const out=pan('Environment',shop);
        note(ctx,out,now,2210,.16,.084);
        note(ctx,out,now+.132,1660,.207,.056);
      }
      nextShop=now+15+random()*20;
    }
  }

  // Gear, rpm and throttle for one vehicle, kept per voice so shifts have hysteresis and a dip.
  function drive(voice,vehicle,now,{own=false,distance=0,pan=0}={}){
    const speed=Math.abs(vehicle.speed||0),spec=vehicles[vehicle.kind]??vehicles.Car;
    const accel=voice.time && now>voice.time?(speed-voice.speed)/Math.max(.05,now-voice.time):0;
    const {gear,rpm}=drivetrain(vehicle.kind,speed,voice.gear);
    // Clutch in, throttle off for a moment on each upshift.
    if(gear>voice.gear && speed>.5) voice.shift=now+(spec.engine==='diesel'?.38:.26);
    Object.assign(voice,{gear,speed,time:now});
    const shifting=now<voice.shift,inside=own && riding;
    const tone=engineTone(vehicle.kind,shifting?Math.max(spec.idle*1.1,rpm*.82):rpm,clamp(.3+accel*.32,0,1),
      {inside,distance:own?0:distance,shifting});
    const near=own?(inside?.95:.55):.6/(1+distance*.12),roll=clamp(speed/9,0,1)**1.3;
    voice.play(now,{engine:tone.engine,rate:tone.rate,cutoff:tone.cutoff*(riding && !own?.35:1),gain:tone.level*near,pan,
      rough:(inside?.55:.4)*roll*(own?1:1/(1+distance*.12)),roadCutoff:inside?160+260*roll:300+700*roll});
  }
  // The vehicle you are in, plus the two nearest on the street; a voice keeps following its
  // vehicle while that one stays among the nearest two.
  function motors(ear,now,traffic){
    const shuttle=ear.shuttle && !ear.shuttle.hidden?ear.shuttle:null;
    const own=riding?shuttle:Object.hasOwn(vehicles,ear.kind)?ear:null;
    if(own) drive(cabinEngine,own,now,{own:true}); else cabinEngine.hush(now);
    if(shuttle && !riding){
      const d=Math.hypot(ear.x-shuttle.x,ear.z-shuttle.z);
      if(d<45) traffic.push({actor:shuttle,d});
    }
    const nearest=traffic.sort((a,b)=>a.d-b.d).slice(0,2);
    for(const voice of streetEngines) if(!nearest.some(n=>n.actor===voice.actor)) voice.actor=null;
    for(const {actor} of nearest){
      if(streetEngines.some(voice=>voice.actor===actor)) continue;
      const voice=streetEngines.find(v=>!v.actor);
      Object.assign(voice,{actor,gear:1,speed:Math.abs(actor.speed||0),time:0,shift:0});
    }
    for(const voice of streetEngines){
      if(!voice.actor){voice.hush(now);continue;}
      const {distance,pan}=bearing(ear,voice.actor);
      drive(voice,voice.actor,now,{distance,pan});
    }
  }

  // Where the shuttle's sliding door is, as heard from here; null when too far to matter.
  function doorway(ear,bus){
    const x=bus.x+1.15*Math.cos(bus.heading)+.6*Math.sin(bus.heading),z=bus.z-1.15*Math.sin(bus.heading)+.6*Math.cos(bus.heading);
    const {distance,pan}=bearing(ear,{x,z});
    if(!riding && distance>45) return null;
    return riding?{gain:1,pan:clamp(pan,-.6,.6),cutoff:0}:{gain:1/(1+distance*.12),pan,cutoff:distanceTone(distance).cutoff};
  }
  function door(at,opening,place){
    shot(ctx,channels.Engines,library.roll(),{at,gain:.45*place.gain,pan:place.pan,cutoff:place.cutoff,rate:opening?1.04:.97});
    shot(ctx,channels.Engines,library.thunk(),{at:at+(opening?.72:.76),gain:(opening?.5:.95)*place.gain,pan:place.pan,
      cutoff:place.cutoff,rate:opening?1.12:.95});
  }
  // "Thak thak": the khalasi slaps the side of the van twice to send the driver off or stop him.
  function slaps(at,place){
    shot(ctx,channels.Engines,pick('slap'),{at,gain:.75*place.gain,pan:place.pan,cutoff:place.cutoff,rate:.95+random()*.1});
    shot(ctx,channels.Engines,pick('slap'),{at:at+.2+random()*.06,gain:.62*place.gain,pan:place.pan,cutoff:place.cutoff,rate:.95+random()*.1});
  }
  function shuttleSounds(ear,now){
    const bus=ear.shuttle;
    if(!bus) return;
    if(bus.state!==doorState){
      const first=doorState===undefined,place=doorway(ear,bus);
      doorState=bus.state;
      if(!first && place){
        if(bus.state==='boarding' || bus.state==='exiting') door(now,true,place);
        // The van sinks on its springs as you climb in.
        if(bus.state==='boarding' && riding) shot(ctx,channels.Engines,pick('creak'),{at:now+3.4,gain:.12,pan:place.pan});
        if(bus.state==='closing'){door(now,false,place);slaps(now+1.1,place);}
        if(bus.state==='leaving') door(now+2.43,false,place);
        if(bus.state==='stopped') slaps(now+.05,place);
      }
    }
    if(!riding){nextBusHorn=0;ride.time=0;return;}
    // Inside: loose panels rattle over the road, the body creaks when braking, pulling or turning,
    // and the driver leans on the horn now and then.
    const speed=Math.abs(bus.speed||0),dt=Math.max(.05,now-ride.time);
    const accel=ride.time?(speed-ride.speed)/dt:0,turn=ride.time?Math.abs(Math.sin((bus.heading??0)-ride.heading))/dt:0;
    ride={speed,heading:bus.heading??0,time:now};
    if(bus.state!=='riding') return;
    if(speed>1 && random()<.012+.03*speed/7.8)
      shot(ctx,channels.Engines,pick('rattle'),{gain:.16+random()*.14,pan:random()*1.4-.7,rate:.9+random()*.2});
    if(speed>.2 && random()<(Math.abs(accel)>.9 || turn>.25?.05:.006))
      shot(ctx,channels.Engines,pick('creak'),{gain:.1+random()*.06,pan:random()*1.2-.6,rate:.9+random()*.2});
    if(speed>2.5 && now>=nextBusHorn){
      if(nextBusHorn) horn(ctx,channels.Horns,'Microbus',random,{inside:true});
      nextBusHorn=now+14+random()*26;
    }
  }
  function pan(channel,actor){
    const {pan,distance}=bearing(listener.current,actor);
    const stereo=ctx.createStereoPanner(),gain=ctx.createGain();
    stereo.pan.value=pan;
    gain.gain.value=1/(1+distance*.14);
    stereo.connect(gain).connect(channels[channel]);
    if(verbs[channel] && !riding){
      const send=ctx.createGain();
      send.gain.value=.25/(1+distance*.04);
      stereo.connect(send).connect(verbs[channel]);
    }
    return stereo;
  }
  const timer=window.setInterval(tick,90);
  return {
    set(active,levels,inside){
      enabled=active;
      riding=active && inside;
      onboard=riding && levels.Microbus>0;
      if(inside && !wasRiding) radio.seek=true;
      if(!inside){lastState=undefined;cue=null;}
      wasRiding=inside;
      if(!onboard){radio.pause?.();records?.pause();}
      if(!active) ambience.pause();
      master.gain.setTargetAtTime(active?1:0,ctx.currentTime,.045);
      for(const [name,value] of Object.entries(levels)){
        const cabin=name==='Microbus';
        const gain=cabin?(onboard?value:0):value*(inside && name!=='Rain'?.52:1);
        channels[name]?.gain.setTargetAtTime(gain,ctx.currentTime,cabin && !onboard?.036:.13);
      }
    },
    song(url){ radio.use?.(url); },
    // Plays one exchange for a key press right away, if its clips are decoded: `at` places it
    // with a person in the street, `cabin` inside the microbus. player:* lines are the player's
    // own voice. A cue asked for while another is still playing follows it after a breath, so a
    // request and its answer take turns. Returns whether it will play.
    cue(key,{at,cabin:inside=false}={}){
      if(!enabled || ctx.state!=='running') return false;
      const lines=bank.take(key);
      if(!lines) return false;
      const now=ctx.currentTime,self=key.startsWith('player:');
      const end=speak(lines,{cabin:inside?cabin:null,actor:self?null:at,self,street:!inside,cued:true},
        Math.max(now+.05,cuedUntil+.25));
      cuedUntil=end;
      if(inside) nextCabin=Math.max(nextCabin,end+6);
      return true;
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
      records?.stop();
      ambience.stop();
      for(const source of crowd.loops) source.stop();
      rain.stop();
      for(const voice of [cabinEngine,...streetEngines]) voice.stop();
      return ctx.close();
    },
  };
}
