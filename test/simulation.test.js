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
  for(const kind of ['Motorcycle','Scooter','Car']) vehicle(draw,{kind,seed:88,phase:2},true);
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
