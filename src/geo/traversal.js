import { direction } from './roadGraph.js';
import { openingFocus } from './config.js';
import { project } from './projection.js';

const lakeside = project(openingFocus);
const phewa = project([83.9502, 28.2096]);

export function traversalStart(mode, spatial, preferred) {
  if (mode === 'Sail') {
    return spatial.waterAt(...phewa) ? { x: phewa[0], z: phewa[1], heading: Math.PI } : null;
  }
  if (mode === 'Drive') {
    const road = [
      preferred && spatial.nearestRoad(...preferred, 35),
      spatial.nearestRoad(...lakeside),
    ].find(candidate => candidate && (candidate.road.bridge || !spatial.waterAt(candidate.x, candidate.z))
      && !spatial.blocksBuilding(candidate.x, candidate.z, .95, 1.7));
    if (!road) return null;
    const [[ax, az], [bx, bz]] = road.road.points;
    return { x: road.x, z: road.z, heading: Math.atan2(bx - ax, bz - az) + (direction(road.road.tags??{},'Car')<0 ? Math.PI : 0) };
  }
  if (mode==='Walk' && preferred && spatial.covered(...preferred) && spatial.blocksBuilding(...preferred,.45,1.85)){
    const nearby=spatial.nearestRoad(...preferred,65,true);
    if(nearby && !spatial.blocksBuilding(nearby.x,nearby.z,.45,1.85) && !spatial.waterAt(nearby.x,nearby.z)) {
      return {x:nearby.x,z:nearby.z,heading:Math.PI};
    }
  }
  const position = preferred && (mode === 'Fly' || (!spatial.waterAt(...preferred)
    && spatial.covered(...preferred) && !spatial.blocksBuilding(...preferred, .45, 1.85))) ? preferred : lakeside;
  if (mode === 'Walk' && (spatial.waterAt(...position) || spatial.blocksBuilding(...position, .45, 1.85))) {
    const road = spatial.nearestRoad(...position, 55, true);
    if (road) {
      const [[x,z],[u,v]]=road.road.points;
      return {x:road.x,z:road.z,heading:Math.atan2(u-x,v-z)};
    }
  }
  if(mode==='Walk'){
    const near=spatial.nearestRoad(...position,8,true);
    if(near){
      const [[x,z],[u,v]]=near.road.points;
      return {x:position[0],z:position[1],heading:Math.atan2(u-x,v-z)};
    }
  }
  return { x: position[0], z: position[1], heading: Math.PI };
}
