import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mixer,defaults } from '../src/simulation/audio.js';

test('street voices decode as distinct nonempty PCM files',()=>{
  const lines=new Set();
  for(let i=0;i<32;i++){
    const data=readFileSync('public/voices/'+i+'.wav');
    assert.equal(data.toString('ascii',0,4),'RIFF');
    assert.equal(data.readUInt16LE(20),1);
    assert.ok(data.length>22050 && data.subarray(44).some(v=>v));
    lines.add(data.toString('base64'));
  }
  assert.equal(lines.size,32);
});

test('street mixer schedules speech, fades mute, and releases its timer',async()=>{
  const saved=globalThis.fetch;
  let tick,voices=0,closed=false;
  globalThis.window={setInterval(fn){tick=fn;return 1;},clearInterval(){tick=null;}};
  globalThis.fetch=async()=>({arrayBuffer:async()=>new ArrayBuffer(0)});
  try{
    const param={setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
    const node={gain:param,pan:param,frequency:param,delayTime:{},connect(){return node;},start(){},stop(){}};
    const ctx={sampleRate:80,createBuffer:()=>({getChannelData:()=>new Float32Array(240)}),state:'running',currentTime:0,createGain:()=>node,createOscillator:()=>node,
      createBiquadFilter:()=>node,createDelay:()=>node,createStereoPanner:()=>node,createBufferSource:()=>({...node,start(...args){if(args.length===1) voices++;}}),
      decodeAudioData:async()=>({duration:1}),close(){closed=true;}};
    const mix=mixer(ctx,{current:{x:0,z:0,heading:0}},{current:[{x:1,z:1,kind:'Walk'},{x:4,z:5,kind:'Car'}]});
    await new Promise(resolve=>setTimeout(resolve,1));
    mix.set(true,defaults,false);
    ctx.currentTime=6;
    tick();
    assert.ok(voices>0);
    const count=voices;
    mix.set(false,defaults,true);
    ctx.currentTime=26;
    tick();
    assert.equal(voices,count);
    mix.close();
    assert.ok(!tick && closed);
  }finally{globalThis.fetch=saved;delete globalThis.window;}
});

test('music scheduling starts inside one cabin and stops on exit, mute or visibility loss',()=>{
  const saved=globalThis.fetch;
  let tick,notes=0;
  globalThis.window={setInterval(fn){tick=fn;},clearInterval(){}};
  globalThis.fetch=()=>new Promise(()=>{});
  try{
    const param={setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
    const node={gain:param,pan:param,frequency:param,delayTime:{},connect(){return node;},start(){notes++;},stop(){}};
    const ctx={sampleRate:80,createBuffer:()=>({getChannelData:()=>new Float32Array(240)}),currentTime:0,state:'running',createGain:()=>node,createBiquadFilter:()=>node,createDelay:()=>node,
      createStereoPanner:()=>node,createOscillator:()=>node,close(){}};
    const mix=mixer(ctx,{current:null},{current:[]});
    assert.ok(!Object.hasOwn(defaults,'Music'));
    mix.set(true,defaults,false);
    tick();
    const ambient=notes;
    ctx.currentTime=.2;
    tick();
    assert.equal(notes,ambient);
    mix.set(true,defaults,true);
    tick();
    assert.ok(notes>ambient);
    const inside=notes;
    for(const args of [[true,defaults,false],[true,{...defaults,Microbus:0},true],[false,defaults,true]]){
      ctx.currentTime+=.23;
      mix.set(...args);
      tick();
      assert.equal(notes,inside);
    }
    mix.close();
  }finally{globalThis.fetch=saved;delete globalThis.window;}
});

import { shuffleBag } from '../src/simulation/ambience.js';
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
