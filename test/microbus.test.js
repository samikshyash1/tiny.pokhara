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

import { bodywork,bodyworkLimits } from '../src/world/bodywork.js';
import { limits } from '../src/world/anatomy.js';
import { fleet } from '../src/simulation/traffic.js';
test('vehicle bodywork is closed and outward and every vehicle fits the instanced meshes',()=>{
  for(const [name,mesh] of Object.entries(bodywork)){
    const p=mesh.attributes.position.array,index=mesh.index.array;
    assert.ok(bodyworkLimits[name]>0 && mesh.attributes.normal.array.every(Number.isFinite),name);
    let volume=0;
    for(let i=0;i<index.length;i+=3){
      const [a,b,c]=[index[i],index[i+1],index[i+2]].map(k=>[p[3*k],p[3*k+1],p[3*k+2]]);
      volume+=a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]);
    }
    assert.ok(volume>0,name);
  }
  const capacity={box:114,round:52,wheel:8,lit:8,glass:16,ring:1,...limits,...bodyworkLimits};
  for(const kind of fleet) for(const night of [false,true]){
    const count={};
    vehicle(shape=>{count[shape]=(count[shape]??0)+1;},{kind,seed:5,phase:0},night);
    for(const [shape,n] of Object.entries(count)) assert.ok(n<=capacity[shape],kind+' '+shape+' '+n);
  }
});
test('the boarded shuttle with its cabin and khalasi fits the single-vehicle meshes',()=>{
  const capacity={box:188,round:72,wheel:8,lit:8,glass:16,ring:1,...limits,...bodyworkLimits};
  for(const night of [false,true]){
    const count={};
    vehicle(shape=>{count[shape]=(count[shape]??0)+1;},{kind:'Microbus',seed:5,phase:0,detailed:true,door:1},night);
    assert.equal(count.face,1);
    for(const [shape,n] of Object.entries(count)) assert.ok(n<=capacity[shape],shape+' '+n);
  }
});
