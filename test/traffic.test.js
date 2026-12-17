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
