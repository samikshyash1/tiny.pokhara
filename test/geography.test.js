import assert from 'node:assert/strict';
import test from 'node:test';
import { bounds, openingFocus, vectorZoom } from '../src/geo/config.js';
import { buildingHeight, clipSegment } from '../src/geo/features.js';
import { createHeightSampler, terrarium } from '../src/geo/heightField.js';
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
