import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync,readFileSync } from 'node:fs';
import { mixer,defaults } from '../src/simulation/audio.js';
import { bedLevels,beds,rainfall,recordedBed,shuffleBag,thunder } from '../src/simulation/ambience.js';
import { parse,playlist,recordings,songs } from '../src/simulation/music.js';
import { streetImpulse,walla } from '../src/simulation/foley.js';

const manifest=JSON.parse(readFileSync('public/voices/index.json','utf8'));

// A Web Audio stand-in whose nodes record connections, parameter automation and starts.
function fakeAudio(){
  const starts=[];
  const param=()=>({value:0,calls:[],setTargetAtTime(v,t){this.calls.push(['target',v,t]);},setValueAtTime(v,t){this.calls.push(['set',v,t]);},
    linearRampToValueAtTime(v,t){this.calls.push(['ramp',v,t]);},exponentialRampToValueAtTime(v,t){this.calls.push(['exp',v,t]);},
    cancelScheduledValues(t){this.calls.push(['cancel',0,t]);}});
  const node=()=>{
    const n={gain:param(),pan:param(),frequency:param(),Q:param(),detune:param(),playbackRate:param(),delayTime:param(),targets:[],
      connect(target){n.targets.push(target);return target;},start(...args){starts.push({node:n,args});},stop(){n.stopped=true;},setPeriodicWave(){}};
    return n;
  };
  const ctx={sampleRate:800,currentTime:0,state:'running',destination:node(),closed:false,
    createGain:node,createOscillator:node,createBiquadFilter:node,createDelay:node,createStereoPanner:node,createBufferSource:node,createWaveShaper:node,
    createConvolver:node,createMediaElementSource:node,
    createBuffer:(channels,length)=>({duration:length/800,getChannelData:()=>new Float32Array(length)}),
    decodeAudioData:async data=>({duration:1,id:data.byteLength-1}),close(){ctx.closed=true;return Promise.resolve();}};
  return {ctx,starts,voices:()=>starts.filter(s=>s.node.buffer?.duration===1).length};
}
function fakeBrowser(clips){
  const listeners={},saved=globalThis.fetch;
  const browser={tick:null,listeners,restore(){globalThis.fetch=saved;delete globalThis.window;}};
  globalThis.window={setInterval(fn){browser.tick=fn;return 1;},clearInterval(){browser.tick=null;},setTimeout(){},clearTimeout(){},
    addEventListener(type,fn){listeners[type]=fn;},removeEventListener(type){delete listeners[type];}};
  // Each clip's bytes encode its id so decoded buffers can be traced back to the manifest.
  globalThis.fetch=async url=>url.endsWith('index.json')?{json:async()=>({clips})}:{ok:false,arrayBuffer:async()=>new ArrayBuffer(Number(/(\d+)\.mp3$/.exec(url)?.[1]??0)+1)};
  return browser;
}
const settle=()=>new Promise(resolve=>setTimeout(resolve,5));

test('voice manifest lists distinct MP3 clips for every street, shop, cabin and rain exchange',()=>{
  const {clips}=manifest;
  assert.ok(!existsSync('public/voices/0.wav'));
  assert.equal(new Set(clips.map(c=>c.id)).size,clips.length);
  assert.equal(new Set(clips.map(c=>c.file)).size,clips.length);
  assert.equal(new Set(clips.map(c=>c.text)).size,clips.length);
  const groups=Map.groupBy(clips,c=>c.group),kinds={};
  for(const lines of groups.values()){
    kinds[lines[0].kind]=(kinds[lines[0].kind]??0)+1;
    assert.deepEqual(lines.map(c=>c.order),lines.map((_,i)=>i));
    assert.ok(lines.every(c=>c.kind===lines[0].kind && /[ऀ-ॿ]/.test(c.text)));
    if(lines.length>1) assert.ok(new Set(lines.map(c=>c.voice)).size>1);
  }
  assert.ok(kinds.talk>=40 && kinds.vendor>=15 && kinds.conductor+kinds.passenger>=15 && kinds.rain>=5);
  assert.ok(new Set(clips.map(c=>c.voice)).size>=20);
  for(const cue of ['board','go','ride','stop','exit']) assert.ok(clips.some(c=>c.cue===cue),cue);
  // Key-press cues, and the player always speaks with the same voice.
  const keys=new Set(clips.map(c=>c.kind+(c.cue?':'+c.cue:'')));
  for(const key of ['conductor:fare','conductor:change','greet','vendor:tea','vendor:snack','player:fare','player:greet','player:tea','player:snack'])
    assert.ok(keys.has(key),key);
  assert.equal(new Set(clips.filter(c=>c.kind==='player').map(c=>c.voice)).size,1);
  assert.ok(new Set(clips.filter(c=>c.kind==='greet').map(c=>c.voice)).size>=5);
  let total=0;
  for(const clip of clips){
    const data=readFileSync('public/voices/'+clip.file);
    total+=data.length;
    const frame=data.toString('ascii',0,3)==='ID3' ? 10+((data[6]<<21)|(data[7]<<14)|(data[8]<<7)|data[9]) : 0;
    assert.ok(data[frame]===0xff && (data[frame+1]&0xe0)===0xe0,clip.file);
    assert.ok(data.length>1500 && clip.duration>.4);
  }
  assert.ok(total<6e6);
});

test('songs are original sargam phrases whose bars fill their meter',()=>{
  assert.ok(songs.length>=4);
  assert.equal(new Set(songs.map(s=>s.step)).size,songs.length);
  for(const song of songs){
    for(const section of new Set(song.form.toLowerCase().split(' ')))
      for(const bar of song.parts[section]) assert.equal(parse(bar).reduce((sum,n)=>sum+n.length,0),song.meter,song.name+' '+bar);
  }
  const {ctx,starts}=fakeAudio();
  const play=playlist(ctx,ctx.destination,()=>0);
  for(let i=0;i<2000;i++){ctx.currentTime=i*.09;play();}
  const times=starts.map(s=>s.args[0]);
  assert.ok(times.every((t,i)=>!i || t>=times[i-1]-.2));
  assert.ok(Math.max(...times)>170);
});

test('street mixer keeps one clear conversation, a faint second at most, fades mute, and releases its timer',async()=>{
  const clips=[
    {id:0,file:'0.mp3',kind:'talk',group:0,order:0,voice:'f0'},{id:1,file:'1.mp3',kind:'talk',group:0,order:1,voice:'m1'},
    {id:2,file:'2.mp3',kind:'talk',group:1,order:0,voice:'f2'},{id:3,file:'3.mp3',kind:'talk',group:1,order:1,voice:'m3'},
    {id:4,file:'4.mp3',kind:'vendor',group:2,order:0,voice:'m4'},{id:5,file:'5.mp3',kind:'conductor',cue:'board',group:3,order:0,voice:'c0'}];
  const browser=fakeBrowser(clips),{ctx,voices,starts}=fakeAudio();
  try{
    const walkers=Array.from({length:8},(_,i)=>({x:i,z:2,kind:'Walk',role:i?'walking':'vendor'}));
    const mix=mixer(ctx,{current:{x:0,z:0,heading:0}},{current:[...walkers,{x:4,z:5,kind:'Car'}]},()=>.1);
    await settle();
    mix.set(true,defaults,false);
    for(let t=1;t<40;t+=.5){ctx.currentTime=t;browser.tick();await settle();}
    const talk=starts.filter(s=>s.args.length===1 && clips[s.node.buffer?.id]?.kind==='talk').map(s=>s.args[0]);
    assert.ok(talk.length>=8 && talk.length<=26,talk.join(" "));
    assert.ok(talk.some(t=>talk.some(u=>u<t && t<u+1)));
    for(const t of talk) assert.ok(talk.filter(u=>u<=t && t<u+1).length<=2);
    assert.ok(starts.some(s=>clips[s.node.buffer?.id]?.kind==='vendor'));
    const count=voices();
    mix.set(false,defaults,false);
    ctx.currentTime=60;
    browser.tick();
    assert.equal(voices(),count);
    assert.ok(browser.listeners.lightning);
    mix.close();
    assert.ok(!browser.tick && ctx.closed && !browser.listeners.lightning);
  }finally{browser.restore();}
});

test('the khalasi calls as passengers board the microbus',async()=>{
  const clips=[{id:0,file:'0.mp3',kind:'conductor',cue:'board',group:0,order:0,voice:'c0'}];
  const browser=fakeBrowser(clips),{ctx,voices}=fakeAudio();
  try{
    const ear={x:0,z:0,heading:0,kind:'Microbus',shuttle:{state:'boarding'}};
    const mix=mixer(ctx,{current:ear},{current:[]});
    await settle();
    mix.set(true,defaults,true);
    browser.tick();
    await settle();
    ctx.currentTime=.5;
    browser.tick();
    assert.equal(voices(),1);
    mix.close();
  }finally{browser.restore();}
});

test('music scheduling starts inside one cabin and stops on exit, mute or visibility loss',()=>{
  const saved=globalThis.fetch;
  let tick;
  globalThis.window={setInterval(fn){tick=fn;},clearInterval(){},setTimeout(){},clearTimeout(){}};
  globalThis.fetch=()=>new Promise(()=>{});
  try{
    const {ctx,starts}=fakeAudio();
    const mix=mixer(ctx,{current:null},{current:[]});
    assert.ok(!Object.hasOwn(defaults,'Music'));
    mix.set(true,defaults,false);
    tick();
    const ambient=starts.length;
    ctx.currentTime=.2;
    tick();
    assert.equal(starts.length,ambient);
    mix.set(true,defaults,true);
    tick();
    assert.ok(starts.length>ambient);
    const inside=starts.length;
    for(const args of [[true,defaults,false],[true,{...defaults,Microbus:0},true],[false,defaults,true]]){
      ctx.currentTime+=.23;
      mix.set(...args);
      tick();
      assert.equal(starts.length,inside);
    }
    mix.close();
  }finally{globalThis.fetch=saved;delete globalThis.window;}
});

test('rain bed follows shower intensity, drums on the cabin roof and thunder waits for its delay',()=>{
  const {ctx,starts}=fakeAudio();
  const rain=rainfall(ctx,ctx.destination,()=>.5);
  const level=()=>rain.bed.gain.calls.at(-1)[1];
  rain.update(0);
  assert.equal(level(),0);
  assert.equal(starts.length,0);
  rain.update(.2);
  const light=level(),drizzle=starts.length-4;
  let before=starts.length;
  rain.update(.9);
  assert.ok(level()>light && light>0);
  const downpour=starts.length-before;
  assert.ok(downpour>drizzle);
  before=starts.length;
  rain.update(.9,{inside:true});
  assert.ok(starts.length-before>downpour);
  ctx.currentTime=3;
  rain.update(0);
  assert.equal(level(),0);
  before=starts.length;
  assert.equal(thunder(ctx,ctx.destination,4,{rumble:rain.noise}),7);
  assert.ok(starts.slice(before).every(s=>s.args[0]===7));
  rain.stop();
});

test('exchanges do not repeat before every conversation has played',()=>{
  const next=shuffleBag([1,2,3,4,5,6]);
  let previous;
  for(let i=0;i<20;i++){
    const sequence=Array.from({length:6},next);
    assert.equal(new Set(sequence).size,6);
    assert.notEqual(previous,sequence[0]);
    previous=sequence.at(-1);
  }
});

test('the microbus door rolls and thuds, the khalasi slaps twice to leave and to stop, and engine loops stop on close',async()=>{
  const browser=fakeBrowser([]),{ctx,starts}=fakeAudio();
  try{
    const bus={x:0,z:0,heading:0,kind:'Microbus',state:'waiting',speed:0};
    const mix=mixer(ctx,{current:{x:0,z:-1,heading:0,kind:'Walk',speed:0,shuttle:bus}},{current:[]},()=>.3);
    await settle();
    mix.set(true,defaults,false);
    const at=(time,change)=>{ctx.currentTime=time;change?.();browser.tick();};
    // Rendered at the fake 800 Hz rate, the door roll is 0.72 s long; the thunk and slaps 0.4 s.
    const heard=(duration,from,to)=>starts.filter(s=>s.node.buffer?.duration===duration && s.args[0]>=from && s.args[0]<to).length;
    at(.1);
    assert.equal(heard(.72,0,1),0);
    at(1,()=>{bus.state='boarding';});
    assert.equal(heard(.72,1,1.05),1);
    assert.equal(heard(.4,1.7,1.75),1);
    mix.set(true,defaults,true);
    at(5,()=>{bus.state='closing';});
    assert.equal(heard(.72,5,5.05),1);
    assert.equal(heard(.4,5.75,5.8),1);
    assert.equal(heard(.4,6,6.5),2);
    at(6.5,()=>{bus.state='riding';});
    for(let t=6.6;t<30;t+=.09) at(t,()=>{bus.speed=Math.min(7.8,bus.speed+.05);});
    at(30,()=>{bus.state='stopped';bus.speed=0;});
    assert.equal(heard(.4,30,30.5),2);
    const engines=starts.filter(s=>s.node.loop && s.node.buffer?.duration===1.6);
    assert.ok(engines.length>=1);
    // The diesel climbs from idle as the van pulls away.
    const rates=engines.flatMap(s=>s.node.playbackRate.calls.map(call=>call[1]));
    assert.ok(Math.min(...rates)<.7 && Math.max(...rates)>1.2,rates.join(' '));
    mix.close();
    assert.ok(starts.filter(s=>s.node.loop).every(s=>s.node.stopped));
  }finally{browser.restore();}
});

// A media element stand-in: records its source, plays and pauses, and fires events on demand.
class FakeElement{
  static all=[];
  constructor(src){this.attrs={};this.listeners={};this.paused=true;this.ended=false;this.currentTime=0;this.duration=NaN;this.plays=0;
    if(src) this.src=src;FakeElement.all.push(this);}
  set src(value){this.attrs.src=value;}
  get src(){return this.attrs.src;}
  getAttribute(name){return this.attrs[name]??null;}
  removeAttribute(name){delete this.attrs[name];}
  addEventListener(type,fn){(this.listeners[type]??=[]).push(fn);}
  fire(type){for(const fn of this.listeners[type]??[]) fn();}
  play(){this.paused=false;this.plays++;return Promise.resolve();}
  pause(){this.paused=true;}
}

test('the street reverb has reflections off the facades and a tail that dies within a second',()=>{
  const [left,right]=streetImpulse(8000,()=>.37);
  assert.equal(left.length,8800);
  assert.equal(left[0],0);
  const energy=(ear,from,to)=>ear.slice(from,to).reduce((sum,x)=>sum+x*x,0);
  assert.ok(energy(left,0,400)>energy(left,400,4000) && energy(left,4000,8800)<energy(left,0,8800)*.01);
  assert.ok(left.findIndex(x=>x)!==right.findIndex(x=>x));
});

test('the crowd loop layers many voices, wraps seamlessly and is levelled',()=>{
  const voices=[0,1,2].map(k=>Float32Array.from({length:4000},(_,i)=>Math.sin(i*(.3+k*.1))*Math.sin(i/700)));
  let seed=1;
  const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const [left,right]=walla(voices,2000,1000,random,{seconds:10,density:3});
  assert.equal(left.length,10000);
  const rms=Math.sqrt([...left,...right].reduce((sum,x)=>sum+x*x,0)/20000);
  assert.ok(Math.abs(rms-.1)<1e-3,rms);
  // Busy from start to end: no silent second anywhere in the loop, so no audible seam or gap.
  for(let second=0;second<10;second++) assert.ok(left.slice(second*1000,second*1000+1000).some(x=>Math.abs(x)>.01),second);
  assert.ok(left.some((x,i)=>Math.abs(x-right[i])>.01));
});

test('recorded beds follow traffic and crowds, give way to the lake, and duck in rain and in the cabin',()=>{
  const quiet=bedLevels({people:0,traffic:0}),busy=bedLevels({people:14,traffic:3});
  assert.ok(busy.street>quiet.street && quiet.street>0 && busy.bazaar>.95 && quiet.bazaar===0 && busy.lake===0);
  const shore=bedLevels({people:3,traffic:1,lake:true});
  assert.ok(shore.lake===1 && shore.street<bedLevels({people:3,traffic:1}).street);
  const wet=bedLevels({people:14,traffic:3,rain:1}),cabin=bedLevels({people:14,traffic:3,lake:true,inside:true});
  assert.ok(wet.bazaar<busy.bazaar*.3 && wet.street<busy.street && cabin.lake===0 && cabin.bazaar<busy.bazaar*.5);
  for(const bed of Object.values(beds)) assert.ok(existsSync('public'+bed.file),bed.file);
  for(const track of recordings) assert.ok(existsSync('public'+track.file),track.file);
});

test('a recorded bed crossfades its two players at the loop end and pauses when silent',()=>{
  globalThis.window={Audio:FakeElement};
  FakeElement.all=[];
  try{
    const {ctx}=fakeAudio();
    const bed=recordedBed(ctx,ctx.destination,'/audio/ambience/street.mp3',()=>.5);
    const [a,b]=FakeElement.all;
    bed.update(.5);
    assert.ok(a.src && !a.paused && b.paused && !b.src);
    a.duration=100;
    a.currentTime=97;
    ctx.currentTime=1;
    bed.update(.5);
    assert.ok(!b.paused && b.currentTime===0 && b.src===a.src);
    ctx.currentTime=2;
    bed.update(0);
    assert.ok(!b.paused);
    ctx.currentTime=9;
    bed.update(0);
    assert.ok(a.paused && b.paused);
    b.fire('error');
    assert.ok(bed.failed);
    bed.stop();
    assert.ok(!a.src && !b.src);
  }finally{delete globalThis.window;}
});

test('the bus plays the bundled Nepali recordings, yields to a picked song, and stops them on close',async()=>{
  const browser=fakeBrowser([]),{ctx}=fakeAudio();
  FakeElement.all=[];
  Object.assign(globalThis.window,{Audio:FakeElement,setTimeout(fn){fn();}});
  try{
    const ear={x:0,z:0,heading:0,kind:'Microbus',shuttle:{state:'riding',speed:3}};
    const mix=mixer(ctx,{current:ear},{current:[]},()=>.4);
    await settle();
    mix.set(true,defaults,true);
    browser.tick();
    const music=FakeElement.all.find(e=>e.src?.startsWith('/audio/music/'));
    assert.ok(music && !music.paused);
    assert.ok(recordings.some(track=>track.file===music.src));
    // Another song comes up after this one ends.
    const first=music.src;
    music.ended=true;
    music.fire('ended');
    assert.notEqual(music.src,first);
    mix.song('blob:mine');
    ctx.currentTime=1;
    browser.tick();
    const mine=FakeElement.all.find(e=>e.src==='blob:mine');
    assert.ok(mine && !mine.paused && music.paused);
    mix.close();
    assert.ok(FakeElement.all.every(e=>e.paused) && !music.src);
  }finally{browser.restore();}
});

test('a cue plays its exchange at once, the player centred, an answer after it, and the khalasi waits',async()=>{
  const clips=[
    {id:0,file:'0.mp3',kind:'player',cue:'fare',group:0,order:0,voice:'p0'},
    {id:1,file:'1.mp3',kind:'conductor',cue:'change',group:1,order:0,voice:'c0'},
    {id:2,file:'2.mp3',kind:'conductor',cue:'ride',group:2,order:0,voice:'c0'},
    {id:3,file:'3.mp3',kind:'greet',group:3,order:0,voice:'f1'}];
  const browser=fakeBrowser(clips),{ctx,starts}=fakeAudio();
  try{
    const ear={x:0,z:0,heading:0,kind:'Microbus',shuttle:{state:'riding',speed:3}};
    const mix=mixer(ctx,{current:ear},{current:[]},()=>.2);
    await settle();
    assert.equal(mix.cue('player:fare',{cabin:true}),false);
    mix.set(true,defaults,true);
    assert.equal(mix.cue('missing'),false);
    assert.equal(mix.cue('player:fare',{cabin:true}),true);
    assert.equal(mix.cue('conductor:change',{cabin:true}),true);
    const line=id=>starts.find(s=>s.node.buffer?.id===id);
    assert.equal(line(0).node.targets[0].pan.value,0);
    assert.ok(line(1).args[0]>=line(0).args[0]+1.25);
    for(let t=.1;t<8;t+=.09){ctx.currentTime=t;browser.tick();}
    assert.ok(!line(2) || line(2).args[0]>line(1).args[0]+1);
    // In the street, a greeting answered by someone standing nearby.
    mix.set(true,defaults,false);
    assert.equal(mix.cue('greet',{at:{x:1,z:1}}),true);
    mix.close();
  }finally{browser.restore();}
});
