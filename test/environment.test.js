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

import { blendLighting, lightning, rainFog } from '../src/world/lighting.js';
import { createWaterMaterial, wetRoad } from '../src/world/waterMaterial.js';
import { MeshStandardMaterial } from 'three';
test('rain blends the palette continuously and thickens the fog', () => {
  const dry = lighting(presets.Day, 0), storm = lighting(presets.Day, 1);
  const half = blendLighting(lighting(presets.Day, 0), dry, storm, .5);
  assert.ok(Math.abs(half.horizon.r - lighting(presets.Day, .5).horizon.r) < 1e-6);
  assert.ok(half.strength < dry.strength && half.strength > storm.strength);
  assert.ok(lighting(presets.Night, 1).zenith.b < lighting(presets.Night, 0).zenith.b + 1e-6);
  const [, clear] = rainFog(0), [, drizzle] = rainFog(.3), [, pour] = rainFog(1);
  assert.ok(clear > drizzle && drizzle > pour && pour < 4000);
});

test('lightning only strikes in downpours, rarely, and schedules thunder', () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const calm = {};
  for (let t = 0; t < 600; t += .05) assert.equal(lightning(calm, .6, .05, random), null);
  const storm = {}, strikes = [];
  let peak = 0;
  for (let t = 0; t < 600; t += .05) {
    const strike = lightning(storm, 1, .05, random);
    if (strike) strikes.push({ t, ...strike });
    peak = Math.max(peak, storm.flash);
  }
  assert.ok(strikes.length >= 8 && strikes.length <= 40);
  strikes.slice(1).forEach((s, i) => assert.ok(s.t - strikes[i].t >= 15));
  assert.ok(strikes.every(s => s.delay >= .3 && s.delay <= 6));
  assert.ok(peak > .3 && peak <= 1);
});

test('rain surfaces patch the lake and road shaders', () => {
  const shader = { ...ShaderLib.standard, uniforms: {} };
  const water = createWaterMaterial();
  water.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /rainRipples\(vRainWorld/);
  const road = { ...ShaderLib.standard, uniforms: {} };
  const asphalt = wetRoad(new MeshStandardMaterial());
  asphalt.onBeforeCompile(road);
  assert.ok(road.uniforms.wetness === asphalt.userData.wetness);
  for (const hook of [/float pool/, /roughnessFactor = mix/, /drops = rainRipples/, /skyTint, clamp\(pool/]) assert.match(road.fragmentShader, hook);
});
