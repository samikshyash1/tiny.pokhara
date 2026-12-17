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
