import { bounds, origin, vectorZoom, openingFocus } from './config.js';
import { fetchTile, tilePoint, tileCorners, tilesInBounds } from './tiles.js';
import { project } from './projection.js';
import { lakeSurface, lakeName } from './water.js';
import { buildingHeight } from './features.js';
import { createSpatialIndex } from './spatial.js';
import { treePositions } from './vegetation.js';

export async function snapshot(signal) {
  const manifest = await (await fetchTile('/city/manifest.json', signal)).json();
  if (!/^[a-f0-9]+-\d+$/.test(manifest.version) || String(bounds) !== String(manifest.bounds)
      || String(origin) !== String(manifest.origin)) throw Error('Incompatible city snapshot');
  return manifest;
}

export async function loadRecord(version, name, signal) {
  const response = await fetchTile('/city/' + version + '/' + name + '.gz', signal);
  const bytes = await response.arrayBuffer();
  // Static hosts may already have decoded gzip via Content-Encoding.
  if (new Uint8Array(bytes)[0] !== 31) return new Response(bytes).json();
  const stream = new Response(bytes).body.pipeThrough(new globalThis.DecompressionStream('gzip'));
  return new Response(stream).json();
}

export function activeTiles(focus, overview = false) {
  const [x,y] = tilePoint(focus, vectorZoom);
  const distance = t => Math.hypot(t.x + .5 - x, t.y + .5 - y);
  const pinned = [openingFocus, [83.9502, 28.2096]].map(p => tilePoint(p,vectorZoom).map(Math.floor));
  return tilesInBounds(bounds,vectorZoom).filter(t => distance(t) < (overview ? 3.3 : 1.85)
    || pinned.some(([a,b]) => t.x === a && t.y === b)).sort((a,b) => distance(a)-distance(b));
}

export function roadClass(highway) {
  if (['footway','pedestrian','steps','cycleway','bridleway','path','corridor'].includes(highway)) return 'path';
  if (['residential','living_street','unclassified','road'].includes(highway)) return 'minor';
  return highway.replace(/_link$/, '');
}

export function decodeChunk(raw, tile) {
  const [w,s,e,n] = tileCorners(tile.x,tile.y,tile.zoom);
  const roads = [];
  for (const [tags, segments] of raw.roads) {
    if (tags.tunnel && tags.tunnel !== 'no') continue;
    for (const [[a,x,z],[b,u,v]] of segments) {
      roads.push({ id: 'way/' + tags.id, tags, a,b, name: tags.name, kind: roadClass(tags.highway),
        subclass: tags.highway, bridge: Boolean(tags.bridge && tags.bridge !== 'no'), points: [[x,z],[u,v]] });
    }
  }
  const buildings = raw.buildings.filter(b => !b.outline).map(b => ({
    ...b, colour: b.tags['building:colour'], ...buildingHeight(b.tags,b.area),
  }));
  for (const water of raw.water) {
    const source = { class: 'lake', id: water.id.split('/')[1] };
    water.level = lakeSurface(source);
    water.name ??= lakeName(source);
  }
  const { woods, ...data } = raw;
  const chunk = { ...data, id:tile.id, center:project([(w+e)/2,(s+n)/2]), roads, buildings, places:[] };
  chunk.trees = treePositions(woods.map(area => area.rings),createSpatialIndex([chunk]),[w,s,e,n],chunk.airfield,chunk.airfieldLines);
  return chunk;
}
