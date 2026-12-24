import test from 'node:test';
import assert from 'node:assert/strict';
import {styleFor,frontage} from '../src/world/architecture.js';
import {lanePosition} from '../src/simulation/mobility.js';
import {person} from '../src/simulation/people.js';
import {vehicle} from '../src/simulation/vehicles.js';
import {advanceMovement} from '../src/geo/movement.js';
import {createSpatialIndex} from '../src/geo/spatial.js';

const terrain={heightAt:()=>0,minX:-100,maxX:100,minZ:-100,maxZ:100};
const road={kind:'primary',tags:{highway:'primary',oneway:'yes'},points:[[0,-100],[0,100]]};
const spatial=createSpatialIndex([{roads:[road],water:[],buildings:[]}]);

test('mapped purpose survives multiple tenants and frontage faces the street',()=>{
  const b={tags:{building:'hotel'},tenants:[['a','cafe','A'],['b','bank','B']],rings:[[[8,0],[18,0],[18,10],[8,10]]]};
  assert.equal(styleFor(b).family,'Lodging');
  assert.equal(frontage(b,spatial).x,8);
  assert.equal(styleFor({}).basis,'estimated');
});

test('actors use finite geometry and left-hand lanes',()=>{
  const draw=(shape,...args)=>assert.ok(args.every(n=>typeof n==='string'||Number.isFinite(n)));
  person(draw,42,1,.9);
  for(const kind of ['Motorcycle','Scooter','Car','Microbus']) vehicle(draw,{kind,seed:88,phase:2},true);
  assert.ok(lanePosition(road,.5,1,false,terrain).x>0);
});

test('vehicle types differ in speed, respect one-way streets and stop for pedestrians',()=>{
  function drive(vehicle,heading=0,obstacles=[]){
    const state={x:0,z:0,speed:0,sideSpeed:0,heading};
    for(let i=0;i<120;i++) advanceMovement('Drive',state,{vehicle,forward:1,steer:0,obstacles},1/60,terrain,spatial);
    return state.z;
  }
  assert.ok(drive('Motorcycle')>drive('Scooter'));
  assert.equal(drive('Car',Math.PI),0);
  assert.ok(drive('Car',0,[{x:0,z:8,kind:'Walk'}])<8);
});

import { gait,foot } from '../src/simulation/gait.js';

test('walk, turn, run, stop and plant feet by distance',()=>{
  const state={x:0,z:0,heading:0,speed:0,sideSpeed:0,phase:0,stride:0};
  function step(forward,boost=false){
    const {x,z}=state;
    advanceMovement('Walk',state,{forward,boost,strafe:0},1/60,terrain,spatial);
    gait(state,Math.hypot(state.x-x,state.z-z),1/60);
  }
  step(0);
  assert.equal(state.phase,0);
  for(let i=0;i<60;i++) step(1);
  assert.ok(state.speed>2 && state.run===0);
  state.heading=Math.PI/2;
  for(let i=0;i<60;i++) step(1,true);
  assert.ok(state.x>4 && state.run>.95);
  for(let i=0;i<90;i++) step(0);
  assert.ok(state.stride<.001);
  for(const run of [0,1]){
    const a=foot(0,1,1,run),b=foot(.2*Math.PI,1,1,run);
    assert.equal(a.y,b.y);
    assert.ok(Math.abs(a.z-b.z-.1*(1.65+1.05*run))<1e-6);
  }
});

test('drive with steering, brake to rest, reverse and escape overlaps',()=>{
  const roads=createSpatialIndex([{roads:[{...road,tags:{highway:'primary'}}],water:[],buildings:[]}]);
  for(const vehicle of ['Motorcycle','Car','Scooter','Microbus']){
    const state={x:0,z:0,speed:0,sideSpeed:0,heading:0};
    const step=(forward,steer,brake=false,obstacles=[])=>advanceMovement('Drive',state,
      {vehicle,forward,steer,brake,obstacles},1/60,terrain,roads);
    for(let i=0;i<35;i++) step(1,1);
    assert.ok(state.z>0 && state.heading<0 && state.heading>-.8);
    for(let i=0;i<30;i++) step(1,0,true);
    assert.equal(state.speed,0);
    const obstacle={x:state.x,z:state.z+.4,kind:'Walk'};
    for(let i=0;i<30;i++) step(-1,0,false,[obstacle]);
    assert.ok(state.speed<0 && state.z<obstacle.z-.5);
    for(let i=0;i<30;i++) step(1,0);
    assert.ok(state.speed>0);
  }
});

import { nextTrack,playlist } from '../src/simulation/music.js';
test('microbus alternates melodies and schedules finite notes',()=>{
  for(let old=0;old<3;old++) for(const r of [0,.99]) assert.notEqual(nextTrack(old,()=>r),old);
  let notes=0;
  const param={value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}};
  const node={gain:param,frequency:param,Q:param,detune:param,connect(){return node;},start(time){assert.ok(Number.isFinite(time));notes++;},stop(time){assert.ok(Number.isFinite(time));}};
  const ctx={currentTime:0,sampleRate:100,createGain:()=>node,createOscillator:()=>node,createBiquadFilter:()=>node,createBufferSource:()=>node,
    createBuffer:(c,length)=>({getChannelData:()=>new Float32Array(length)})};
  const tick=playlist(ctx,node);
  for(;ctx.currentTime<60;ctx.currentTime+=.08) tick();
  assert.ok(notes>1000 && notes<4000,notes);
});

import { horn,bearing } from '../src/simulation/audio.js';
test('stereo follows heading and horn variants have cooldowns',()=>{
  assert.equal(bearing({x:0,z:0,heading:0},{x:2,z:0}).pan,-1);
  const pitches=[];
  const param=()=>({value:0,setValueAtTime(v){if(this.pitch && v)pitches.push(v);},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  const node=()=>{const n={gain:param(),frequency:{...param(),pitch:true},Q:param(),detune:param(),connect(t){return t;},start(){},stop(){n.stopped=true;}};return n;};
  const out=node(),oscillators=[];
  const ctx={currentTime:8,createGain:node,createBiquadFilter:node,createWaveShaper:node,
    createOscillator:()=>{const n=node();oscillators.push(n);return n;}};
  // A pressure horn on the microbus, deeper than a scooter's peep.
  assert.equal(horn(ctx,out,'Microbus',()=>.5),15.5);
  const bus=pitches.splice(0);
  assert.ok(horn(ctx,out,'Scooter',()=>.9)>12);
  assert.ok(Math.max(...bus)<Math.min(...pitches.filter(f=>f>100)));
  // Every oscillator, the pitch wobble included, is scheduled to stop.
  assert.ok(oscillators.length>3 && oscillators.every(o=>o.stopped));
});

import { outfits } from '../src/simulation/people.js';
test('each outfit has distinct geometry within the actor batch budget',()=>{
  const signatures=new Set();
  for(const outfit of outfits){
    const parts=[];
    person((...args)=>parts.push(args),87291,1,.7,'player',{outfit});
    assert.ok(parts.filter(([shape])=>shape==='round').length<=32);
    signatures.add(JSON.stringify(parts));
  }
  assert.equal(signatures.size,outfits.length);
});

import { intersections,phase,approachSpeed } from '../src/simulation/signals.js';
test('major shared nodes have exclusive green phases and a stop line',()=>{
  const roads=[[0,25],[0,-25],[25,0]].map((end,i)=>({...road,tags:{highway:'primary'},points:[end,[0,0]],a:i+1,b:30}));
  const signals=intersections([{roads}],[0,0]);
  assert.equal(signals.get(30).length,3);
  for(let t=0;t<30;t++) assert.ok(phase(30,0,t)!=='green'||phase(30,1,t)!=='green');
  assert.equal(phase(30,0,12),'yellow');
  const actor={road:roads[0],length:25,sign:1,t:.74,wanted:7};
  assert.equal(approachSpeed(actor,signals,17),0);
  assert.equal(approachSpeed(actor,signals,4),7);
});

test('both player profiles support every outfit and footwear in the detailed batch',()=>{
  for(const type of ['Girl','Boy']) for(const outfit of outfits) for(const footwear of ['Sneakers','Boots','Casual shoes']){
    const profile={type,outfit,footwear,hairstyle:'Ponytail',skin:'#b5734c',hair:'#311b17',fabric:'#d8b646',accessory:'Glasses'};
    const parts=[];
    person((...args)=>parts.push(args),87291,2,.9,'player',{outfit,profile,run:1});
    assert.ok(parts.every(args=>args.every(x=>typeof x==='string' || Number.isFinite(x))));
    assert.ok(parts.filter(([shape])=>shape==='round').length<72);
    for(const color of [profile.skin,profile.hair,profile.fabric]) assert.ok(parts.some(a=>a.includes(color)));
  }
});
