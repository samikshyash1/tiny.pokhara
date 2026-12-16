import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import polygonClipping from 'polygon-clipping';
import { lakeName, lakeSurface } from './water.js';
import { bounds, openingFocus, vectorTiles, vectorZoom } from './config.js';
import { project, unproject } from './projection.js';
import { createSpatialIndex } from './spatial.js';
import { treePositions } from './vegetation.js';
import { clipSegment, buildingHeight } from './features.js';
import { fetchTile, loadTiles, tileCorners, tilePoint, tilesInBounds, tileUrl } from './tiles.js';

function polygonRings(geometry, rectangle, transform = project) {
  const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates]
    : geometry?.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polygons.length ? polygonClipping.intersection(polygons, rectangle)
    .map(polygon => polygon.map(ring => ring.slice(0, -1).map(transform))) : [];
}

function lineSegments(geometry, rectangle) {
  const lines = geometry?.type === 'LineString' ? [geometry.coordinates]
    : geometry?.type === 'MultiLineString' ? geometry.coordinates : [];
  const segments = [];
  for (const line of lines) {
    for (let index = 1; index < line.length; index++) {
      const clipped = clipSegment(line[index - 1], line[index], rectangle);
      if (clipped) segments.push(clipped.map(project));
    }
  }
  return segments;
}

function segmentKey(points) {
  return points.map(([x, z]) => `${Math.round(x * 10)},${Math.round(z * 10)}`).sort().join('/');
}

function readLayer(tile, name, address, chunk, visit) {
  const { x, y, zoom } = address;
  const layer = tile.layers[name];
  for (let index = 0; index < (layer?.length ?? 0); index++) {
    try {
      const feature = layer.feature(index);
      visit(feature.toGeoJSON(x, y, zoom).geometry, feature.properties, feature.id);
    } catch (error) {
      // An invalid OSM feature should not discard every valid feature in this tile.
      if (!chunk.skipped++) console.warn('Invalid map feature in', chunk.id, name, error);
    }
  }
}

async function readChunk(tile, signal, template) {
  const { x, y, zoom } = tile;
  const tileBounds = tileCorners(x, y, zoom);
  const [west, south, east, north] = tileBounds.map((edge, index) =>
    index < 2 ? Math.max(edge, bounds[index]) : Math.min(edge, bounds[index]));
  const rectangle = [[[west, south], [east, south], [east, north], [west, north], [west, south]]];
  const chunk = {
    id: tile.id, center: project([(west + east) / 2, (south + north) / 2]),
    buildings: [], roads: [], water: [], rivers: [], airfield: [], airfieldLines: [], trees: [], places: [], skipped: 0,
  };
  const response = await fetchTile(tileUrl(template, tile), AbortSignal.any([signal, AbortSignal.timeout(12000)]));
  if (response.status === 204) return chunk;
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (!buffer.length || east <= west || north <= south) return chunk;
  const data = new VectorTile(new Pbf(buffer));

  readLayer(data, 'building', tile, chunk, (geometry, properties) => {
    if ([true, 1, '1', 'true'].includes(properties.hide_3d)) return;
    for (const polygon of polygonRings(geometry, rectangle, point => point)) {
      const rings = polygon.map(ring => ring.map(project));
      const cutEdges = [];
      const [firstX, firstZ] = rings[0][0];
      let twiceArea = 0;
      for (let i = 0; i < polygon[0].length; i++) {
        const next = (i + 1) % polygon[0].length;
        const [a, b] = [polygon[0][i], polygon[0][next]];
        if ([west, east].some(edge => a[0] === edge && b[0] === edge)
          || [south, north].some(edge => a[1] === edge && b[1] === edge)) {
          cutEdges.push([rings[0][i], rings[0][next]]);
        }
        const [x, z] = rings[0][i];
        const [nx, nz] = rings[0][next];
        twiceArea += (x - firstX) * (nz - firstZ) - (z - firstZ) * (nx - firstX);
      }
      chunk.buildings.push({
        rings, cutEdges, ...buildingHeight(properties, cutEdges.length ? 0 : Math.abs(twiceArea) / 2),
        name: properties['name:en'] ?? properties.name, colour: properties.colour,
      });
    }
  });
  readLayer(data, 'transportation', tile, chunk, (geometry, properties, sourceId) => {
    if (properties.brunnel === 'tunnel' || ['rail', 'transit', 'ferry', 'aerialway'].includes(properties.class)) return;
    for (const points of lineSegments(geometry, [west, south, east, north])) {
      chunk.roads.push({ points, tags:properties, tileFeatureId:sourceId, kind: properties.class, subclass: properties.subclass, name: properties['name:en'] ?? properties.name, bridge: properties.brunnel === 'bridge' });
    }
  });
  const namedRoads = new Map();
  readLayer(data, 'transportation_name', tile, chunk, (geometry, properties) => {
    const name = properties['name:en'] ?? properties.name_en ?? properties.name;
    const segments = name && lineSegments(geometry, [west, south, east, north]);
    if (segments?.length) {
      for (const segment of segments) namedRoads.set(segmentKey(segment), name);
      const [a, b] = segments[Math.floor(segments.length / 2)];
      chunk.places.push({ name, category: 'Road', coordinates: unproject((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) });
    }
  });
  if (namedRoads.size) for (const road of chunk.roads) road.name ??= namedRoads.get(segmentKey(road.points));
  readLayer(data, 'water', tile, chunk, (geometry, properties) => {
    if (properties.brunnel === 'tunnel') return;
    const level = lakeSurface(properties);
    for (const rings of polygonRings(geometry, rectangle)) {
      chunk.water.push({ rings, river: properties.class === 'river', level, name: lakeName(properties), kind: properties.class });
    }
  });
  readLayer(data, 'waterway', tile, chunk, (geometry, properties) => {
    if (properties.brunnel === 'tunnel') return;
    for (const points of lineSegments(geometry, [west, south, east, north])) {
      chunk.rivers.push({ points, kind: properties.class, name: properties['name:en'] ?? properties.name_en ?? properties.name });
    }
  });
  for (const layer of ['poi', 'place', 'aerodrome_label', 'park']) {
    readLayer(data, layer, tile, chunk, (geometry, properties) => {
      const name = properties['name:en'] ?? properties.name_en ?? properties.name;
      if (typeof name !== 'string' || !name.trim() || geometry?.type !== 'Point') return;
      const coordinates = geometry.coordinates;
      const [lng, lat] = coordinates;
      if (lng < west || lng >= east || lat < south || lat >= north) return;
      chunk.places.push({ name: name.trim(), coordinates, category: String(properties.subclass ?? properties.class ?? layer) });
    });
  }
  readLayer(data, 'aeroway', tile, chunk, (geometry, properties) => {
    if (!['runway', 'taxiway', 'apron'].includes(properties.class)) return;
    for (const rings of polygonRings(geometry, rectangle)) chunk.airfield.push({ rings });
    for (const points of lineSegments(geometry, [west, south, east, north])) {
      chunk.airfieldLines.push({ points, kind: properties.class });
    }
  });
  const woods = [];
  readLayer(data, 'landcover', tile, chunk, (geometry, properties) => {
    if (properties.class === 'wood') woods.push(...polygonRings(geometry, rectangle));
  });
  const spatial = createSpatialIndex([chunk]);
  chunk.buildings = chunk.buildings.filter(({ rings }) => {
    return rings[0].length >= 3;
  });
  chunk.trees = treePositions(woods, spatial, [west, south, east, north], chunk.airfield, chunk.airfieldLines);
  return chunk;
}

async function tileTemplate(signal) {
  try {
    const response = await fetchTile('https://tiles.openfreemap.org/planet/latest',
      AbortSignal.any([signal, AbortSignal.timeout(4000)]));
    const { tiles } = await response.json();
    const template = tiles?.find(url => url.startsWith('https://tiles.openfreemap.org/') && url.includes('{z}'));
    return template ?? vectorTiles;
  } catch {
    return vectorTiles;
  }
}

export async function streamChunks(signal, onChunk, onProgress, loaded = new Set(), focus = openingFocus) {
  const tiles = tilesInBounds(bounds, vectorZoom);
  const [x, y] = tilePoint(focus, vectorZoom);
  const distance = tile => Math.hypot(tile.x + 0.5 - x, tile.y + 0.5 - y);
  tiles.sort((a, b) => distance(a) - distance(b));
  const pending = tiles.filter(tile => !loaded.has(tile.id));
  if (!pending.length) {
    onProgress({ complete: tiles.length, total: tiles.length, failures: 0, skipped: 0 });
    return;
  }
  let templateRequest;
  let complete = loaded.size;
  let failures = 0;
  let skipped = 0;
  await loadTiles(pending, 4, async tile => {
    let chunk;
    let lastError;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal.aborted) return;
      try {
        const template = attempt === 0 ? vectorTiles : await (templateRequest ??= tileTemplate(signal));
        chunk = await readChunk(tile, signal, template);
        break;
      } catch (error) {
        if (signal.aborted) return;
        lastError = error;
        if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 260));
      }
    }
    if (signal.aborted) return;
    if (chunk) {
      skipped += chunk.skipped;
      onChunk(chunk);
    } else {
      failures++;
      console.warn('City tile unavailable', tile.id, lastError);
    }
    onProgress({ complete: ++complete, total: tiles.length, failures, skipped });
  }, signal);
}
