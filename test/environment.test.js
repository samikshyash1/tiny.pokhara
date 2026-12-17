import assert from 'node:assert/strict';
import test from 'node:test';
import { presets } from '../src/weather.js';
import { lighting } from '../src/world/lighting.js';
import { terrainGeometry } from '../src/world/terrainGeometry.js';

test('sunrise is low and warm, day is overhead and night uses less light', () => {
  const dawn = lighting(presets.Sunrise, false);
  const day = lighting(presets.Day, false);
  const night = lighting(presets.Night, false);
  assert.ok(!dawn.night && !day.night && night.night);
  assert.ok(dawn.direction.y > 0 && dawn.direction.y < .2);
  assert.ok(dawn.horizon.r > dawn.horizon.b);
  assert.ok(day.direction.y > .9);
  assert.ok(night.fill < dawn.fill && night.strength < day.strength);
  assert.ok(lighting(presets.Day, true).strength < day.strength);
});

test('alpine shading exposes steep rock and preserves elevation', () => {
  function sample(rise) {
    const heights = [4200, 4200 + rise, 4200, 4200 + rise];
    const mesh = terrainGeometry({ minX: 0, minZ: 0, dx: 300, dz: 300, columns: 1, rows: 1, heights }, true);
    assert.equal(mesh.attributes.position.getY(1), heights[1]);
    const red = mesh.attributes.color.getX(0);
    mesh.dispose();
    return red;
  }
  assert.ok(sample(0) > sample(900));
});
