import test from 'node:test';
import assert from 'node:assert/strict';
import { vehicle } from '../src/simulation/vehicles.js';

function model(door,detailed){
  const parts=[];
  vehicle((...args)=>parts.push(args),{kind:'Microbus',seed:12,phase:.2,door,detailed},true);
  return parts;
}
test('microbus has a clear interior, framed glazing and moving boarding panel',()=>{
  for(const detailed of [true,false]){
    const closed=model(0,detailed),open=model(1,detailed);
    assert.ok(open.filter(p=>p[0]==='box').length<(detailed?188:114));
    assert.equal(closed.filter(p=>p[0]==='glass').length,10);
    const door=parts=>parts.some(([shape,x,,z])=>shape==='glass' && x>.9 && Math.abs(z-.63)<.1);
    assert.ok(door(closed) && !door(open));
    assert.ok(!open.some(([shape,x,y,z,w,h,d])=>shape==='box' && Math.abs(x)<w/2 && Math.abs(y-1.75)<h/2 && Math.abs(z+.8)<d/2));
    if(detailed) assert.ok(open.some(p=>p[0]==='ring'));
  }
});

import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { project } from '../src/geo/projection.js';
import { openingFocus } from '../src/geo/config.js';
import { activeTiles,decodeChunk } from '../src/geo/dataset.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { advanceShuttle,createShuttle,interact,local,shuttleRoute } from '../src/simulation/shuttle.js';

const {version}=JSON.parse(readFileSync('public/city/manifest.json'));
const chunks=activeTiles(openingFocus).slice(0,4).map(tile=>decodeChunk(JSON.parse(gunzipSync(
  readFileSync('public/city/'+version+'/'+tile.id.replaceAll('/','-')+'.gz'))),tile));
const spatial=createSpatialIndex(chunks),terrain={heightAt:(x,z)=>.02*z+.01*x};
const route=shuttleRoute(chunks);
const [x,z]=project(openingFocus);
test('Lakeside boarding, travel and exit follow the mapped road with bounded steps',()=>{
  const bus=createShuttle(route,terrain,spatial);
  const walker={x,z};
  interact(bus,walker,terrain,spatial,[]);
  assert.equal(bus.state,'boarding');
  for(let i=0;i<4200 && bus.state!=='stopped';i++){
    const before={...bus};
    const pose=advanceShuttle(bus,1/60,terrain,spatial,[]);
    if(pose){
      assert.ok(Math.hypot(pose.x-walker.x,pose.z-walker.z)<.04);
      Object.assign(walker,pose);
    }
    if(bus.speed) assert.equal(bus.door,0);
    assert.ok(Math.hypot(bus.x-before.x,bus.z-before.z)<.17);
    assert.ok(!spatial.blocksBuilding(bus.x,bus.z,1,2.45));
    assert.ok(spatial.nearestRoad(bus.x,bus.z,3));
  }
  assert.equal(bus.state,'stopped');
  assert.ok(bus.distance<route.path.at(-1).end-8);
  assert.ok(Math.hypot(bus.x+2745.597,bus.z+419.696)<9);
  interact(bus,walker,terrain,spatial,[{kind:'Car',...local(bus,2,.63)}]);
  assert.equal(bus.state,'stopped');
  interact(bus,walker,terrain,spatial,[]);
  assert.equal(bus.state,'exiting');
  for(let i=0;i<520;i++){
    const pose=advanceShuttle(bus,1/60,terrain,spatial,[]);
    if(bus.state==='leaving') assert.ok(Number.isFinite(pose?.heading));
    if(pose) Object.assign(walker,pose);
  }
  assert.equal(bus.state,'arrived');
  assert.equal(bus.door,0);
  assert.ok(spatial.covered(walker.x,walker.z) && !spatial.blocksBuilding(walker.x,walker.z,.4,1.8));
});
test('shuttle brakes behind traffic, resumes and honors a requested stop',()=>{
  const bus=createShuttle(route,terrain,spatial);
  bus.state='riding';
  const car={kind:'Car',...local(bus,0,14)};
  for(let i=0;i<180;i++) advanceShuttle(bus,1/30,terrain,spatial,[car]);
  assert.equal(bus.speed,0);
  assert.ok(Math.hypot(bus.x-car.x,bus.z-car.z)>5);
  for(let i=0;i<120;i++) advanceShuttle(bus,1/30,terrain,spatial,[]);
  assert.ok(bus.speed>5);
  interact(bus,{x,z},terrain,spatial,[]);
  for(let i=0;i<120;i++) advanceShuttle(bus,1/30,terrain,spatial,[]);
  assert.equal(bus.state,'stopped');
});

import { companion } from '../src/simulation/shuttle.js';
test('a companion crosses the threshold only after the door opens',()=>{
  const bus=createShuttle(route,terrain,spatial);
  interact(bus,{x,z},terrain,spatial,[]);
  let p=companion(bus,terrain,spatial);
  for(let i=0;i<200;i++){
    advanceShuttle(bus,1/60,terrain,spatial,[]);
    const next=companion(bus,terrain,spatial);
    const change=Math.hypot(p.x-next.x,p.z-next.z);
    assert.ok(change<.05);
    if(change>.001) assert.equal(bus.door,1);
    p=next;
  }
  assert.equal(p.role,'seated');
});
