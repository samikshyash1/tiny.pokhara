// CPU simulation only. Flat ground isolates traffic and pedestrian costs from DEM sampling.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { population,stepActor } from '../src/simulation/mobility.js';
import { openingFocus } from '../src/geo/config.js';
import { project } from '../src/geo/projection.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { activeTiles,decodeChunk } from '../src/geo/dataset.js';
import { intersections } from '../src/simulation/signals.js';

const {version}=JSON.parse(readFileSync('public/city/manifest.json'));
const terrain={heightAt:()=>0};
const districts={
  Lakeside:openingFocus,
  Basundhara:[83.9649544,28.2030436],
  Manipal:[83.9973859,28.2359914],
  Junction:[83.9751011,28.2129285],
};
for(const [name,center] of Object.entries(districts)){
  const chunks=activeTiles(center).slice(0,4).map(tile=>{
    const file='public/city/'+version+'/'+tile.id.replaceAll('/','-')+'.gz';
    return decodeChunk(JSON.parse(gunzipSync(readFileSync(file))),tile);
  });
  const spatial=createSpatialIndex(chunks),focus=project(center);
  const scene=population(chunks,focus,terrain,spatial);
  scene.signals=intersections(chunks,focus);
  const times=[],kinds=new Set(),roles=new Set();
  for(let i=0;i<1800;i++){
    const start=performance.now();
    for(const actor of scene.actors){
      stepActor(actor,1/30,scene,terrain,spatial,null);
      if(actor.hidden) continue;
      kinds.add(actor.kind);
      if(actor.role) roles.add(actor.role);
      if(![actor.x,actor.y,actor.z,actor.heading].every(Number.isFinite)) throw Error('Invalid position');
    }
    times.push(performance.now()-start);
  }
  times.sort((a,b)=>a-b);
  console.log(name,scene.actors.length,'slots',scene.signals.size,'signals',
    [...kinds].join(','),[...roles].join(','),'p95',times[1710].toFixed(3),'ms');
}
