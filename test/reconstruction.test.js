import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Ray, Raycaster, Vector3 } from 'three';
import { createHeightSampler } from '../src/geo/heightField.js';
import { advanceMovement, movementHeight } from '../src/geo/movement.js';
import { createSpatialIndex } from '../src/geo/spatial.js';
import { buildingGeometry, featureAtFace } from '../src/world/chunkGeometry.js';
import { terrainGeometry, terrainHit } from '../src/world/terrainGeometry.js';

const terrain = { minX: -100, minZ: -100, maxX: 100, maxZ: 100, heightAt: () => 0 };
const controls = { forward: 1, steer: 0, strafe: 0, vertical: 0 };
const player = (overrides = {}) => ({ x: 0, z: 0, heading: 0, speed: 0, sideSpeed: 0, altitude: 140, climb: 0, ...overrides });
const square = (west, south, east, north) => [[west, south], [east, south], [east, north], [west, north]];
const index = (overrides = {}) => createSpatialIndex([{ roads: [], buildings: [], water: [], ...overrides }]);
function simulate(mode, state, input, spatial, seconds = 2, fps = 60, ground = terrain) {
  for (let i = 0; i < seconds * fps; i++) advanceMovement(mode, state, input, 1 / fps, ground, spatial);
}

test('walking acceleration is consistent across frame rates and respects walls and unloaded tiles', () => {
  const spatial = index();
  const slow = player(), fast = player();
  simulate('Walk', slow, controls, spatial, 2, 30);
  simulate('Walk', fast, controls, spatial, 2, 120);
  assert.ok(Math.abs(slow.z - fast.z) < .1);
  const wall = index({ buildings: [{ rings: [square(-4, 2, 4, 4)], minHeight: 0 }] });
  const walker = player();
  simulate('Walk', walker, controls, wall);
  assert.ok(walker.z > 1);
  assert.ok(walker.z <= 2 - .38);
  const constrained = player();
  for (let i = 0; i < 120; i++) {
    advanceMovement('Walk', constrained, controls, 1 / 60, terrain, spatial, (_, z) => z < 1);
  }
  assert.ok(constrained.z > .7 && constrained.z < 1);
});

test('driving stays on a mapped road and braking reduces speed', () => {
  const spatial = index({ roads: [{ points: [[0, -10], [0, 40]], kind: 'minor' }] });
  const driver = player();
  simulate('Drive', driver, controls, spatial, 1);
  const speed = driver.speed;
  assert.ok(speed > 10 && driver.z > 10);
  simulate('Drive', driver, { ...controls, brake: true }, spatial, 1);
  assert.ok(driver.speed < speed / 10);
  simulate('Drive', driver, controls, spatial, 4);
  assert.ok(driver.z <= 43.3);
});

test('the boat hull stops at the mapped shoreline and follows the lake level', () => {
  const water = { rings: [square(-8, -8, 8, 8)], level: -5 };
  const spatial = index({ water: [water] });
  const boat = player();
  simulate('Sail', boat, controls, spatial, 3);
  assert.ok(boat.z > 5 && boat.z <= 8 - 1.95);
  assert.equal(movementHeight('Sail', boat, terrain, spatial), -4.84);
});

test('flight supports boosting and clamps altitude above the terrain', () => {
  const spatial = index();
  const regular = player(), boosted = player();
  simulate('Fly', regular, controls, spatial, 1);
  simulate('Fly', boosted, { ...controls, boost: true, vertical: 1 }, spatial, 1);
  assert.ok(boosted.z > regular.z);
  assert.ok(boosted.altitude > regular.altitude);
  simulate('Fly', boosted, { ...controls, vertical: -1 }, spatial, 12, 60, { ...terrain, heightAt: () => 100 });
  assert.equal(boosted.altitude, 110);
  assert.ok(boosted.z <= terrain.maxZ - 2);
});

test('sloped irregular building geometry keeps the roof above grade and returns the hit feature', () => {
  const building = { name: 'L footprint', rings: [[[0, 0], [6, 0], [6, 2], [2, 2], [2, 6], [0, 6]]], height: 8, minHeight: 0 };
  const other = { name: 'Neighbor', rings: [square(12, 12, 17, 17)], height: 4, minHeight: 0 };
  const geometry = buildingGeometry([building, other], { heightAt: (x, z) => (x + z) * .5 });
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const raycaster = new Raycaster(new Vector3(1, 100, 5), new Vector3(0, -1, 0));
  const [hit] = raycaster.intersectObject(mesh);
  assert.equal(featureAtFace(geometry, [building, other], hit.faceIndex), building);
  assert.equal(hit.point.y, 12);
  raycaster.ray.origin.set(4, 100, 4);
  assert.equal(raycaster.intersectObject(mesh).length, 0);
  raycaster.ray.origin.set(15, 100, 15);
  assert.equal(featureAtFace(geometry, [building, other], raycaster.intersectObject(mesh)[0].faceIndex), other);
  geometry.dispose();
  material.dispose();
});

test('grid terrain picking agrees with Three.js triangle raycasting across slopes and edges', () => {
  const ground = { minX: 0, minZ: 0, maxX: 30, maxZ: 40, columns: 3, rows: 4, dx: 10, dz: 10,
    heights: Float32Array.from({ length: 20 }, (_, i) => (i * 19) % 17) };
  ground.heightAt = createHeightSampler(ground);
  const geometry = terrainGeometry(ground);
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const scratch = Array.from({ length: 6 }, () => new Vector3());
  for (const [x, z] of [[0, 0], [5, 5], [10, 10], [20, 35], [30, 40], [45, 40]]) {
    for (const direction of [[0, -1, 0], [-.3, -1, -.45], [.15, -1, .2]]) {
      const ray = new Ray(new Vector3(x, 50, z), new Vector3(...direction).normalize());
      const expected = new Raycaster(ray.origin, ray.direction, 0, 200).intersectObject(mesh)[0];
      const actual = terrainHit(ground, ray, 0, 200, scratch);
      assert.equal(Boolean(actual), Boolean(expected));
      if (actual) assert.ok(actual.point.distanceTo(expected.point) < 1e-8);
    }
  }
  geometry.dispose();
  material.dispose();
});

test('search ranks Pokhara names and local aliases before partial matches', async () => {
  const { searchPlaces } = await import('../src/geo/search.js');
  const nearby = [{ name: 'Phewa Lake Road', category: 'Road', coordinates: [83.95, 28.21] }];
  assert.equal(searchPlaces(nearby, 'Hallan Chok')[0].id, 'hallan');
  assert.equal(searchPlaces([], 'Dam Side')[0].id, 'damside');
  assert.equal(searchPlaces(nearby, 'फेवा ताल')[0].id, 'phewa');
  assert.equal(searchPlaces(nearby, 'phewa lake')[0].id, 'phewa');
  assert.equal(searchPlaces(nearby, 'phewa lake', /Road/)[0], nearby[0]);
  assert.equal(searchPlaces([], 'VNPK')[0].id, 'domesticAirport');
  assert.equal(searchPlaces([], 'VNPR')[0].id, 'airport');
});

test('road picking resolves the hit feature at an intersection', async () => {
  const { ribbonGeometry } = await import('../src/world/chunkGeometry.js');
  const roads = [
    { kind: 'primary', name: 'Main road', points: [[-30, 0], [30, 0]] },
    { kind: 'path', name: 'Path', points: [[0, -30], [0, 30]] },
  ];
  const geometry = ribbonGeometry(roads, terrain);
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(geometry, material);
  const raycaster = new Raycaster(new Vector3(0, 10, 14), new Vector3(0, -1, 0));
  const [hit] = raycaster.intersectObject(mesh);
  assert.equal(featureAtFace(geometry, roads, hit.faceIndex), roads[1]);
  raycaster.ray.origin.set(12, 10, 0);
  assert.equal(featureAtFace(geometry, roads, raycaster.intersectObject(mesh)[0].faceIndex), roads[0]);
  geometry.dispose();
  material.dispose();
});
