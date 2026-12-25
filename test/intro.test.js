import test from 'node:test';
import assert from 'node:assert/strict';
import { angleDelta, bezier, easeInOutCubic, flightPose, openingShot, screenFade, smootherstep, sweep, titleOpacity } from '../src/world/introPath.js';

const close = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, `${a} != ${b}`);

test('easing settles at both ends without overshoot', () => {
  for (const ease of [smootherstep, easeInOutCubic]) {
    assert.equal(ease(-1), 0);
    assert.equal(ease(0), 0);
    close(ease(.5), .5);
    assert.equal(ease(1), 1);
    assert.equal(ease(2), 1);
    let previous = 0;
    for (let t = 0; t <= 1; t += .01) {
      const value = ease(t);
      assert.ok(value >= previous - 1e-12 && value <= 1);
      previous = value;
    }
    // Gentle start and stop: the slope is (nearly) flat at the ends.
    assert.ok(ease(.01) < .001 && 1 - ease(.99) < .001);
  }
});

test('the bezier runs from its first point to its last', () => {
  assert.deepEqual(bezier([0, 0], [1, 2], [3, 2], [4, 0], 0), [0, 0]);
  assert.deepEqual(bezier([0, 0], [1, 2], [3, 2], [4, 0], 1), [4, 0]);
  assert.deepEqual(bezier([0, 0], [1, 2], [3, 2], [4, 0], .5), [2, 1.5]);
});

test('the turn sweeps past the mountains to the north only when it is cheap', () => {
  close(angleDelta(Math.PI * .9, -Math.PI * .9), Math.PI * .2);
  // East to a little south of west: the short way turns through the south; go via the north.
  close(sweep(Math.PI / 2, -Math.PI / 2 + .1), Math.PI + .1);
  // East to a little north of west already passes the mountains.
  close(sweep(Math.PI / 2, -Math.PI / 2 - .1), Math.PI - .1);
  // East to just south of east: stay short rather than circle the whole sky.
  close(sweep(Math.PI / 2, Math.PI / 2 - .3), -.3);
  // South-east to south-west: the long way via north costs too much extra.
  close(sweep(Math.PI / 4, -Math.PI / 4), -Math.PI / 2);
});

test('the opening hover looks into a low sun, otherwise north to the Himalaya', () => {
  const flat = () => 0;
  const morning = openingShot([0, 0], [.87, .33, .34], false, flat);
  assert.ok(morning.towardSun);
  assert.ok(Math.abs(angleDelta(morning.yaw, Math.atan2(.87, .34))) <= .3 + 1e-9);
  // The drone hangs back from Lakeside, away from the sun, high above the lake.
  assert.ok(morning.position[0] < -800 && morning.position[1] >= 500);
  const noon = openingShot([0, 0], [0, .94, .34], false, flat);
  assert.equal(noon.yaw, Math.PI);
  assert.ok(noon.position[2] > 1000, 'hovers south of the focus, looking north');
  assert.equal(openingShot([0, 0], [.9, .1, .3], true, flat).yaw, Math.PI);
  // A setting sun lies past the western edge of the terrain: face the peaks instead.
  const evening = openingShot([0, 0], [-.9, .27, .34], false, flat);
  assert.ok(!evening.towardSun);
  assert.equal(evening.yaw, Math.PI);
  // Never inside a hill.
  const hill = openingShot([0, 0], [0, .94, .34], false, (x, z) => z > 500 ? 900 : 0);
  assert.ok(hill.position[1] > 900);
});

test('the flight lands exactly on the walking camera, level and at its field of view', () => {
  const start = { position: [-1200, 520, 300], yaw: 1.2, pitch: -.12 };
  const end = { position: [5, 2, -3], yaw: Math.PI, pitch: -.08 };
  const first = flightPose(0, start, end);
  assert.deepEqual(first.position, start.position);
  close(first.yaw, start.yaw);
  close(first.fov, 58);
  const last = flightPose(1, start, end, { fov: [58, 43] });
  last.position.forEach((value, i) => close(value, end.position[i]));
  close(angleDelta(last.yaw, end.yaw), 0);
  close(last.pitch, end.pitch);
  close(last.roll, 0);
  close(last.fov, 43);
  // It banks into the turn mid-flight, but never steeply, and descends steadily.
  let banked = 0, height = Infinity;
  for (let t = 0; t <= 1; t += .02) {
    const pose = flightPose(t, start, end);
    assert.ok(Math.abs(pose.roll) <= .2 + 1e-9);
    banked = Math.max(banked, Math.abs(pose.roll));
    assert.ok(pose.position[1] <= height + 1e-6);
    height = pose.position[1];
  }
  assert.ok(banked > .05);
});

test('the title fades in, holds and fades out before the landing', () => {
  assert.equal(titleOpacity(0, 8), 0);
  assert.equal(titleOpacity(3, 8), 1);
  assert.equal(titleOpacity(8, 8), 0);
});

test('the glare fades past the screen edges and vanishes behind the camera', () => {
  assert.equal(screenFade(0, 0, true), 1);
  assert.equal(screenFade(.8, -.5, true), 1);
  assert.ok(screenFade(1.2, 0, true) > 0 && screenFade(1.2, 0, true) < 1);
  assert.equal(screenFade(1.6, 0, true), 0);
  assert.equal(screenFade(0, 0, false), 0);
});
