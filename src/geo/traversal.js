import { openingFocus } from './config.js';
import { project } from './projection.js';

const lakeside = project(openingFocus);

// Where the walker appears: the preferred point if it is open ground, else the nearest
// sidewalk, else Lakeside. Near a road she faces along it.
export function walkStart(spatial, preferred) {
  if (preferred && spatial.covered(...preferred) && spatial.blocksBuilding(...preferred,.45,1.85)){
    const nearby=spatial.nearestRoad(...preferred,65,true);
    if(nearby && !spatial.blocksBuilding(nearby.x,nearby.z,.45,1.85) && !spatial.waterAt(nearby.x,nearby.z)) {
      return {x:nearby.x,z:nearby.z,heading:Math.PI};
    }
  }
  const position = preferred && !spatial.waterAt(...preferred)
    && spatial.covered(...preferred) && !spatial.blocksBuilding(...preferred, .45, 1.85) ? preferred : lakeside;
  if (spatial.waterAt(...position) || spatial.blocksBuilding(...position, .45, 1.85)) {
    const road = spatial.nearestRoad(...position, 55, true);
    if (road) {
      const [[x,z],[u,v]]=road.road.points;
      return {x:road.x,z:road.z,heading:Math.atan2(u-x,v-z)};
    }
  }
  const near=spatial.nearestRoad(...position,8,true);
  if(near){
    const [[x,z],[u,v]]=near.road.points;
    return {x:position[0],z:position[1],heading:Math.atan2(u-x,v-z)};
  }
  return { x: position[0], z: position[1], heading: Math.PI };
}
