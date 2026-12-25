import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, Color, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three';
import { sky } from '../simulation/sky.js';
import { screenFade, smootherstep } from './introPath.js';

// One full-screen additive pass, in display space after tone mapping: a soft halo round the
// sun's projected position, a faint horizontal streak, a few lens ghosts mirrored through
// the centre and a warm veil over the frame when looking into the light. No render targets.
const vertexShader = `
  varying vec2 vNdc;
  void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

const fragmentShader = `
  uniform vec2 sun;
  uniform float aspect, strength;
  uniform vec3 tint;
  varying vec2 vNdc;
  float disc(vec2 p, vec2 c, float r) {
    float d = length((p - c) * vec2(aspect, 1.));
    return smoothstep(r, r * .55, d);
  }
  void main() {
    vec2 d = (vNdc - sun) * vec2(aspect, 1.);
    float r = length(d);
    float halo = .3 * exp(-r * 2.6) + .42 * exp(-r * 9.) + .85 * exp(-r * 38.);
    float streak = .2 * exp(-abs(d.y) * 70.) * exp(-abs(d.x) * 2.2);
    float ring = .035 * exp(-pow((r - .62) * 11., 2.));
    vec3 light = tint * (halo + streak) + mix(tint, vec3(.55, .8, 1.), .5) * ring;
    // Ghosts sit on the line from the sun through the centre of the lens.
    vec3 ghosts = vec3(.0);
    ghosts += vec3(.32, .55, .42) * disc(vNdc, -sun * .45, .055) * .1;
    ghosts += vec3(.6, .45, .25) * disc(vNdc, -sun * .8, .11) * .07;
    ghosts += vec3(.35, .45, .75) * disc(vNdc, -sun * 1.25, .2) * .05;
    vec3 veil = tint * .05;
    gl_FragColor = vec4((light + ghosts * smoothstep(.1, .5, length(sun)) * 1.6 + veil) * strength, 1.);
  }`;

const toSun = new Vector3(), view = new Vector3(), probe = new Vector3(), side = new Vector3(), lift = new Vector3();
const up = new Vector3(0, 1, 0);

// Is the sun ray from `origin` blocked by the hills or (near the walker) a building?
function blocked(origin, direction, terrain, spatial) {
  const { minX, maxX, minZ, maxZ } = terrain;
  for (let distance = 3; distance < 26000; distance *= 1.28) {
    const x = origin.x + direction.x * distance, z = origin.z + direction.z * distance;
    if (x < minX || x > maxX || z < minZ || z > maxZ) return false;
    const y = origin.y + direction.y * distance;
    const ground = terrain.heightAt(x, z);
    if (ground > y) return true;
    if (distance < 260 && y - ground < 60) {
      const building = spatial?.buildingAt?.(x, z);
      if (building && ground + (building.height ?? 6) > y && ground + (building.minHeight ?? 0) < y) return true;
    }
  }
  return false;
}

export function SunGlare({ light, terrain, spatial, player }) {
  const mesh = useRef(null);
  const size = useThree(state => state.size);
  const parts = useMemo(() => {
    const geometry = new PlaneGeometry(2, 2);
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
      blending: AdditiveBlending, toneMapped: false, fog: false,
      uniforms: { sun: { value: new Vector2() }, aspect: { value: 1 }, strength: { value: 0 }, tint: { value: new Color() } },
    });
    return { geometry, material, seen: 0, clock: 0 };
  }, []);
  useEffect(() => () => { parts.geometry.dispose(); parts.material.dispose(); }, [parts]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, .1);
    const u = parts.material.uniforms;
    toSun.copy(light.direction).normalize();
    camera.getWorldDirection(view);
    const inFront = view.dot(toSun) > .05;
    probe.copy(toSun).multiplyScalar(1000).add(camera.position).project(camera);
    const onScreen = screenFade(probe.x, probe.y, inFront);
    const clear = 1 - smootherstep((sky.rain - .05) / .4);
    // Sample a few rays across the disc so the glare fades as the sun slips behind a ridge.
    parts.clock += dt;
    if (onScreen > 0 && clear > 0 && !light.night && parts.clock > .05) {
      parts.clock = 0;
      side.crossVectors(toSun, up).normalize().multiplyScalar(.012);
      lift.crossVectors(side, toSun).normalize().multiplyScalar(.012);
      let open = 0;
      for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        probe.copy(toSun).addScaledVector(side, a).addScaledVector(lift, b).normalize();
        if (!blocked(camera.position, probe, terrain, spatial)) open++;
      }
      parts.open = open / 5;
    }
    const aboard = player?.current?.kind === 'Microbus' ? .4 : 1;
    const target = light.night ? 0 : onScreen * clear * (parts.open ?? 1) * aboard;
    parts.seen += (target - parts.seen) * (1 - Math.exp(-dt * 7));
    const strength = parts.seen * (.75 + .25 * smootherstep(1 - (light.direction.y - .05) / .5));
    mesh.current.visible = strength > .004;
    if (!mesh.current.visible) return;
    probe.copy(toSun).multiplyScalar(1000).add(camera.position).project(camera);
    u.sun.value.set(probe.x, probe.y);
    u.aspect.value = size.width / Math.max(1, size.height);
    u.strength.value = strength;
    u.tint.value.copy(light.sunlight).lerp(white, .25);
  });

  return <mesh ref={mesh} geometry={parts.geometry} material={parts.material} frustumCulled={false} renderOrder={1000} visible={false} />;
}

const white = new Color(1, 1, 1);
