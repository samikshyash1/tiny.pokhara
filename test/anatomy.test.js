import test from 'node:test';
import assert from 'node:assert/strict';
import { anatomy,limits } from '../src/world/anatomy.js';
import { person,outfits } from '../src/simulation/people.js';
import { vehicle } from '../src/simulation/vehicles.js';
import { initial } from '../src/simulation/wardrobe.js';

function inspect(render){
  const result={};
  render((shape,...args)=>{
    assert.ok(args.every(v=>typeof v==='string'||Number.isFinite(v)),shape);
    (result[shape]??=[]).push(args);
  });
  for(const [name,parts] of Object.entries(result)){
    const capacity=limits[name]??{round:51,box:114,lit:8,wheel:8}[name];
    assert.ok(parts.length<=capacity,name+' '+parts.length+' / '+capacity);
  }
  return result;
}

test('shared human meshes have valid triangles and normals',()=>{
  assert.deepEqual(Object.keys(anatomy).sort(),Object.keys(limits).sort());
  for(const mesh of Object.values(anatomy)){
    assert.ok(mesh.attributes.normal.array.every(Number.isFinite));
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count));
    assert.equal(mesh.index.count%3,0);
  }
});

test('nearby pedestrians and player outfits fit the instanced meshes',()=>{
  for(const role of ['player','walker','vendor','seated','photo','shopping','talking','tea']){
    for(const [i,outfit] of outfits.entries()){
      const profile=role==='player'?{...initial,outfit}:undefined;
      const pose=inspect(draw=>person(draw,i,i*.67,0,role,{profile,outfit},true));
      assert.equal(pose.face.length,1);
      assert.equal(pose.torso.length,1);
      assert.equal(pose.shoe.length,2);
      for(const shoe of pose.shoe) assert.ok(Math.abs(shoe[1]-shoe[4]/2)<1e-6);
    }
  }
});

test('walking and running keep feet above ground and rotate shoulders against hips',()=>{
  for(const run of [0,1]) for(let frame=0;frame<48;frame++){
    const phase=frame*Math.PI/24;
    const pose=inspect(draw=>person(draw,42,phase,1,'player',{profile:initial,run}));
    const feet=pose.shoe.map(([,y,, ,h,d,,pitch])=>y-.5*(h*Math.cos(pitch)+d*Math.abs(Math.sin(pitch))));
    assert.ok(Math.min(...feet)>-1e-6);
    if(!run) assert.ok(Math.min(...feet)<1e-6);
    if(!frame) assert.ok(pose.palm[1][2]<pose.palm[0][2] && pose.shoe[1][2]>pose.shoe[0][2]);
  }
});

test('scooter and motorcycle riders articulate at knees and elbows',()=>{
  for(const kind of ['Motorcycle','Scooter']) for(const speed of [0,15]){
    const pose=inspect(draw=>vehicle(draw,{kind,seed:77,speed,phase:.2},true));
    assert.equal(pose.arm.length,4);
    assert.equal(pose.thigh.length,2);
    assert.equal(pose.calf.length,2);
    assert.equal(pose.shoe.length,2);
  }
});
