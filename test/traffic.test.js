import test from 'node:test';
import assert from 'node:assert/strict';
import { fleet,trip,traffic } from '../src/simulation/traffic.js';
import { lanePosition } from '../src/simulation/lanes.js';
import { vehicle } from '../src/simulation/vehicles.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
const road=(a,b,p,q)=>({a,b,points:[p,q],id:a+'-'+b,kind:'primary',tags:{highway:'primary',oneway:'yes'}});
const start=road(1,2,[0,0],[0,40]),turn=road(2,3,[0,40],[40,40]),wrong=road(4,2,[-40,40],[0,40]);
const links=new Map([[2,[start,wrong,turn]]]);
const terrain={heightAt:()=>0},spatial=createSpatialIndex();
test('all vehicle types follow connected legal turns across way IDs',()=>{
  for(const kind of fleet){
    const path=trip(start,1,kind,links);
    assert.deepEqual(path,[{road:turn,sign:1}]);
    const actor={...lanePosition(start,.75,1,false,terrain),road:start,t:.75,sign:1,kind,path,phase:0,speed:5,wanted:6,waiting:0};
    const scene={actors:[actor],stops:[]};
    for(let i=0;i<100;i++){
      const {x,z}=actor;
      traffic(actor,.05,scene,terrain,spatial,null);
      assert.ok(Math.hypot(actor.x-x,actor.z-z)<.42);
    }
    assert.equal(actor.road,turn);
    assert.ok(actor.x>10);
    vehicle((shape,...args)=>assert.ok(args.every(v=>typeof v==='string'||Number.isFinite(v))),{...actor,seed:1},false);
  }
});

test('car queues behind a stopped vehicle and resumes',()=>{
  const actor={...lanePosition(start,.2,1,false,terrain),road:start,t:.2,sign:1,kind:'Car',path:[],phase:0,speed:4,wanted:6,waiting:0};
  const scene={actors:[actor,{x:actor.x,z:20,kind:'Taxi'}],stops:[]};
  for(let i=0;i<100;i++) traffic(actor,.05,scene,terrain,spatial,null);
  assert.ok(actor.z<15 && actor.speed===0);
  scene.actors.pop();
  for(let i=0;i<30;i++) traffic(actor,.05,scene,terrain,spatial,null);
  assert.ok(actor.speed>2);
});

import { pedestrian } from '../src/simulation/pedestrians.js';
import { population } from '../src/simulation/mobility.js';

test('walkers pause for a vehicle, resume and reverse on the same verge at dead ends',()=>{
  const p={...lanePosition(start,.9,1,true,terrain),seed:9,kind:'Walk',road:start,t:.9,sign:1,scale:1,phase:0,stride:0,speed:0,wanted:1.4};
  const scene={actors:[p,{x:p.x,z:p.z+2,heading:0,kind:'Car'}],stops:[],links:new Map()};
  const x=p.x,z=p.z;
  for(let i=0;i<20;i++) pedestrian(p,.05,scene,terrain,spatial,null);
  assert.equal(p.z,z);
  scene.actors.pop();
  for(let i=0;i<160;i++) pedestrian(p,.05,scene,terrain,spatial,null);
  assert.ok(p.z<z && p.sign===-1 && p.x===x);
});

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { activeTiles,decodeChunk } from '../src/geo/dataset.js';

function district(center){
  const {version}=JSON.parse(readFileSync('public/city/manifest.json'));
  return activeTiles(center).slice(0,4).map(tile=>decodeChunk(JSON.parse(gunzipSync(
    readFileSync('public/city/'+version+'/'+tile.id.replaceAll('/','-')+'.gz'))),tile));
}

test('park residents use actual garden seats and idle without drifting',()=>{
  const chunks=district([83.9649544,28.2030436]);
  const scene=population(chunks,[-2050,800],terrain,createSpatialIndex(chunks));
  const seated=scene.actors.find(a=>a.role==='seated');
  assert.ok(seated);
  const x=seated.x;
  pedestrian(seated,.05,scene,terrain,spatial,null);
  assert.equal(seated.x,x);
});

test('a mapped crossing permits a continuous change of verge',()=>{
  const p={...lanePosition(start,1,1,true,terrain),seed:9,kind:'Walk',road:start,t:1,sign:1,scale:1,phase:0,stride:0,speed:0,wanted:1.4};
  const scene={actors:[p],stops:[{kind:'crossing',x:0,z:40}],links:new Map()};
  for(let i=0;i<180;i++){
    const x=p.x;
    pedestrian(p,.05,scene,terrain,spatial,null);
    assert.ok(Math.abs(p.x-x)<.08);
  }
  assert.ok(p.x<0 && p.z<40);
});

import { carryTraffic,stepActor } from '../src/simulation/mobility.js';
import { project } from '../src/geo/projection.js';
import { openingFocus } from '../src/geo/config.js';
import { intersections } from '../src/simulation/signals.js';
test('Lakeside simulation remains finite and carries traffic through tile updates',()=>{
  const chunks=district(openingFocus),index=createSpatialIndex(chunks),focus=project(openingFocus);
  const scene=population(chunks,focus,terrain,index);
  scene.signals=intersections(chunks,focus);
  let peak=0;
  for(let i=0;i<600;i++){
    let count=0;
    for(const a of scene.actors){
      stepActor(a,1/30,scene,terrain,index,null);
      if(a.hidden) continue;
      assert.ok([a.x,a.y,a.z,a.heading,a.speed].every(Number.isFinite));
      if(a.kind!=='Walk') count++;
    }
    peak=Math.max(peak,count);
  }
  assert.ok(peak>0);
  const next=population(chunks,focus,terrain,index);
  carryTraffic(scene.actors,next);
  for(const car of next.actors.filter(a=>!a.hidden && a.kind!=='Walk')){
    assert.ok(scene.actors.some(a=>a.x===car.x && a.z===car.z));
  }
});

test('junction timing stops an approaching vehicle and releases it on green',()=>{
  const roads=[start,turn,road(5,2,[-40,40],[0,40])];
  const signals=intersections([{roads}],[0,40]);
  const p={...lanePosition(start,.65,1,false,terrain),road:start,t:.65,sign:1,kind:'Car',path:[{road:turn,sign:1}],phase:0,speed:5,wanted:6,waiting:0};
  const scene={actors:[p],stops:[],signals};
  const original=Date.now;
  try{
    Date.now=()=>16000;
    for(let i=0;i<120;i++) traffic(p,1/30,scene,terrain,spatial,null);
    assert.ok(p.z<34 && p.speed===0);
    Date.now=()=>30000;
    for(let i=0;i<150;i++) traffic(p,1/30,scene,terrain,spatial,null);
    assert.equal(p.road,turn);
    assert.ok(p.speed>0);
  }finally{Date.now=original;}
});

import { wheels,chassis } from '../src/simulation/chassis.js';
test('wheel travel, front steering and axle height follow each vehicle',()=>{
  for(const kind of fleet){
    const actor={kind,seed:9,phase:0,speed:4};
    const [radius]=wheels[kind];
    chassis(actor,2*Math.PI*radius,.5,x=>2+x*.13);
    assert.ok(Math.abs(actor.phase-2*Math.PI)<1e-6);
    assert.equal(actor.y,2);
    assert.ok(Math.abs(Math.tan(-actor.pitch)-.13)<1e-6);
    const rims=[];
    vehicle((shape,...parts)=>{if(shape==='wheel')rims.push(parts);},actor,false);
    for(const rim of rims) assert.equal(rim.at(-1),rim[2]>0?-.22:0);
  }
});

import { streetLife } from '../src/simulation/streetLife.js';
test('Lakeside has accessible outdoor seating and shopping at mapped businesses',()=>{
  const chunks=district(openingFocus),index=createSpatialIndex(chunks);
  const patios=streetLife(chunks,project(openingFocus),terrain,index);
  assert.ok(patios.parasols.length>0);
  assert.ok(patios.people.some(p=>p.role==='tea'));
  assert.ok(patios.people.some(p=>p.role==='shopping'));
  for(const p of patios.people){
    assert.ok(!index.waterAt(p.x,p.z) && !index.blocksBuilding(p.x,p.z,.33,2));
  }
});
