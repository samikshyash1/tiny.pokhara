import { elevationDatum } from './config.js';

// Lake surfaces in the elevation model's own heights, so the water meets its shore. Phewa is
// published at about 742 m, but the terrain tiles read about 794.5 m across the lake; using the
// published figure buried the lake under the ground. The IDs refer to OSM relation 8202581
// (Phewa) and way 102128260 (Begnas).
export function lakeName({ id, class: kind }) {
  if (kind !== 'lake') return undefined;
  if (Math.abs(Number(id)) === 8202581) return 'Phewa Lake';
  if (Number(id) === 102128260) return 'Begnas Lake';
  return undefined;
}

export function lakeSurface(properties) {
  const name = lakeName(properties);
  if (name === 'Phewa Lake') return 794.7 - elevationDatum;
  if (name === 'Begnas Lake') return 650 - elevationDatum;
  return undefined;
}

// The elevation model's shoreline height: the lower fifth of the outline's ground heights.
function shoreline(water, terrain) {
  const heights = water.rings.flat().map(([x, z]) => terrain.heightAt(x, z)).sort((a, b) => a - b);
  return heights[Math.floor(heights.length * .2)];
}

// Lakes are flat. A published level far below the model's shore would bury the water, so such a
// lake sits just above its shoreline instead (computed once per outline).
export function waterSurfaceAt(water, terrain, x, z) {
  if (water.level === undefined) return terrain.heightAt(x, z) + 2.1;
  if (water.surface === undefined) {
    const shore = water.rings?.length ? shoreline(water, terrain) : undefined;
    water.surface = shore !== undefined && shore - water.level > 5 ? shore + .3 : water.level;
  }
  return water.surface;
}
