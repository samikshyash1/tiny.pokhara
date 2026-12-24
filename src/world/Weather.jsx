import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, InstancedBufferAttribute,
  InstancedBufferGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { northernTerrain } from '../geo/terrain.js';
import { sky } from '../simulation/sky.js';
import { Atmosphere } from './Atmosphere.jsx';
import { blendLighting, lighting, lightning, rainFog } from './lighting.js';
import { terrainGeometry, terrainHaze } from './terrainGeometry.js';

export function Mountains() {
  const [mesh,setMesh]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    let geometry;
    northernTerrain(controller.signal).then(grid=>{
      if(controller.signal.aborted) return;
      geometry = terrainGeometry(grid, true);
      setMesh(geometry);
    }).catch(error=>{if(!controller.signal.aborted) console.warn('Skyline unavailable',error);});
    return ()=>{controller.abort();geometry?.dispose();};
  },[]);
  return mesh && <mesh geometry={mesh}><meshStandardMaterial vertexColors flatShading roughness={1} onBeforeCompile={terrainHaze}/></mesh>;
}

const hashGlsl = `
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }`;

// Motion-blurred streaks in a world-anchored box that wraps around the camera. Each streak is
// widened in screen space, so distant drops stay a hairline (fainter) instead of shimmering away.
const streakVertex = `
  uniform float drop, exposure, amount, width;
  uniform vec3 eye, box, travel, wind;
  uniform vec2 halfSize;
  attribute vec4 seed;
  varying float vAlpha;
  varying vec2 vCoord;
  void main() {
    vCoord = position.xy;
    float pace = .78 + .44 * fract(seed.w * 97.13 + seed.x * 3.7);
    vec3 velocity = wind + vec3(0., -9. * pace, 0.);
    vec3 p = seed.xyz * box + travel + vec3(0., -drop * pace, 0.);
    p = eye - box * .5 + mod(p - eye + box * .5, box);
    mat4 toClip = projectionMatrix * viewMatrix;
    vec4 a = toClip * vec4(p, 1.), b = toClip * vec4(p - velocity * exposure, 1.);
    if (seed.w > amount || a.w < .3 || b.w < .3) { gl_Position = vec4(0., 0., 2., 1.); return; }
    vec2 along = (b.xy / b.w - a.xy / a.w) * halfSize;
    float span = length(along);
    vec2 dir = span > .001 ? along / span : vec2(0., 1.);
    vec4 c = mix(a, b, position.y);
    float px = width * halfSize.y * projectionMatrix[1][1] / c.w;
    float drawn = max(px, 1.);
    c.xy += vec2(-dir.y, dir.x) * position.x * drawn * .5 / halfSize * c.w;
    gl_Position = c;
    float reach = length(p - eye) / (box.x * .5);
    vAlpha = sqrt(min(1., px / drawn)) * smoothstep(.6, 1.8, length(p - eye)) * (1. - smoothstep(.55, 1., reach))
      * (.55 + .45 * fract(seed.w * 41.3)) * (.5 + .5 * smoothstep(1.5, 7., length(p - eye)));
  }`;

const streakFragment = `
  uniform vec3 tint;
  uniform float opacity;
  varying float vAlpha;
  varying vec2 vCoord;
  void main() {
    float shape = (1. - vCoord.x * vCoord.x) * smoothstep(0., .2, vCoord.y) * (1. - smoothstep(.5, 1., vCoord.y));
    gl_FragColor = vec4(tint, vAlpha * shape * opacity);
    #include <colorspace_fragment>
  }`;

// Splashes: an expanding ring on the ground plus a little crown of droplets, respawning at new
// spots each cycle. The ground near the camera is treated as a plane fitted to the terrain.
const splashVertex = `
  ${hashGlsl}
  uniform float time, amount, area;
  uniform vec3 centre, ground;
  attribute vec4 seed;
  attribute float part;
  varying vec2 vCoord;
  varying float vLife, vPart, vFade;
  void main() {
    float clock = time / (.42 + .36 * seed.w) + seed.z * 7.;
    float life = fract(clock), cycle = floor(clock);
    vec2 spot = (seed.xy + .37 * vec2(hash(seed.xy * 91. + cycle * .731), hash(seed.yx * 53. + cycle * .413))) * area;
    vec2 rel = mod(spot - centre.xz + area * .5, area) - area * .5;
    vFade = 1. - smoothstep(area * .3, area * .5, length(rel));
    if (hash(seed.zw * 77. + cycle * 1.91) > amount || vFade <= 0.) { gl_Position = vec4(0., 0., 2., 1.); return; }
    vec3 base = vec3(centre.x + rel.x, ground.x + dot(ground.yz, rel) + .15, centre.z + rel.y);
    vec3 p;
    if (part < .5) {
      float radius = .02 + .1 * sqrt(life);
      p = base + vec3(position.x, 0., position.y) * radius;
    } else {
      vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
      p = base + right * position.x * .06 + vec3(0., (position.y * .5 + .5) * .085, 0.);
    }
    vCoord = position.xy;
    vLife = life;
    vPart = part;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;

const splashFragment = `
  uniform vec3 tint;
  uniform float opacity;
  varying vec2 vCoord;
  varying float vLife, vPart, vFade;
  void main() {
    float alpha;
    if (vPart < .5) {
      float d = length(vCoord);
      alpha = smoothstep(.7, .9, d) * (1. - smoothstep(.92, 1., d)) * pow(1. - vLife, 2.4) * .7;
    } else {
      float rise = vLife / .28;
      if (rise > 1.) discard;
      vec2 q = vCoord;
      alpha = 0.;
      for (int i = 0; i < 3; i++) {
        float side = float(i) - 1.;
        vec2 c = vec2(side * .55 * sqrt(rise), -1. + (1.9 - abs(side) * .9) * sin(rise * 3.1416) );
        alpha = max(alpha, 1. - smoothstep(.05, .13, distance(q, c)));
      }
      alpha *= 1.3 - rise;
    }
    gl_FragColor = vec4(tint, alpha * vFade * opacity);
    #include <colorspace_fragment>
  }`;

// Soft cylindrical veils of rain at a few distances, so a downpour greys the street ends out.
const curtainVertex = `
  attribute float shell;
  varying vec3 vLocal;
  varying float vShell;
  void main() {
    vLocal = position;
    vShell = shell;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const curtainFragment = `
  ${hashGlsl}
  uniform vec3 tint;
  uniform float amount, drop, time;
  varying vec3 vLocal;
  varying float vShell;
  float ring(vec2 p, float period) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    float a = mod(i.x, period), b = mod(i.x + 1., period);
    return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x), mix(hash(vec2(a, i.y + 1.)), hash(vec2(b, i.y + 1.)), f.x), f.y);
  }
  void main() {
    float around = atan(vLocal.z, vLocal.x) / 6.2832 + .5;
    float fine = 240. + vShell * 160.;
    float streaks = ring(vec2(around * fine, vLocal.y * 9. + drop * (.11 + vShell * .03)), fine);
    float sheets = ring(vec2(around * 14., time * .05 + vShell * 3.), 14.);
    float body = smoothstep(.0, .05, vLocal.y) * (1. - smoothstep(.45, 1., vLocal.y));
    float alpha = amount * amount * body * (.05 + .2 * sheets) * (.45 + .75 * streaks) * (.6 + vShell * .3);
    gl_FragColor = vec4(tint, alpha);
    #include <colorspace_fragment>
  }`;

function streakGeometry(count) {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  const seeds = new Float32Array(count * 4).map(Math.random);
  geometry.setAttribute('seed', new InstancedBufferAttribute(seeds, 4));
  geometry.instanceCount = count;
  return geometry;
}

function splashGeometry(count) {
  const geometry = new InstancedBufferGeometry();
  const corners = [-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0];
  geometry.setAttribute('position', new Float32BufferAttribute([...corners, ...corners], 3));
  geometry.setAttribute('part', new Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1));
  geometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(count * 4).map(Math.random), 4));
  geometry.instanceCount = count;
  return geometry;
}

function curtainGeometry(radii, segments = 40) {
  const positions = [], shells = [], index = [];
  radii.forEach((radius, shell) => {
    const start = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const angle = i / segments * Math.PI * 2;
      for (const y of [0, 1]) {
        positions.push(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        shells.push(shell);
      }
      if (i < segments) {
        const a = start + i * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('shell', new Float32BufferAttribute(shells, 1));
  geometry.setIndex(index);
  return geometry;
}

const shader = (vertexShader, fragmentShader, uniforms, extra) => new ShaderMaterial({
  vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, ...extra,
});

export function Rain({ weather, light, terrain }) {
  const streaks = useRef(null), splashes = useRef(null), veils = useRef(null);
  const count = useMemo(() => globalThis.matchMedia?.('(pointer: coarse)').matches ? 7000 : 14000, []);
  const state = useMemo(() => ({ drop: 0, travel: new Vector3(), wind: new Vector3(), tint: new Color(),
    look: new Vector3(), centre: new Vector3(), halfSize: new Vector2() }), []);
  const parts = useMemo(() => {
    const common = () => ({ tint: { value: state.tint }, amount: { value: 0 }, drop: { value: 0 } });
    return {
      streaks: [streakGeometry(count), shader(streakVertex, streakFragment, { ...common(), opacity: { value: .5 },
        exposure: { value: .055 }, width: { value: .008 }, eye: { value: new Vector3() }, box: { value: new Vector3() },
        travel: { value: state.travel }, wind: { value: state.wind }, halfSize: { value: state.halfSize } }, { side: DoubleSide })],
      splashes: [splashGeometry(Math.round(count / 16)), shader(splashVertex, splashFragment, { ...common(),
        opacity: { value: .55 }, time: { value: 0 }, area: { value: 22 }, centre: { value: state.centre },
        ground: { value: new Vector3() } }, { polygonOffset: true, polygonOffsetFactor: -2, side: DoubleSide })],
      veils: [curtainGeometry([22, 60, 150]), shader(curtainVertex, curtainFragment, { ...common(), time: { value: 0 } },
        { side: DoubleSide })],
    };
  }, [count, state]);
  useEffect(() => () => Object.values(parts).forEach(([geometry, material]) => { geometry.dispose(); material.dispose(); }), [parts]);

  useFrame(({ camera, clock, gl }, delta) => {
    const dt = Math.min(delta, .1), rain = weather.rain, time = clock.elapsedTime % 600;
    const visible = rain > .002;
    streaks.current.visible = splashes.current.visible = veils.current.visible = visible;
    if (!visible) return;
    const { x, z } = camera.position;
    const altitude = Math.max(0, camera.position.y - terrain.heightAt(x, z));
    // Gusts swing the slant; downpours blow harder.
    const gust = .62 + .38 * (Math.sin(time * .41) * .5 + Math.sin(time * 1.27 + 1) * .3 + Math.sin(time * 3.1) * .2);
    const heading = 2.2 + .5 * Math.sin(time * .017);
    const speed = (.7 + 2.9 * rain) * gust;
    state.wind.set(Math.cos(heading) * speed, 0, Math.sin(heading) * speed);
    state.travel.addScaledVector(state.wind, dt);
    state.drop = (state.drop + dt * 9) % 4000;
    state.tint.copy(light.horizon).lerp(white, light.night ? .18 : .45)
      .multiplyScalar(light.night ? .85 : 1).addScalar(weather.flash * .8);
    gl.getDrawingBufferSize(state.halfSize).multiplyScalar(.5);

    const scale = altitude > 450 ? 14 : altitude > 70 ? 4 : 1;
    const u = parts.streaks[1].uniforms;
    u.amount.value = Math.min(1, rain * 1.08);
    u.drop.value = state.drop;
    u.eye.value.copy(camera.position);
    u.box.value.set(38, 24, 38).multiplyScalar(scale);
    u.width.value = .008 * Math.sqrt(scale);
    u.opacity.value = (.5 + .35 * rain) * (1 - .55 * Math.min(1, altitude / 2500));

    const s = parts.splashes[1].uniforms;
    splashes.current.visible = altitude < 60;
    camera.getWorldDirection(state.look);
    state.centre.set(x + state.look.x * 7, 0, z + state.look.z * 7);
    const h = terrain.heightAt(state.centre.x, state.centre.z);
    s.ground.value.set(h, (terrain.heightAt(state.centre.x + 3, state.centre.z) - terrain.heightAt(state.centre.x - 3, state.centre.z)) / 6,
      (terrain.heightAt(state.centre.x, state.centre.z + 3) - terrain.heightAt(state.centre.x, state.centre.z - 3)) / 6);
    s.amount.value = Math.min(1, rain * 1.15);
    s.time.value = time;

    const v = parts.veils[1].uniforms;
    const reach = Math.max(1, altitude / 30);
    veils.current.position.set(x, Math.min(camera.position.y - 12, terrain.heightAt(x, z) - 6), z);
    veils.current.scale.set(reach, 90 * reach, reach);
    v.amount.value = rain;
    v.drop.value = state.drop;
    v.time.value = time;
  });

  return <>
    <mesh ref={veils} geometry={parts.veils[0]} material={parts.veils[1]} frustumCulled={false} renderOrder={1} />
    <mesh ref={splashes} geometry={parts.splashes[0]} material={parts.splashes[1]} frustumCulled={false} renderOrder={2} />
    <mesh ref={streaks} geometry={parts.streaks[0]} material={parts.streaks[1]} frustumCulled={false} renderOrder={3} />
  </>;
}

const white = new Color(1, 1, 1), lakeDry = new Color('#178794'), lakeWet = new Color('#2d6d74');

// Everything weather-driven follows the eased `sky.rain` each frame: sky, fog, lights, the lake,
// wet streets, the rain itself and lightning (which tells the audio when thunder should arrive).
export function Weather({ hour, light, terrain, roads, water, hemisphere, sun, active }) {
  const invalidate = useThree(state => state.invalidate);
  const storm = useMemo(() => lighting(hour, 1), [hour]);
  const live = useMemo(() => lighting(12, 0), []);
  const weather = useMemo(() => ({ rain: 0, flash: 0, wetness: 0, bolt: {} }), []);
  const fog = useRef(null), background = useRef(null);
  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, .5), rain = sky.rain;
    weather.rain = rain;
    blendLighting(live, light, storm, Math.min(1, rain * 1.15));
    const strike = lightning(weather.bolt, rain, dt);
    if (strike) window.dispatchEvent(new window.CustomEvent('lightning', { detail: { delay: strike.delay, power: strike.power } }));
    const flash = weather.flash = weather.bolt.flash;
    weather.wetness = rain > weather.wetness ? weather.wetness + (rain - weather.wetness) * Math.min(1, dt / 5)
      : Math.max(0, weather.wetness - dt / 150);

    const { x, z } = camera.position;
    const [near, far] = rainFog(rain, camera.position.y - terrain.heightAt(x, z));
    fog.current.near = near;
    fog.current.far = far;
    fog.current.color.copy(live.horizon).addScalar(flash * .35);
    background.current.copy(fog.current.color);
    if (hemisphere.current) {
      hemisphere.current.color.copy(live.ambient);
      hemisphere.current.intensity = live.fill + flash * 2.6;
    }
    if (sun.current) {
      sun.current.color.copy(live.sunlight);
      sun.current.intensity = live.strength;
    }
    const time = clock.elapsedTime % 600;
    water.userData.sky.value.copy(live.horizon);
    water.userData.rain.value = rain;
    water.userData.time.value = time;
    water.normalScale.setScalar(.32 + .3 * rain);
    water.roughness = .34 + .18 * rain;
    water.color.lerpColors(lakeDry, lakeWet, rain);
    const wetness = Math.min(1, weather.wetness * 1.6);
    if (roads.userData.wetness) {
      roads.userData.wetness.value = wetness;
      roads.userData.rain.value = rain;
      roads.userData.time.value = time;
      roads.userData.sky.value.copy(live.horizon);
    }
    if (rain > .001 || weather.wetness > .001 || flash > .001) invalidate();
  });
  return <>
    <color ref={background} attach="background" args={['#c3eaff']} />
    <fog ref={fog} attach="fog" args={['#c3eaff', 180, 85000]} />
    <Atmosphere light={live} weather={weather} active={active} />
    <Rain weather={weather} light={live} terrain={terrain} />
  </>;
}

