import { unproject } from './projection.js';
import { containsPoint } from './spatial.js';

const spacing = 54;
const margin = 0.00017;

export function treePositions(woods, spatial, [west, south, east, north], airfield = [], airfieldLines = []) {
  const trees = [];
  const tested = new Set();
  for (const rings of woods) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [x, z] of rings[0]) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    for (let i = Math.floor(minX / spacing); i <= Math.floor(maxX / spacing); i++) {
      for (let j = Math.floor(minZ / spacing); j <= Math.floor(maxZ / spacing); j++) {
        const hash = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0;
        const x = (i + 0.15 + (hash % 64) / 96) * spacing;
        const z = (j + 0.15 + ((hash >>> 6) % 64) / 96) * spacing;
        const key = `${i}:${j}`;
        if (tested.has(key) || !containsPoint(rings, x, z)) continue;
        tested.add(key);
        if (spatial.buildingAt(x, z) || spatial.waterAt(x, z) || spatial.nearestRoad(x, z, 14, true)
          || airfield.some(area => containsPoint(area.rings, x, z))
          || airfieldLines.some(({ points: [[ax, az], [bx, bz]] }) => {
            const dx = bx - ax, dz = bz - az;
            const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
            return Math.hypot(x - ax - dx * t, z - az - dz * t) < 40;
          })) continue;
        const [lng, lat] = unproject(x, z);
        if (lng < west + margin || lng > east - margin || lat < south + margin || lat > north - margin) continue;
        trees.push([x, z, 5 + ((hash >>> 12) % 64) / 10]);
        if (trees.length === 550) return trees;
      }
    }
  }
  return trees;
}
