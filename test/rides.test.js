import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { project, unproject } from '../src/geo/projection.js';
import { openingFocus } from '../src/geo/config.js';
import { buildGraph } from '../src/geo/roadGraph.js';
import { landmarkPlaces } from '../src/geo/places.js';
import { busPath, rideTarget, rideTargets } from '../src/geo/rides.js';
import { activeTiles, decodeChunk } from '../src/geo/dataset.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { tileCorners, tilePoint } from '../src/geo/tiles.js';
const tileCenter=({x,y,zoom})=>{ const [w,south,e,n]=tileCorners(x,y,zoom); return [(w+e)/2,(south+n)/2]; };
import { advanceShuttle, busPoint, continueRoute, createShuttle, drivenRoute, dropDistance, interact, landing, local,
  pickupDistance, relative, shuttleRoute } from '../src/simulation/shuttle.js';

const {version}=JSON.parse(readFileSync('public/city/manifest.json'));
const raw=JSON.parse(gunzipSync(readFileSync('public/city/'+version+'/graph.gz')));
const graph=buildGraph(raw,'Car');
const tags=new Map(raw.ways.map(([t])=>[t.id,t]));
const lakeside=project(openingFocus);
const chunkCache=new Map();
function chunksAround(points){
  const ids=new Map();
  for(const [x,z] of points){
    const [column,row]=tilePoint(unproject(x,z),14).map(Math.floor);
    ids.set(`14/${column}/${row}`,{x:column,y:row,zoom:14,id:`14/${column}/${row}`});
  }
  return [...ids.values()].map(tile=>{
    if(!chunkCache.has(tile.id)) chunkCache.set(tile.id,decodeChunk(JSON.parse(gunzipSync(
      readFileSync('public/city/'+version+'/'+tile.id.replaceAll('/','-')+'.gz'))),tile));
    return chunkCache.get(tile.id);
  });
}
const terrain={heightAt:()=>0};

test('every landmark has a ride verdict and every reachable stop is a connected road node',()=>{
  const targets=rideTargets();
  assert.equal(targets.length,landmarkPlaces.length);
  for(const target of targets){
    assert.ok(target.name && target.nepali,target.id);
    if(!target.reachable) continue;
    const node=graph.nodes.get(target.stop.node);
    assert.ok(node,target.id);
    const [x,z]=project(target.stop.coordinates);
    assert.ok(Math.hypot(node.x-x,node.z-z)<1,target.id);
    // Phewa's marker is mid-lake; its riders get off at the boat ghat.
    if(target.id!=='phewa') assert.ok(target.walk<400,target.id+' '+target.walk);
    const plan=busPath(graph,tags,{from:lakeside,toNode:target.stop.node});
    if(target.id==='lakeside') continue;
    assert.ok(plan,target.id);
    assert.equal(plan.steps.at(-1)[0],target.stop.node);
  }
  assert.match(rideTarget('talBarahi').stop.name,/ghat/);
  assert.equal(rideTarget({id:'pagoda'}).stop.name,'Peace Pagoda Road');
  assert.equal(rideTarget('nowhere'),null);
});

test('the bus path follows graph edges and becomes a lane-keeping route',()=>{
  const target=rideTarget('pagoda');
  const plan=busPath(graph,tags,{from:[lakeside[0]+20,lakeside[1]+10],toNode:target.stop.node});
  for(let i=1;i<plan.steps.length;i++){
    const [a]=plan.steps[i-1],[b,,,way]=plan.steps[i];
    assert.ok(graph.nodes.get(a).edges.some(e=>e.target.id===b && e.way===way));
    assert.ok(plan.ways[way].highway);
  }
  const route=drivenRoute(plan,{id:'pagoda'});
  assert.ok(Math.abs(route.end-plan.distance)<2);
  for(let i=1;i<route.path.length;i++){
    assert.ok(Math.abs(route.path[i].start-route.path[i-1].end)<1e-9);
    assert.equal(route.path[i].road.a,route.path[i-1].road.b);
  }
  assert.ok(route.path.every(e=>e.lane>=.6 && e.lane<=2.2));
  // Bus poses stay continuous along the whole trip.
  let previous=busPoint(route,0);
  for(let d=1;d<route.end;d+=1){
    const p=busPoint(route,d);
    assert.ok(Math.hypot(p.x-previous.x,p.z-previous.z)<3.2,String(d));
    previous=p;
  }
  // Starting from a node keeps the junction the bus is heading for.
  const fromNode=busPath(graph,tags,{fromNode:plan.steps[5][0],toNode:target.stop.node});
  assert.equal(fromNode.steps[0][0],plan.steps[5][0]);
});

test('a trip to the Barahi ghat picks up and drops off at clear kerbs',()=>{
  const target=rideTarget('talBarahi');
  const plan=busPath(graph,tags,{from:lakeside,toNode:target.stop.node});
  const route=drivenRoute(plan,{id:'talBarahi'});
  const chunks=chunksAround(plan.steps.map(([,x,z])=>[x,z]));
  const spatial=createSpatialIndex(chunks);
  const d=pickupDistance(route,terrain,spatial);
  assert.ok(d>=12);
  route.length=route.end-2;
  const bus=createShuttle(route,terrain,spatial,d);
  const walker={...landing(bus,terrain,spatial,[])};
  interact(bus,walker,terrain,spatial,[]);
  assert.equal(bus.state,'boarding');
  for(let i=0;i<30000 && bus.state!=='stopped';i++){
    if(!route.settled && route.end-bus.distance<170){
      const stop=dropDistance(route,terrain,spatial,bus.distance+25);
      if(stop){ route.length=stop; route.settled=true; }
    }
    const pose=advanceShuttle(bus,1/30,terrain,spatial,[]);
    if(pose) Object.assign(walker,pose);
    if(bus.state==='riding'){
      assert.ok(!spatial.blocksBuilding(bus.x,bus.z,.9,2.45),'building at '+bus.distance);
      assert.ok(spatial.nearestRoad(bus.x,bus.z,4),'off road at '+bus.distance);
    }
  }
  assert.equal(bus.state,'stopped');
  assert.ok(route.settled);
  assert.ok(route.end-bus.distance<160);
  interact(bus,walker,terrain,spatial,[]);
  assert.equal(bus.state,'exiting');
  for(let i=0;i<600 && bus.state!=='arrived';i++){
    const pose=advanceShuttle(bus,1/60,terrain,spatial,[]);
    if(pose) Object.assign(walker,pose);
  }
  assert.equal(bus.state,'arrived');
  assert.ok(!spatial.blocksBuilding(walker.x,walker.z,.4,1.8) && !spatial.waterAt(walker.x,walker.z));
  // Left-hand traffic: the kerb and door are on the bus's left (+x in its frame).
  assert.ok(relative(bus,walker).x>1.5);
});

test('fast-forward covers ground faster but never runs into the car ahead',()=>{
  const plan=busPath(graph,tags,{from:lakeside,toNode:rideTarget('damside').stop.node});
  const route=drivenRoute(plan,{id:'damside'});
  route.length=route.end-2;
  const spatial=createSpatialIndex(chunksAround(plan.steps.map(([,x,z])=>[x,z])));
  const normal=createShuttle(route,terrain,spatial,30),warped=createShuttle(route,terrain,spatial,30);
  normal.state=warped.state='riding';
  for(let i=0;i<300;i++){
    advanceShuttle(normal,1/30,terrain,spatial,[]);
    advanceShuttle(warped,1/30,terrain,spatial,[],null,5);
  }
  assert.ok(warped.distance-30>3*(normal.distance-30));
  const bus=createShuttle(route,terrain,spatial,30);
  bus.state='riding';
  const car={kind:'Car',...busPoint(route,75)};
  for(let i=0;i<300;i++){
    advanceShuttle(bus,1/15,terrain,spatial,[car],null,5);
    assert.ok(Math.hypot(bus.x-car.x,bus.z-car.z)>5);
  }
  assert.ok(bus.speed<.01 && relative(bus,car).z>5.5,JSON.stringify([bus.speed,relative(bus,car),bus.distance]));
});

test('changing destination mid-ride keeps the bus where it is',()=>{
  const chunks=activeTiles(openingFocus).slice(0,4).map(tile=>chunksAround([project(tileCenter(tile))])[0]);
  const line=shuttleRoute(chunks);
  for(const distance of [20,60,150]){
    const join=line.path.find(e=>e.end>=distance+25);
    const plan=busPath(graph,tags,{fromNode:join.road.b,toNode:rideTarget('hallan').stop.node});
    const next=continueRoute(line,distance,join,plan,{id:'hallan'});
    const before=busPoint(line,distance),after=busPoint(next.route,distance-next.shift);
    assert.ok(Math.hypot(before.x-after.x,before.z-after.z)<.01,String(distance));
    assert.equal(next.route.path.at(-1).road.b,rideTarget('hallan').stop.node);
  }
});

test('on a chosen trip the bus waits for traffic on its road, not beside a bend',()=>{
  const plan=busPath(graph,tags,{from:lakeside,toNode:rideTarget('talBarahi').stop.node});
  const route=drivenRoute(plan,{id:'talBarahi'});
  route.length=route.end-2;
  const spatial=createSpatialIndex(chunksAround(plan.steps.map(([,x,z])=>[x,z])));
  const bend=route.path.find(e=>e.road.tags.highway==='unclassified').start;
  const run=car=>{
    const bus=createShuttle(route,terrain,spatial,bend-25);
    bus.state='riding';
    for(let i=0;i<240;i++) advanceShuttle(bus,1/30,terrain,spatial,[car]);
    return bus;
  };
  const straight=createShuttle(route,terrain,spatial,bend-25);
  const offRoute={kind:'Car',...local(straight,0,45)};
  assert.ok(Math.hypot(offRoute.x-busPoint(route,bend+20).x,offRoute.z-busPoint(route,bend+20).z)>4);
  assert.ok(run(offRoute).distance>bend+15);
  const onRoute={kind:'Car',...busPoint(route,bend+15)};
  const held=run(onRoute);
  assert.ok(held.distance<bend+15-6 && held.speed<.01);
});
