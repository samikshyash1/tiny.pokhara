import { accessible } from './roadGraph.js';
import { vectorZoom } from './config.js';
import { unproject } from './projection.js';
import { tilePoint } from './tiles.js';

const cellSize = 90;
const cell = value => Math.floor(value / cellSize);

export function containsPoint(rings, x, z) {
  const inside = ring => {
    let hit = false;
    for (let i = 0, previous = ring.length - 1; i < ring.length; previous = i++) {
      const [ax, az] = ring[i];
      const [bx, bz] = ring[previous];
      if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) hit = !hit;
    }
    return hit;
  };
  return inside(rings[0]) && !rings.slice(1).some(inside);
}

export function createSpatialIndex(chunks = []) {
  const indexed = new Set();
  const owners = new Map();
  const cells = new Map();
  const loadedTiles = new Set();
  function insert(chunk, type, feature, points, padding = 0) {
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (const [x, z] of points) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    for (let i = cell(minX - padding); i <= cell(maxX + padding); i++) {
      for (let j = cell(minZ - padding); j <= cell(maxZ + padding); j++) {
        const key = `${i}:${j}`;
        if (!cells.has(key)) cells.set(key, { roads: [], buildings: [], water: [] });
        cells.get(key)[type].push(feature);
        owners.get(chunk).add(key);
      }
    }
  }
  function addChunk(chunk) {
    if (indexed.has(chunk)) return;
    indexed.add(chunk);
    owners.set(chunk, new Set());
    if (chunk.id) loadedTiles.add(chunk.id);
    for (const road of chunk.roads) {
      insert(chunk, 'roads', road, road.points, 70);
    }
    for (const building of chunk.buildings) insert(chunk, 'buildings', building, building.rings[0], 3);
    for (const water of chunk.water) insert(chunk, 'water', water, water.rings[0]);
  }
  for (const chunk of chunks) addChunk(chunk);
  const at = (x, z) => cells.get(`${cell(x)}:${cell(z)}`);
  return {
    addChunk,
    removeChunk(chunk) {
      if (!indexed.delete(chunk)) return;
      loadedTiles.delete(chunk.id);
      const records = new Set([...chunk.buildings,...chunk.roads,...chunk.water]);
      for (const key of owners.get(chunk)) {
        const bucket = cells.get(key);
        for (const kind of Object.keys(bucket)) bucket[kind] = bucket[kind].filter(f => !records.has(f));
        if (!bucket.roads.length && !bucket.buildings.length && !bucket.water.length) cells.delete(key);
      }
      owners.delete(chunk);
    },
    covered(x, z) {
      const [column, row] = tilePoint(unproject(x, z), vectorZoom);
      return loadedTiles.has(`${vectorZoom}/${Math.floor(column)}/${Math.floor(row)}`);
    },
    buildingAt: (x, z) => at(x, z)?.buildings.find(({ rings }) => containsPoint(rings, x, z)),
    blocksBuilding(x, z, radius, clearance) {
      const squared = radius * radius;
      return (at(x, z)?.buildings ?? []).some(({ rings, minHeight }) => {
        if (minHeight >= clearance) return false;
        if (containsPoint(rings, x, z)) return true;
        return rings.some(ring => ring.some(([ax, az], i) => {
          const [bx, bz] = ring[(i + 1) % ring.length];
          const dx = bx - ax, dz = bz - az;
          const length = dx * dx + dz * dz;
          const t = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0;
          return (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < squared;
        }));
      });
    },
    waterAt: (x, z) => at(x, z)?.water.find(({ rings }) => containsPoint(rings, x, z)),
    nearestRoad(x, z, radius = 70, includePaths = false, mode = 'Car') {
      let result;
      let nearest = radius * radius;
      for (const road of at(x, z)?.roads ?? []) {
        if (!includePaths && (road.tags?.highway ? !accessible(road.tags,mode) : road.kind === 'path' || road.kind === 'track')) continue;
        const [[ax, az], [bx, bz]] = road.points;
        const dx = bx - ax;
        const dz = bz - az;
        const lengthSquared = dx * dx + dz * dz;
        if (!lengthSquared) continue;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSquared));
        const px = ax + dx * t;
        const pz = az + dz * t;
        const distance = (x - px) ** 2 + (z - pz) ** 2;
        if (distance < nearest) {
          nearest = distance;
          result = { road, x: px, z: pz, t, distance: Math.sqrt(distance) };
        }
      }
      return result;
    },
  };
}
