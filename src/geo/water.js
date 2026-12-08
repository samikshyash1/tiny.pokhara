import { elevationDatum } from './config.js';

// Published approximate elevations, in metres above sea level. The IDs refer
// to OSM relation 8202581 (Phewa) and way 102128260 (Begnas).
export function lakeSurface({ id, class: kind }) {
  if (kind !== 'lake') return undefined;
  const osmId = Number(id);
  if (Math.abs(osmId) === 8202581) return 742 - elevationDatum;
  if (osmId === 102128260) return 650 - elevationDatum;
  return undefined;
}

export function waterSurfaceAt(water, terrain, x, z) {
  return water.level ?? terrain.heightAt(x, z) + 2.1;
}
