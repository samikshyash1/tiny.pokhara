import sites from './sites.json' with {type:'json'};
import { containsPoint } from './spatial.js';
import { roadWidth } from './features.js';

export const park=[sites[503311491]];
export const campus=[sites[204127848]];
export const hospital=[sites[591829986]];
export const gates=[
  {point:[-1980.537,659.886],road:'way/1430034980',label:'बसुन्धरा पार्क • Basundhara Park',span:4},
  {point:[1049.192,-2878.494],road:'way/120511078',label:'Manipal Teaching Hospital',span:10},
];

export function garden(spatial){
  const plants=[],benches=[];
  for(let i=0;i<460;i++){
    const x=-2200+(i*.618034%1)*345,z=645+(i*.414214%1)*265;
    if(!containsPoint(park,x,z) || spatial.waterAt(x,z) || spatial.blocksBuilding(x,z,3,5)) continue;
    const path=spatial.nearestRoad(x,z,20,true);
    const gap=path?path.distance-roadWidth(path.road)/2:20;
    if(gap<1.6) continue;
    if(gap<3.7 && path.road.kind==='path' && benches.every(b=>Math.hypot(b.x-x,b.z-z)>18))
      benches.push({x,z,heading:Math.atan2(path.x-x,path.z-z)});
    else if(gap>3.8) plants.push({x,z,tree:i%3!==0});
  }
  return {plants,benches};
}
