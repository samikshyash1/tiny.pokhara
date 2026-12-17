import { roadWidth,roadSurface } from '../geo/features.js';

export function lanePosition(road,t,sign,walk,terrain) {
  const [[ax,az],[bx,bz]]=road.points;
  const dx=bx-ax,dz=bz-az;
  const length=Math.hypot(dx,dz)||1;
  const width=roadWidth(road);
  const offset=walk ? road.kind==='path' ? .22 : width/2 + (road.tags?.sidewalk?.match(/both|yes/)? .65:.32)
    : width>=5 ? width*.235 : 0;
  const x=ax+dx*t+sign*offset*dz/length, z=az+dz*t-sign*offset*dx/length;
  return {x,z,heading:Math.atan2(sign*dx,sign*dz),length,
    y:roadSurface(terrain,road,t,x,z)+(walk && road.tags?.sidewalk?.match(/both|yes/)? .15:0)};
}
