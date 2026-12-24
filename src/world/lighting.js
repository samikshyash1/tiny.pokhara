import { Color, MathUtils, Vector3 } from 'three';

import { isNight } from '../weather.js';

// `rain` is the live shower intensity (0 dry … 1 downpour); booleans still work.
export function lighting(hour, rain = 0) {
  const wet = Math.min(1, Math.max(0, Number(rain)));
  const angle = (hour - 6) * Math.PI / 12;
  const height = Math.sin(angle);
  const night = isNight(hour);
  const daylight = MathUtils.smoothstep(height, -.17, .08);
  const noon = MathUtils.smoothstep(height, .1, .55);
  // Overcast flattens the palette towards slate grey; at night the cloud deck hides the stars.
  const palette = (dark, dawn, day, storm, nightStorm) => new Color(dark)
    .lerp(new Color(dawn), daylight).lerp(new Color(day), noon)
    .lerp(new Color(nightStorm).lerp(new Color(storm), daylight), wet * (.45 + .5 * daylight));
  return {
    night,
    direction: new Vector3(Math.cos(angle), Math.max(.05, height), .36).normalize(),
    horizon: palette('#435580', '#ffbc89', '#c3eaff', '#9eabb6', '#2f3644'),
    zenith: palette('#060e29', '#3779bd', '#096acd', '#4d5d70', '#141a26'),
    cloud: palette('#344363', '#ffdfb3', '#ffffff', '#8b98a4', '#3a4152'),
    sunlight: palette('#9dc6ff', '#ffb477', '#fff3dc', '#dfe9f6', '#8aa0c4'),
    ambient: palette('#879ee0', '#ffede5', '#e0f4ff', '#d2dbe6', '#7d8cb8'),
    strength: (.55 + daylight * (1.85 + .55 * noon)) * (1 - .72 * wet),
    fill: (.65 + daylight * 1.08) * (1 - .1 * wet),
  };
}

// Blend a dry and a downpour palette in place, so lights and fog follow the eased rain each frame.
export function blendLighting(out, dry, storm, t) {
  for (const key of ['horizon', 'zenith', 'cloud', 'sunlight', 'ambient']) out[key].lerpColors(dry[key], storm[key], t);
  out.direction.copy(dry.direction);
  out.night = dry.night;
  out.strength = MathUtils.lerp(dry.strength, storm.strength, t);
  out.fill = MathUtils.lerp(dry.fill, storm.fill, t);
  return out;
}

// Downpours thin the view to a few kilometres; drizzle only softens the distance.
export function rainFog(t, altitude = 0) {
  const haze = Math.sqrt(Math.max(0, Math.min(1, t)));
  return [MathUtils.lerp(180, 40, haze), 85000 * Math.pow(2600 / 85000, haze) * (1 + Math.max(0, altitude) / 900)];
}

// Rare strikes only during heavy rain, each a quick two or three pulse flicker. Returns a strike
// (with the thunder delay for the audio) on the frame it flashes; `state.flash` is the brightness.
export function lightning(state, rain, dt, random = Math.random) {
  state.wait ??= 6 + random() * 18;
  state.age = (state.age ?? Infinity) + dt;
  let strike = null;
  if (rain > .75 && (state.wait -= dt) <= 0) {
    const distance = 110 + random() * 1900;
    const power = MathUtils.clamp(1.25 - distance / 2300, .35, 1);
    const pulses = [[0, power], [.07 + random() * .06, power * (.45 + random() * .4)]];
    if (random() < .6) pulses.push([.22 + random() * .2, power * (.5 + random() * .5)]);
    Object.assign(state, { wait: 15 + random() * 45, age: 0, pulses });
    strike = { delay: distance / 343, distance, power };
  }
  state.flash = 0;
  for (const [start, peak] of state.pulses ?? []) {
    if (state.age >= start) state.flash = Math.max(state.flash, peak * Math.exp(-(state.age - start) * 16));
  }
  return strike;
}
