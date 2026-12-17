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

import { finishes,shadeFacades } from '../src/world/finishes.js';
import { ShaderLib } from 'three';
test('paint variation preserves mapped colors and shader anchors',()=>{
  const b={rings:[[[0,0]]]},style={family:'Residential'};
  const palette=new Set(Array.from({length:200},(_,i)=>finishes(b,style,i*73451).wall.getHexString()));
  assert.ok(palette.size>=14);
  const mapped=finishes({...b,colour:'#faedab',tags:{'roof:colour':'skyblue'}},style,55);
  assert.equal(mapped.wall.getHexString(),'faedab');
  assert.equal(mapped.roof.getHexString(),'87ceeb');
  const shader={...ShaderLib.standard};
  shadeFacades(shader);
  assert.match(shader.fragmentShader,/vec2 seam/);
  assert.match(shader.vertexShader,/surfaceCode=finishCode/);
});
