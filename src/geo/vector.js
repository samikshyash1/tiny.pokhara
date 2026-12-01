import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import polygonClipping from 'polygon-clipping';
import { bounds, openingFocus, vectorTiles, vectorZoom } from './config.js';
import { project } from './projection.js';
import { clipSegment, buildingHeight } from './features.js';
import { fetchTile, loadTiles, tileCorners, tilePoint, tilesInBounds, tileUrl } from './tiles.js';

function polygonRings(geometry, rectangle) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  return polygons.length ? polygonClipping.intersection(polygons, rectangle)
    .map(polygon => polygon.map(ring => ring.slice(0, -1).map(project))) : [];
}

function lineSegments(geometry, rectangle) {
  const lines = geometry.type === 'LineString' ? [geometry.coordinates]
    : geometry.type === 'MultiLineString' ? geometry.coordinates : [];
  const segments = [];
  for (const line of lines) {
    for (let index = 1; index < line.length; index++) {
      const clipped = clipSegment(line[index - 1], line[index], rectangle);
      if (clipped) segments.push(clipped.map(project));
    }
  }
  return segments;
}

function readLayer(tile, name, x, y, zoom, visit) {
  const layer = tile.layers[name];
  for (let index = 0; index < (layer?.length ?? 0); index++) {
    const feature = layer.feature(index);
    visit(feature.toGeoJSON(x, y, zoom).geometry, feature.properties);
  }
}

async function readChunk(tile, signal) {
  const { x, y, zoom } = tile;
  const tileBounds = tileCorners(x, y, zoom);
  const [west, south, east, north] = tileBounds.map((edge, index) =>
    index < 2 ? Math.max(edge, bounds[index]) : Math.min(edge, bounds[index]));
  const rectangle = [[[west, south], [east, south], [east, north], [west, north], [west, south]]];
  const chunk = {
    id: tile.id, center: project([(west + east) / 2, (south + north) / 2]),
    buildings: [], roads: [], water: [], rivers: [],
  };
  const response = await fetchTile(tileUrl(vectorTiles, tile), signal);
  if (response.status === 204) return chunk;
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (!buffer.length || east <= west || north <= south) return chunk;
  const data = new VectorTile(new Pbf(buffer));

  readLayer(data, 'building', x, y, zoom, (geometry, properties) => {
    const heights = buildingHeight(properties);
    for (const rings of polygonRings(geometry, rectangle)) {
      chunk.buildings.push({ rings, ...heights });
    }
  });
  readLayer(data, 'transportation', x, y, zoom, (geometry, properties) => {
    if (properties.brunnel === 'tunnel' || ['rail', 'transit', 'ferry', 'aerialway'].includes(properties.class)) return;
    for (const points of lineSegments(geometry, [west, south, east, north])) {
      chunk.roads.push({ points, kind: properties.class, bridge: properties.brunnel === 'bridge' });
    }
  });
  readLayer(data, 'water', x, y, zoom, (geometry, properties) => {
    for (const rings of polygonRings(geometry, rectangle)) {
      chunk.water.push({ rings, river: properties.class === 'river' });
    }
  });
  readLayer(data, 'waterway', x, y, zoom, (geometry, properties) => {
    if (properties.brunnel === 'tunnel') return;
    for (const points of lineSegments(geometry, [west, south, east, north])) {
      chunk.rivers.push({ points, kind: properties.class });
    }
  });
  return chunk;
}

export async function streamChunks(signal, onChunk, onProgress) {
  const tiles = tilesInBounds(bounds, vectorZoom);
  const [x, y] = tilePoint(openingFocus, vectorZoom);
  const distance = tile => Math.hypot(tile.x + 0.5 - x, tile.y + 0.5 - y);
  tiles.sort((a, b) => distance(a) - distance(b));
  let complete = 0;
  let failures = 0;
  await loadTiles(tiles, 4, async tile => {
    try {
      const chunk = await readChunk(tile, signal);
      if (!signal.aborted) onChunk(chunk);
    } catch {
      if (signal.aborted) return;
      failures++;
    }
    if (!signal.aborted) onProgress({ complete: ++complete, total: tiles.length, failures });
  }, signal);
}
