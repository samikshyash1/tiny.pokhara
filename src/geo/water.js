import { elevationDatum } from './config.js';

// Published approximate elevations, in metres above sea level. The IDs refer
// to OSM relation 8202581 (Phewa) and way 102128260 (Begnas).
export function lakeName({ id, class: kind }) {
  if (kind !== 'lake') return undefined;
  if (Math.abs(Number(id)) === 8202581) return 'Phewa Lake';
  if (Number(id) === 102128260) return 'Begnas Lake';
  return undefined;
}

export function lakeSurface(properties) {
  const name = lakeName(properties);
  if (name === 'Phewa Lake') return 742 - elevationDatum;
  if (name === 'Begnas Lake') return 650 - elevationDatum;
  return undefined;
}

export function waterSurfaceAt(water, terrain, x, z) {
  return water.level ?? terrain.heightAt(x, z) + 2.1;
}
