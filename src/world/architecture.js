import { containsPoint } from '../geo/spatial.js';

const styles = [
  [/hospital|clinic|pharmacy|health/, 'Medical', '#eeeae2', '#21786c'],
  [/school|college|university|kindergarten/, 'Education', '#f6ce8e', '#a13f32'],
  [/hotel|hostel|guest_house|resort/, 'Lodging', '#f3e9d6', '#84502c'],
  [/shop|restaurant|cafe|retail|fast_food|bakery|market|grocery|convenience|greengrocer|tea_shop/, 'Retail', '#e6c2a1', '#ac4533'],
  [/office|commercial|bank/, 'Office', '#c0cfd4', '#275375'],
  [/temple|religious|shrine|worship|monastery/, 'Religious', '#d58d62', '#923d27'],
  [/industrial|warehouse|shed|garage|hut|roof|barn|toilets/, 'Utility', '#b4afa6', '#64686b'],
  [/house|residential|apartment|detached/, 'Residential', null, '#684e42'],
];

export function styleFor({id,tags={}, tenants=[]}) {
  if(id==='way/591829986') return {family:'Medical',wall:'#f1e7cb',trim:'#246669',basis:'mapped hospital building'};
  const mapped = [tags.building,tags.tourism,tags.amenity,tags.office,tags.shop && 'shop'].join(' ');
  const direct = styles.find(([test]) => test.test(mapped));
  const hinted = tenants.length === 1 && styles.find(([test]) => test.test(tenants[0][1]));
  const [,family,wall,trim] = direct || hinted || [null,'Unclassified',null,'#665143'];
  const shop = tenants.find(([,category])=>styles[3][0].test(category));
  return {family,wall,trim,shop,basis:direct?'mapped tags':hinted?'inferred from contained place':'estimated'};
}

// Score intact exterior walls by distance and outward orientation to the street.
export function frontage(building,spatial) {
  const ring=building.rings[0];
  let best;
  for (let i=0;i<ring.length;i++) {
    const [x,z]=ring[i], [u,v]=ring[(i+1)%ring.length];
    const length=Math.hypot(u-x,v-z);
    if (length<2.6) continue;
    const mx=(x+u)/2, mz=(z+v)/2;
    let nx=(z-v)/length, nz=(u-x)/length;
    if (containsPoint(building.rings,mx+nx*.1,mz+nz*.1)) { nx=-nx; nz=-nz; }
    const road=spatial.nearestRoad(mx,mz,60,true);
    if (!road || (road.x-mx)*nx+(road.z-mz)*nz <= 0) continue;
    const score=road.distance-Math.min(length,12)*.23;
    if (!best || score<best.score) best={x:mx,z:mz,angle:Math.atan2(nx,nz),length,score};
  }
  return best;
}

export function roofType(building, hash) {
  const shape=building.tags?.['roof:shape'];
  if (shape) return shape;
  const family=styleFor(building).family;
  return ['Unclassified','Residential','Utility'].includes(family) && hash%4===0 ? 'gabled' : 'flat';
}
