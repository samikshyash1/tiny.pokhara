import { route } from '../src/geo/route.js';
import { searchPlaces } from '../src/geo/search.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { activeTiles,decodeChunk } from '../src/geo/dataset.js';
import { openingFocus,bounds } from '../src/geo/config.js';
import { project,unproject } from '../src/geo/projection.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { buildGraph } from '../src/geo/roadGraph.js';
import { roadWidth,roadSurface } from '../src/geo/features.js';
import { movementHeight } from '../src/geo/movement.js';

test('bounded chunks evict all references and restore the same identities', () => {
  const tiles = activeTiles(openingFocus);
  assert.ok(tiles.length < 20);
  const [x,z] = project(openingFocus);
  const chunk = decodeChunk({buildings:[],roads:[[{id:5,highway:'primary',width:'9 m'},[[[1,x,z],[2,x+10,z]]]]],
    water:[],woods:[],airfield:[],airfieldLines:[]},tiles[0]);
  const index=createSpatialIndex([chunk]);
  const road=index.nearestRoad(x,z).road;
  assert.equal(road.id,'way/5');
  assert.equal(roadWidth(road),9);
  const terrain={heightAt:()=>7};
  assert.equal(movementHeight('Walk',{x,z},terrain,index),roadSurface(terrain,road,0,x,z));
  index.removeChunk(chunk);
  assert.equal(index.nearestRoad(x,z),undefined);
  index.addChunk(chunk);
  assert.equal(index.nearestRoad(x,z).road,road);
});

test('road directions and node identity distinguish bridges from junctions', () => {
  const ways=[[{id:1,highway:'primary',oneway:'yes'},[[1,0,0],[2,10,0]]],
    [{id:2,highway:'footway'},[[3,10,0],[4,10,-10]]]];
  const car=buildGraph({ways},'Car');
  assert.equal(car.nodes.get(2).edges.length,0);
  assert.ok(!car.nodes.has(3));
  const walk=buildGraph({ways},'Walk');
  assert.deepEqual(walk.nodes.get(2).edges.map(e=>e.target.id),[1]);
});

test('projection round trips within 10 cm across both sides of longitude 84',()=>{
  for(let x=bounds[0];x<bounds[2];x+=.01) for(let y=bounds[1];y<bounds[3];y+=.01) {
    const [u,v]=unproject(...project([x,y]));
    assert.ok(Math.hypot(u-x,v-y)*112000<.1);
  }
});
test('a forbidden turn affects car routes only and disconnected destinations fail',()=>{
  const ways=[[{id:1,highway:'primary'},[[1,0,0],[2,10,0]]],[{id:2,highway:'primary'},[[2,10,0],[3,10,20]]]];
  const restrictions=[[4,{restriction:'no_right_turn'},[['via','n',2],['from','w',1],['to','w',2]]]];
  const graph=buildGraph({ways,restrictions},'Car');
  assert.equal(route(graph,[0,0],[10,20],'Car'),null);
  assert.equal(route(buildGraph({ways,restrictions},'Walk'),[0,0],[10,20],'Walk').distance,30);
  assert.equal(route(graph,[0,0],[500,500],'Car'),null);
});
test('search handles typos without merging separately mapped branches',()=>{
  const records=[1,2].map(id=>({id,name:'Test Fixture',category:'bank',coordinates:[83.9+id/100000,28.2]}));
  assert.equal(searchPlaces(records,'test fixtuer').length,2);
});

test('suspicious raw widths do not create kilometre-wide roads',()=>{
  assert.equal(roadWidth({kind:'minor',tags:{width:'3500'}}),5);
});
