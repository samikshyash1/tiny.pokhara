// Pure helpers for the opening drone flight and the sun glare. Angles follow the world's
// heading convention: yaw = atan2(dx, dz), so 0 faces south (+Z) and PI faces north (-Z).

const clamp01 = t => Math.min(1, Math.max(0, t));

// Zero velocity and acceleration at both ends: a drone that eases off the hover and settles.
export function smootherstep(t) {
  t = clamp01(t);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeInOutCubic(t) {
  t = clamp01(t);
  return t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

export function bezier(a, b, c, d, t) {
  const u = 1 - t;
  return a.map((_, i) => u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i]);
}

export function angleDelta(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

const NORTH = Math.PI;

// Turn from `from` to `to`, going the long way round when that sweeps past the Himalaya to the
// north and costs less than ~80 degrees extra; otherwise take the short way.
export function sweep(from, to, via = NORTH) {
  const short = angleDelta(from, to);
  const long = short - Math.sign(short || 1) * Math.PI * 2;
  const passes = arc => {
    const mid = angleDelta(from, via);
    const reach = Math.sign(mid) === Math.sign(arc) ? Math.abs(mid) : Math.PI * 2 - Math.abs(mid);
    return reach <= Math.abs(arc);
  };
  if (passes(short)) return short;
  return passes(long) && Math.abs(long) - Math.abs(short) < 1.4 ? long : short;
}

// The opening hover: into a low morning sun rising over the valley, with Lakeside ahead, or
// north towards Machhapuchhre and the Annapurnas. An evening sun sets over the western edge of
// the mapped terrain, so then the drone faces the peaks in the late light instead. It hangs
// back from the focus so Lakeside sits ahead and below.
export function openingShot(focus, sun, night, heightAt, { back = 1250, height = 520 } = {}) {
  const [sx, sy, sz] = sun;
  const elevation = Math.asin(sy / Math.hypot(sx, sy, sz));
  let yaw = NORTH, pitch = -.1;
  const towardSun = !night && elevation < .55 && sx > .15;
  if (towardSun) {
    const sunYaw = Math.atan2(sx, sz);
    // Keep the disc a little off-centre, on the side of the mountains.
    yaw = sunYaw + Math.max(-.3, Math.min(.3, angleDelta(sunYaw, NORTH)));
    pitch = Math.max(-.2, Math.min(-.05, elevation - .44));
  }
  const x = focus[0] - Math.sin(yaw) * back, z = focus[1] - Math.cos(yaw) * back;
  const y = Math.max(heightAt(...focus) + height, heightAt(x, z) + height * .55);
  return { position: [x, y, z], yaw, pitch, towardSun };
}

// Pose along the flight at progress t (0..1) from `start` to `end` ({position, yaw, pitch}).
// The path glides forward from the hover, then drops in behind the walker. The view turns
// (via the mountains when cheap), dips over the rooftops and banks into the turn.
export function flightPose(t, start, end, { fov = [58, 43] } = {}) {
  t = clamp01(t);
  const s = easeInOutCubic(t);
  const f0 = [Math.sin(start.yaw), 0, Math.cos(start.yaw)];
  const f1 = [Math.sin(end.yaw), 0, Math.cos(end.yaw)];
  const drop = start.position[1] - end.position[1];
  const p1 = start.position.map((v, i) => v + f0[i] * 620 - (i === 1 ? drop * .12 : 0));
  const p2 = end.position.map((v, i) => v - f1[i] * 95 + (i === 1 ? 48 : 0));
  const position = bezier(start.position, p1, p2, end.position, s);
  const turn = sweep(start.yaw, end.yaw);
  const turning = u => smootherstep((u - .06) / .86);
  const yaw = start.yaw + turn * turning(t);
  const e = .004;
  const rate = turn * (turning(t + e) - turning(t - e)) / (2 * e);
  const roll = Math.max(-.2, Math.min(.2, .028 * rate));
  const pitch = start.pitch + (end.pitch - start.pitch) * smootherstep(t) - .2 * Math.sin(Math.PI * t) ** 2;
  return {
    position, yaw, pitch, roll,
    fov: fov[0] + (fov[1] - fov[0]) * smootherstep((t - .4) / .6),
  };
}

// Opacity of the title card over the flight's clock (seconds).
export function titleOpacity(seconds, duration) {
  const fadeIn = smootherstep((seconds - .5) / 1.1);
  const fadeOut = 1 - smootherstep((seconds - duration * .62) / 1.2);
  return Math.min(fadeIn, fadeOut);
}

// How much of a glare to draw for a sun at normalised device coordinates: full on screen,
// fading out past the edges, nothing behind the camera.
export function screenFade(x, y, inFront) {
  if (!inFront) return 0;
  const edge = Math.max(Math.abs(x), Math.abs(y));
  return 1 - smootherstep((edge - .9) / .55);
}
