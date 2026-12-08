import assert from 'node:assert/strict';
import test from 'node:test';
import Pbf from 'pbf';
import { bounds, openingFocus, vectorZoom } from '../src/geo/config.js';
import { buildingHeight, clipSegment } from '../src/geo/features.js';
import { createHeightSampler, terrarium } from '../src/geo/heightField.js';
import { createTerrain, elevationAtTilePoint } from '../src/geo/terrain.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { traversalStart } from '../src/geo/traversal.js';
import { streamChunks } from '../src/geo/vector.js';
import { treePositions } from '../src/geo/vegetation.js';
import { project, unproject } from '../src/geo/projection.js';
import { orbitOffset, parseView, viewHash } from '../src/geo/view.js';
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
  assert.deepEqual(buildingHeight({ height: "17 m", render_height: 20, render_min_height: 3, 'building:levels': 9 }),
    { height: 17, minHeight: 3, heightSource: 'mapped' });
  assert.equal(buildingHeight({ 'building:levels': '4' }).height, 12);
  assert.equal(buildingHeight({ 'building:levels': 4 }).heightSource, 'levels');
  assert.equal(buildingHeight({}).height, 7.5);
  assert.equal(buildingHeight({ render_height: 5 }).heightSource, 'tileset');
  assert.equal(buildingHeight({ height: '25 ft' }).heightSource, 'estimated');
  assert.equal(buildingHeight({ height: '2 m' }).height, 2);
  assert.equal(buildingHeight({}).heightSource, 'estimated');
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

test('shared views retain camera orientation, distance and unrelated fragment fields', () => {
  const original = parseView('#view=16.2/28.2117/83.9588/-144/83');
  const offset = orbitOffset(original, 680, 43);
  const shared = viewHash(original.coordinates, offset, 680, 43, '#panel=layers&view=11/28.2/83.95');
  assert.match(shared, /^#panel=layers&view=/);
  const restored = parseView(shared);
  assert.deepEqual(restored, original);
  assert.deepEqual(orbitOffset(restored, 680, 43), offset);
});

test('the local projection keeps east positive, north negative and round trips to WGS84', () => {
  const [x, z] = project(openingFocus);
  const [eastX] = project([openingFocus[0] + .001, openingFocus[1]]);
  const [, northZ] = project([openingFocus[0], openingFocus[1] + .001]);
  assert.ok(eastX - x > 96 && eastX - x < 101);
  assert.ok(z - northZ > 109 && z - northZ < 113);
  const result = unproject(x, z);
  assert.ok(result.every((coordinate, index) => Math.abs(coordinate - openingFocus[index]) < 1e-8));
});

test('drive and sail unlock independently when their actual spawn features are present', () => {
  const spatial = createSpatialIndex();
  assert.equal(traversalStart('Drive', spatial), null);
  assert.equal(traversalStart('Sail', spatial), null);
  const [x, z] = project(openingFocus);
  spatial.addChunk({ roads: [{ points: [[x - 20, z], [x + 20, z]] }], water: [], buildings: [] });
  assert.equal(traversalStart('Drive', spatial).heading, Math.PI / 2);
  assert.equal(traversalStart('Sail', spatial), null);
  const [wx, wz] = project([83.9502, 28.2096]);
  const square = [[wx - 20, wz - 20], [wx + 20, wz - 20], [wx + 20, wz + 20], [wx - 20, wz + 20]];
  spatial.addChunk({ roads: [], buildings: [], water: [{ rings: [square] }] });
  assert.deepEqual(traversalStart('Sail', spatial), { x: wx, z: wz, heading: Math.PI });
});

test('forest trees are deterministic and avoid water, paths, and building footprints', () => {
  const [x, z] = project(openingFocus);
  const square = (east, south, size) => [[east, south], [east + size, south], [east + size, south + size], [east, south + size]];
  const forest = [square(x, z, 500)];
  const spatial = createSpatialIndex([{
    roads: [{ kind: 'path', points: [[x + 120, z], [x + 120, z + 500]] }],
    buildings: [{ rings: [square(x + 210, z + 120, 100)] }],
    water: [{ rings: [square(x + 330, z + 210, 120)] }],
  }]);
  const trees = treePositions([forest], spatial, bounds);
  assert.ok(trees.length > 10);
  assert.deepEqual(treePositions([forest, forest], spatial, bounds), trees);
  for (const [tx, tz] of trees) {
    assert.ok(!spatial.nearestRoad(tx, tz, 14, true));
    assert.ok(!spatial.buildingAt(tx, tz));
    assert.ok(!spatial.waterAt(tx, tz));
  }
});

test('bilinear elevation sampling blends adjacent tile edges', () => {
  const pixel = height => ({ width: 1, height: 1, data: new Uint8ClampedArray([128, height, 0, 255]) });
  const images = new Map([['12/0/0', pixel(0)], ['12/1/0', pixel(100)]]);
  assert.equal(elevationAtTilePoint(images, 12, 0.75, 0.5), 25);
  assert.equal(elevationAtTilePoint(images, 12, 1, 0.5), 50);
  assert.equal(elevationAtTilePoint(images, 12, 1.25, 0.5), 75);
});

test('vector streaming extracts mapped runway surfaces and woodland instances', async t => {
  const pbf = new Pbf();
  function polygonLayer(writer, { name, kind, origin, side, id }) {
    writer.writeStringField(1, name);
    writer.writeStringField(3, 'class');
    writer.writeMessage(4, (value, message) => message.writeStringField(1, value), kind);
    if (id) {
      writer.writeStringField(3, 'id');
      writer.writeMessage(4, (value, message) => message.writeVarintField(4, value), id);
    }
    writer.writeVarintField(5, 4096);
    writer.writeVarintField(15, 2);
    writer.writeMessage(2, (_, feature) => {
      feature.writePackedVarint(2, id ? [0, 0, 1, 1] : [0, 0]);
      feature.writeVarintField(3, 3);
      feature.writePackedVarint(4, [9, origin * 2, origin * 2, 26, side * 2, 0, 0, side * 2, side * 2 - 1, 0, 15]);
    });
  }
  pbf.writeMessage(3, (layer, writer) => polygonLayer(writer, layer),
    { name: 'landcover', kind: 'wood', origin: 300, side: 2700 });
  pbf.writeMessage(3, (layer, writer) => polygonLayer(writer, layer),
    { name: 'aeroway', kind: 'runway', origin: 600, side: 300 });
  pbf.writeMessage(3, (layer, writer) => polygonLayer(writer, layer),
    { name: 'water', kind: 'lake', origin: 1500, side: 300, id: 8202581 });
  const bytes = pbf.finish();
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(bytes));
  const tiles = tilesInBounds(bounds, vectorZoom);
  const [x, y] = tilePoint(openingFocus, vectorZoom).map(Math.floor);
  const loaded = new Set(tiles.filter(tile => tile.x !== x || tile.y !== y).map(tile => tile.id));
  const chunks = [];
  const progress = [];
  await streamChunks(new AbortController().signal, chunk => chunks.push(chunk), value => progress.push(value), loaded);
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(chunks.length, 1);
  assert.equal(chunks[0].airfield.length, 1);
  assert.equal(chunks[0].water[0].level, 742 - 800);
  assert.ok(chunks[0].trees.length > 0);
  assert.equal(progress[0].failures, 0);
  assert.equal(progress[0].complete, tiles.length);
});

test('a gabled roof preserves the source height and adds sloped faces', async () => {
  const { buildingGeometry } = await import('../src/world/chunkGeometry.js');
  const geometry = buildingGeometry([{
    rings: [[[0, 0], [10, 0], [10, 8], [0, 8]]], height: 9, minHeight: 0,
  }], { heightAt: () => 0 });
  const position = geometry.attributes.position;
  const normal = geometry.attributes.normal;
  let highest = -Infinity;
  let pitched = 0;
  for (let i = 0; i < position.count; i++) {
    highest = Math.max(highest, position.getY(i));
    if (normal.getY(i) > 0.5 && normal.getY(i) < 0.99) pitched++;
  }
  assert.equal(highest, 9);
  assert.equal(pitched, 12);
  geometry.dispose();
});

test('camera targets outside geographic coverage still share a restorable boundary view', async () => {
  const { clampCoordinates, projectedBounds } = await import('../src/geo/projection.js');
  const [x, z] = projectedBounds(bounds);
  const outside = unproject(x, z);
  const bounded = clampCoordinates(outside);
  assert.notDeepEqual(outside, bounded);
  const view = parseView(viewHash(bounded, [200, 180, 200], 720, 43));
  assert.ok(view);
  assert.ok(view.coordinates.every((coordinate, index) => Math.abs(coordinate - bounded[index]) < 0.000001));
});

test('traversal bridge height matches the rendered deck over lowered ground', async () => {
  const { bridgeHeightAt } = await import('../src/geo/features.js');
  const { ribbonGeometry } = await import('../src/world/chunkGeometry.js');
  const { Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const road = { points: [[0, 0], [30, 0]], kind: 'primary', bridge: true };
  const spatial = createSpatialIndex([{ roads: [road], buildings: [], water: [] }]);
  const terrain = { heightAt: (x, z) => (x === 0 ? 20 : x === 30 ? 10 : -15) + z * .2 };
  const geometry = ribbonGeometry([road], terrain);
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const ray = new Raycaster(new Vector3(13, 100, 2), new Vector3(0, -1, 0));
  const [deck] = ray.intersectObject(mesh);
  const nearest = spatial.nearestRoad(13, 2);
  assert.ok(Math.abs(deck.point.y - bridgeHeightAt(terrain, nearest.road.points, nearest.t)) < 0.00001);
  assert.ok(deck.point.y > 10);
  geometry.dispose();
  material.dispose();
});

test('the supplied Seti Gorge link restores and round-trips the requested camera', () => {
  const hash = '#view=17.8808/28.245440/83.989020/-33.024/64.066';
  const view = parseView(hash);
  assert.deepEqual(view, { coordinates: [83.98902, 28.24544], zoom: 17.8808, bearing: -33.024, pitch: 64.066 });
  for (const height of [667, 1080]) {
    assert.equal(viewHash(view.coordinates, orbitOffset(view, height, 43), height, 43), hash);
  }
});

test('vector tile failures are counted and retry skips tiles that already succeeded', async t => {
  const tiles = tilesInBounds(bounds, vectorZoom);
  const pending = tiles.slice(0, 2);
  const success = pending[0].id;
  const failure = pending[1].id;
  const loaded = new Set(tiles.slice(2).map(tile => tile.id));
  let recovered = false;
  t.mock.method(console, 'warn', () => {});
  const fetch = t.mock.method(globalThis, 'fetch', async url => {
    if (url.endsWith('/planet/latest')) return Response.json({});
    return new Response(null, { status: !recovered && url.endsWith(`${failure}.pbf`) ? 503 : 204 });
  });
  const progress = [];
  await streamChunks(new AbortController().signal, chunk => loaded.add(chunk.id), state => progress.push(state), loaded);
  assert.ok(loaded.has(success));
  assert.equal(loaded.has(failure), false);
  assert.equal(progress.at(-1).failures, 1);

  recovered = true;
  const before = fetch.mock.callCount();
  await streamChunks(new AbortController().signal, chunk => loaded.add(chunk.id), state => progress.push(state), loaded);
  assert.equal(fetch.mock.callCount() - before, 1);
  assert.equal(loaded.size, tiles.length);
  assert.equal(progress.at(-1).failures, 0);
});

test('identified lake surfaces stay level and preserve island holes', async () => {
  const { surfaceGeometry } = await import('../src/world/chunkGeometry.js');
  const { lakeSurface, waterSurfaceAt } = await import('../src/geo/water.js');
  const { Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const rings = [
    [[0, 0], [300, 0], [300, 300], [0, 300]],
    [[100, 100], [200, 100], [200, 200], [100, 200]],
  ];
  const lake = { rings, level: lakeSurface({ class: 'lake', id: 102128260 }) };
  const terrain = { heightAt: (x, z) => x + z };
  const geometry = surfaceGeometry([lake], terrain, { spacing: 100, water: true });
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const ray = new Raycaster(new Vector3(150, 500, 150), new Vector3(0, -1, 0));
  assert.equal(ray.intersectObject(mesh).length, 0);
  ray.ray.origin.set(25, 500, 25);
  assert.equal(ray.intersectObject(mesh)[0].point.y, waterSurfaceAt(lake, terrain, 25, 25));
  assert.equal(lakeSurface({ class: 'river', id: 102128260 }), undefined);
  assert.equal(waterSurfaceAt({ rings }, terrain, 25, 25), 52.1);
  geometry.dispose();
  material.dispose();
});

test('road bevel joins cover the gap between angled segments', async () => {
  const { ribbonGeometry } = await import('../src/world/chunkGeometry.js');
  const { Mesh, MeshBasicMaterial, Raycaster, Vector3 } = await import('three');
  const roads = [
    { kind: 'minor', points: [[-20, 0], [0, 0]] },
    { kind: 'minor', points: [[0, 0], [0, 20]] },
  ];
  const geometry = ribbonGeometry(roads, { heightAt: () => 0 });
  const material = new MeshBasicMaterial();
  const ray = new Raycaster(new Vector3(.5, 5, -.5), new Vector3(0, -1, 0));
  const [surface] = ray.intersectObject(new Mesh(geometry, material));
  assert.ok(surface);
  assert.ok(surface.face.normal.y > 0);
  geometry.dispose();
  material.dispose();
});
