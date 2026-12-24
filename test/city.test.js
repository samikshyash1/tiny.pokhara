import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {bounds,openingFocus,vectorZoom} from '../src/geo/config.js';
import {tilesInBounds} from '../src/geo/tiles.js';
import {project} from '../src/geo/projection.js';
import {buildGraph} from '../src/geo/roadGraph.js';
import {route} from '../src/geo/route.js';
import {searchPlaces} from '../src/geo/search.js';

const manifest=JSON.parse(readFileSync(new URL('../public/city/manifest.json',import.meta.url)));
const load=name=>JSON.parse(gunzipSync(readFileSync(new URL('../public/city/'+manifest.version+'/'+name+'.gz',import.meta.url))));
const places=load('places');

test('deployed snapshot has complete tile coverage, distinct identities and traceable POIs',()=>{
  assert.deepEqual(manifest.bounds,bounds);
  const ids=new Set(),footprints=new Set();
  for(const tile of tilesInBounds(bounds,vectorZoom)){
    const chunk=load(tile.id.replaceAll('/','-'));
    for(const b of chunk.buildings){
      // Fine architectural parts may round to 0.00 m² in the area summary.
      const ring=b.rings[0];
      const twiceArea=ring.reduce((sum,[x,z],i)=>{
        const [u,v]=ring[(i+1)%ring.length];
        return sum+x*v-u*z;
      },0);
      assert.ok(Math.abs(twiceArea)>1e-7 && ring.length>=3,b.id);
      footprints.add(b.id);
      ids.add(b.id+'/'+b.part);
    }
  }
  assert.equal(ids.size,manifest.stats.buildingPolygons);
  assert.equal(places.length,manifest.stats.places);
  assert.equal(new Set(places.map(p=>p.id)).size,places.length);
  for(const place of places){
    assert.match(place.id,/^(node|way|relation)\/\d+$/);
    if(place.buildingId) assert.ok(footprints.has(place.buildingId));
  }
});

test('eight study areas resolve to sourced records with reachable walking and driving networks',()=>{
  const data=load('graph');
  const targets=['Hallan Chowk','Damside','Mahendra Pul','New Road','Chipledhunga','Prithvi Chowk','Barahi Path × Lakeside Marg'];
  const destinations=targets.map(name=>searchPlaces(places,name).find(p=>p.name===name));
  for(const mode of ['Walk','Car']){
    const graph=buildGraph(data,mode);
    for(const [i,place] of destinations.entries()){
      assert.ok(place,targets[i]);
      const path=route(graph,project(openingFocus),project(place.coordinates),mode);
      assert.ok(path?.distance>0,mode+' '+place.name);
    }
  }
});

import { park,campus,hospital,gates } from '../src/geo/grounds.js';
import { containsPoint } from '../src/geo/spatial.js';
test('site pins are inside source polygons and gate locations use mapped paths',()=>{
  const [x,z]=project(searchPlaces(places,'Manipal Teaching Hospital')[0].coordinates);
  assert.ok(containsPoint(hospital,x,z) && containsPoint(campus,x,z));
  assert.ok(containsPoint(park,...project(searchPlaces(places,'Basundhara Park')[0].coordinates)));
  const ways=load('graph').ways;
  for(const {point,road} of gates) assert.ok(ways.some(([tags,nodes])=>'way/'+tags.id===road &&
    nodes.some(([,a,b])=>Math.hypot(a-point[0],b-point[1])<.01)));
});

import { activeTiles,decodeChunk } from '../src/geo/dataset.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { roadWidth } from '../src/geo/features.js';
import { dressing,bunting,lungta } from '../src/world/dressing.js';
import { Color,SRGBColorSpace } from 'three';
test('Lakeside poles, prayer flags and verges sit on open ground in mapped streets',()=>{
  const chunks=activeTiles(openingFocus).slice(0,4).map(tile=>decodeChunk(load(tile.id.replaceAll('/','-')),tile));
  const spatial=createSpatialIndex(chunks),focus=project(openingFocus),terrain={heightAt:()=>0};
  const {solid,cables,flags,verge}=dressing(chunks,focus,terrain,spatial);
  const poles=solid.filter(r=>r[4]===9.2);
  assert.ok(poles.length>=6 && cables.length>poles.length*20 && flags.length>100);
  for(const [x,,z] of poles){
    const road=spatial.nearestRoad(x,z,20,true);
    assert.ok(!spatial.waterAt(x,z) && !spatial.buildingAt(x,z) && road.distance>roadWidth(road.road)/2);
  }
  // Dusty verges replace the flat valley green beside the carriageway.
  const {colors}=verge,tint=new Color();
  assert.ok(colors.length>3000);
  for(let i=0;i<colors.length;i+=3){
    const hsl=tint.setRGB(colors[i],colors[i+1],colors[i+2]).getHSL({},SRGBColorSpace);
    assert.ok(hsl.s<.3 && colors[i+1]<colors[i]*1.2,'verge too saturated');
  }
});

test('prayer flags repeat blue, white, red, green and yellow below a sagging cord',()=>{
  const rows=[];
  const count=bunting(rows,[0,6,0],[10,6,0],.5);
  const hanging=rows.filter(r=>r[4]===.3);
  assert.equal(hanging.length,count-1);
  hanging.forEach((r,i)=>assert.equal(r[7],lungta[(i+1)%5]));
  assert.deepEqual(lungta.slice(0,5),['#2456b8','#f3f0e6','#c92b2b','#2b8a4c','#f2c230']);
  const middle=hanging[Math.floor(hanging.length/2)][1];
  assert.ok(middle<hanging[0][1] && middle>5);
});

import { streetLife } from '../src/simulation/streetLife.js';
test('Lakeside shopfronts show crafts, plastic chairs and marigolds',()=>{
  const chunks=activeTiles(openingFocus).slice(0,4).map(tile=>decodeChunk(load(tile.id.replaceAll('/','-')),tile));
  const {boxes,plants}=streetLife(chunks,project(openingFocus),{heightAt:()=>0},createSpatialIndex(chunks));
  const tints=new Set([...boxes,...plants].map(r=>r[7]));
  for(const tint of ['#c2266b','#b8913f','#c8352e','#f28c1c']) assert.ok(tints.has(tint),tint);
});
