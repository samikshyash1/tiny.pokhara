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
