import { openingFocus } from './config.js';
import { project } from './projection.js';

const lakeside = project(openingFocus);
const phewa = project([83.9502, 28.2096]);

export function traversalStart(mode, spatial) {
  if (mode === 'Sail') {
    return spatial.waterAt(...phewa) ? { x: phewa[0], z: phewa[1], heading: Math.PI } : null;
  }
  if (mode === 'Drive') {
    const road = spatial.nearestRoad(...lakeside);
    if (!road || (!road.road.bridge && spatial.waterAt(road.x, road.z))) return null;
    const [[ax, az], [bx, bz]] = road.road.points;
    return { x: road.x, z: road.z, heading: Math.atan2(bx - ax, bz - az) };
  }
  return { x: lakeside[0], z: lakeside[1], heading: Math.PI };
}
