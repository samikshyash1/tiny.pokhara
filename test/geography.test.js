import assert from 'node:assert/strict';
import test from 'node:test';
import { bounds, openingFocus, vectorZoom } from '../src/geo/config.js';
import { buildingHeight, clipSegment } from '../src/geo/features.js';
import { createHeightSampler, terrarium } from '../src/geo/heightField.js';
import { createTerrain } from '../src/geo/terrain.js';
import { project } from '../src/geo/projection.js';
import { orbitOffset, parseView } from '../src/geo/view.js';
import { loadTiles, tileCorners, tilePoint, tilesInBounds, tileUrl } from '../src/geo/tiles.js';

test('opening view is within a bounded, unique set of Pokhara vector tiles', () => {
  const tiles = tilesInBounds(bounds, vectorZoom);
  assert.equal(new Set(tiles.map(tile => tile.id)).size, tiles.length);
  assert.ok(tiles.length < 120);
  const [x, y] = tilePoint(openingFocus, vectorZoom).map(Math.floor);
  const tile = tiles.find(entry => entry.x === x && entry.y === y);
  assert.ok(tile);
  assert.equal(tileUrl('{z}/{x}/{y}', tile), tile.id);
  const [west, south, east, north] = tileCorners(x, y, vectorZoom);
  assert.ok(west < openingFocus[0] && openingFocus[0] < east);
  assert.ok(south < openingFocus[1] && openingFocus[1] < north);
});

test('clipping removes tile overhang without replacing mapped lines', () => {
  assert.deepEqual(clipSegment([-3, 2], [8, 2], [0, 0, 5, 5]), [[0, 2], [5, 2]]);
  assert.deepEqual(clipSegment([8, 2], [-3, 2], [0, 0, 5, 5]), [[5, 2], [0, 2]]);
  assert.equal(clipSegment([8, 3], [8, 5], [0, 0, 5, 5]), null);
});

test('building heights prefer measured values and preserve a minimum height', () => {
  assert.deepEqual(buildingHeight({ render_height: 17, render_min_height: 3, 'building:levels': 9 }),
    { height: 17, minHeight: 3 });
  assert.equal(buildingHeight({ 'building:levels': '4' }).height, 12);
  assert.equal(buildingHeight({}).height, 7.5);
});

test('elevation decoding and interpolation agree with the terrain triangles', () => {
  assert.equal(terrarium(130, 230, 128), 742.5);
  const heightAt = createHeightSampler({
    minX: 0, minZ: 0, dx: 10, dz: 10, columns: 1, rows: 1,
    heights: new Float32Array([0, 8, 12, 32]),
  });
  assert.equal(heightAt(2.5, 2.5), 5);
  assert.equal(heightAt(7.5, 7.5), 21);
  assert.equal(heightAt(10, 10), 32);
});

test('tile loading limits concurrency and stops on cancellation', async () => {
  let active = 0;
  let peak = 0;
  const seen = [];
  const controller = new AbortController();
  await loadTiles([1, 2, 3, 4, 5], 2, async tile => {
    peak = Math.max(peak, ++active);
    seen.push(tile);
    await Promise.resolve();
    active--;
    if (tile === 2) controller.abort();
  }, controller.signal);
  assert.equal(peak, 2);
  assert.deepEqual(seen, [1, 2]);
});

test('legacy view links restore the requested location inside the supported tile coverage', () => {
  const view = parseView('#view=11.28/28.2865/83.921/-32/59');
  assert.deepEqual(view, { coordinates: [83.921, 28.2865], zoom: 11.28, bearing: -32, pitch: 59 });
  const [x, y] = tilePoint(view.coordinates, vectorZoom).map(Math.floor);
  assert.ok(tilesInBounds(bounds, vectorZoom).some(tile => tile.x === x && tile.y === y));
  const [east, up, south] = orbitOffset(view, 800, 43);
  assert.ok(east > 0 && up > 0 && south > 0);
  assert.ok(Math.abs(Math.atan2(Math.hypot(east, south), up) * 180 / Math.PI - 59) < 1e-9);
  assert.ok(Math.abs(Math.atan2(-east, south) * 180 / Math.PI + 32) < 1e-9);
});

test('unsupported view links fall back to the opening camera', () => {
  for (const hash of ['', '#view=11/28.2/', '#view=11/28.2/83.95/NaN', '#view=11/45/83', '#view=11/28.2/83.95/0/90']) {
    assert.equal(parseView(hash), null);
  }
  assert.deepEqual(parseView('#view=14/28.2/83.95'), {
    coordinates: [83.95, 28.2], zoom: 14, bearing: 0, pitch: 0,
  });
});

test('the saved view has usable elevation when the primary tile provider fails', async t => {
  const hosts = new Set();
  t.mock.method(globalThis, 'fetch', async url => {
    const { hostname } = new URL(url);
    hosts.add(hostname);
    return new Response(new Uint8Array([1]), { status: hostname === 'tiles.mapterhorn.com' ? 503 : 200 });
  });
  const image = { width: 1, height: 1, data: new Uint8ClampedArray([131, 132, 0, 255]) };
  globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
  globalThis.document = { createElement: () => ({ getContext: () => ({
    drawImage() {}, getImageData: () => image,
  }) }) };
  t.after(() => {
    delete globalThis.createImageBitmap;
    delete globalThis.document;
  });

  const terrain = await createTerrain(new AbortController().signal);
  const view = parseView('#view=11.28/28.2865/83.921/-32/59');
  assert.equal(terrain.heightAt(...project(view.coordinates)), 100);
  assert.deepEqual(hosts, new Set(['tiles.mapterhorn.com', 'elevation-tiles-prod.s3.amazonaws.com']));
});

test('building batches have upward roofs, window coordinates, and open courtyards', async () => {
  const { buildingGeometry } = await import('../src/world/chunkGeometry.js');
  const { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const rings = [
    [[0, 0], [10, 0], [10, 10], [0, 10]],
    [[3, 3], [7, 3], [7, 7], [3, 7]],
  ];
  const geometry = buildingGeometry([{ rings, height: 9, minHeight: 0 }], { heightAt: () => 0 });
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const building = new Mesh(geometry, material);
  const ray = new Raycaster(new Vector3(5, 20, 5), new Vector3(0, -1, 0));
  assert.equal(ray.intersectObject(building).length, 0);
  ray.ray.origin.set(1, 20, 1);
  const [roof] = ray.intersectObject(building);
  assert.equal(roof.point.y, 9);
  assert.equal(roof.face.normal.y, 1);
  assert.ok(geometry.attributes.uv.array.some(value => value >= 3));
  geometry.dispose();
  material.dispose();
});
