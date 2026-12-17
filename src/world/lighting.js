import { Color, MathUtils, Vector3 } from 'three';

import { isNight } from '../weather.js';

export function lighting(hour, rain) {
  const angle = (hour - 6) * Math.PI / 12;
  const height = Math.sin(angle);
  const night = isNight(hour);
  const daylight = MathUtils.smoothstep(height, -.17, .08);
  const noon = MathUtils.smoothstep(height, .1, .55);
  const palette = (dark, dawn, day, storm) => new Color(dark)
    .lerp(new Color(dawn), daylight).lerp(new Color(day), noon)
    .lerp(new Color(storm), rain ? .9 * daylight : 0);
  return {
    night,
    direction: new Vector3(Math.cos(angle), Math.max(.05, height), .36).normalize(),
    horizon: palette('#435580', '#ffbc89', '#c3eaff', '#b0bfcb'),
    zenith: palette('#060e29', '#3779bd', '#096acd', '#556f8f'),
    cloud: palette('#344363', '#ffdfb3', '#ffffff', '#9faeba'),
    sunlight: palette('#9dc6ff', '#ffb477', '#fff3dc', '#dfedff'),
    ambient: palette('#879ee0', '#ffede5', '#e0f4ff', '#d5e0f2'),
    strength: (.55 + daylight * (1.85 + .55 * noon)) * (rain ? .32 : 1),
    fill: .65 + daylight * 1.08,
  };
}
