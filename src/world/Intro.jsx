import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Euler, Quaternion, Vector3 } from 'three';
import { openingFocus } from '../geo/config.js';
import { project } from '../geo/projection.js';
import { easeInOutCubic, flightPose, openingShot, smootherstep, titleOpacity } from './introPath.js';

// The drone flight plays once per page load, on the first entry into the city on foot.
let played = false;

const FLIGHT = 8.4, BUS_FLIGHT = 7, SKIP = 1.05;
const forward = new Vector3(), euler = new Euler(0, 0, 0, 'YXZ'), quaternion = new Quaternion();

function titleCard(host) {
  const card = document.createElement('div');
  card.setAttribute('aria-hidden', 'true');
  Object.assign(card.style, {
    position: 'absolute', inset: '0', pointerEvents: 'none', opacity: '0', zIndex: '2',
    display: 'flex', flexDirection: 'column', alignItems: 'center', color: '#fffaf0',
    fontFamily: 'system-ui, sans-serif', textShadow: '0 2px 18px rgba(20,24,38,.55), 0 1px 3px rgba(20,24,38,.6)',
  });
  card.innerHTML = `
    <div style="margin-top:15vh;display:flex;flex-direction:column;align-items:center;gap:.55rem;text-align:center;padding:0 1rem">
      <div style="font-size:.72rem;letter-spacing:.42em;text-transform:uppercase;opacity:.85">Gandaki · Nepal</div>
      <div style="font-size:clamp(2.3rem,7vw,4.6rem);font-weight:250;letter-spacing:.16em;line-height:1">Pokhara <span style="opacity:.75;font-weight:300">·</span> पोखरा</div>
      <div style="width:min(14rem,40vw);height:1px;background:linear-gradient(90deg,transparent,rgba(255,250,240,.85),transparent)"></div>
      <div style="font-size:clamp(.85rem,2.2vw,1.05rem);letter-spacing:.08em;opacity:.92">Phewa Lake · Lakeside · beneath Machhapuchhre</div>
      <div style="margin-top:1.4rem;font-size:.7rem;letter-spacing:.14em;opacity:.62">Click, tap or press any key to skip</div>
    </div>`;
  host.appendChild(card);
  return card;
}

// <html data-intro="playing"> and a `city-intro` event let the interface step aside while it flies.
function announce(playing) {
  if (playing) document.documentElement.dataset.intro = 'playing';
  else delete document.documentElement.dataset.intro;
  window.dispatchEvent(new window.CustomEvent('city-intro', { detail: { playing } }));
}

const record = camera => ({ position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, near: camera.near });

// Lowest safe height over (x, z): the ground, or the tallest roof around it, plus headroom.
function rooftops(x, z, terrain, spatial) {
  let top = -Infinity;
  for (const [u, v] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]) {
    const ground = terrain.heightAt(x + u, z + v);
    const building = spatial?.buildingAt?.(x + u, z + v);
    top = Math.max(top, ground + (building ? building.height ?? 8 : 0) + 7);
  }
  return top;
}

function aim(target, pose) {
  euler.set(pose.pitch, pose.yaw + Math.PI, pose.roll ?? 0, 'YXZ');
  return target.setFromEuler(euler);
}

// Mounted right after <Traversal>, so its frame callback runs after the walking (or microbus)
// camera has been placed. It notes that pose, flies the aerial path blended into it, and a
// negative-priority callback puts the walker's pose back before Traversal lerps from it again.
export function Intro({ mode, player, terrain, spatial, light }) {
  const camera = useThree(state => state.camera);
  const canvas = useThree(state => state.gl.domElement);
  // Decided once, on the first mount: a shared view opening in Explore never plays it later.
  const [active] = useState(() => {
    const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const go = !played && mode === 'Walk' && !reduced;
    played = true;
    return go;
  });
  const flight = useRef(null);
  const card = useRef(null);

  useEffect(() => {
    if (!active) return;
    flight.current = { phase: 'hold', clock: 0, hold: 0, shot: null, start: null, from: null, duration: FLIGHT,
      saved: null, overridden: false, opacity: -1, lift: 0 };
    card.current = titleCard(canvas.parentNode);
    announce(true);
    const state = flight.current;
    const skip = () => {
      if (state.phase === 'hold' || state.phase === 'fly') { state.phase = 'skip'; state.clock = 0; }
    };
    const key = event => {
      if (state.phase === 'skip' || state.phase === 'done') return;
      skip();
      if (event.metaKey || event.ctrlKey || event.altKey || event.key === 'Tab' ||
        event.target.closest?.('input, select, textarea, [contenteditable]')) return;
      // The key that skips should not also start walking, toggle the view or board the bus.
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const press = event => {
      if (state.phase === 'skip' || state.phase === 'done') return;
      skip();
      // A tap on the map only skips; it should not also grab the pointer for mouse-look.
      if (event.target === canvas) event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, true);
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('wheel', skip, { passive: true });
    return () => {
      window.removeEventListener('keydown', key, true);
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('wheel', skip);
      if (state.phase !== 'done') announce(false);
      state.phase = 'done';
      card.current?.remove();
      card.current = null;
    };
  }, [active, canvas]);

  // Before everyone else: hand the walker's own camera back for this frame.
  useFrame(() => {
    const state = flight.current;
    if (!state?.overridden) return;
    const saved = state.saved;
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.near = saved.near;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    state.overridden = false;
  }, -1);

  useFrame((_, delta) => {
    const state = flight.current;
    if (!state || state.phase === 'done') return;
    const dt = Math.min(delta, .1);
    const finish = () => {
      state.phase = 'done';
      card.current?.remove();
      card.current = null;
      announce(false);
    };
    if (mode !== 'Walk') return finish();
    const saved = state.saved = record(camera);
    forward.set(0, 0, -1).applyQuaternion(saved.quaternion);
    const end = { position: saved.position.toArray(), yaw: Math.atan2(forward.x, forward.z),
      pitch: Math.asin(Math.max(-1, Math.min(1, forward.y))) };

    let position, orientation, fov;
    if (state.phase === 'hold') {
      // Hover over the lake until the walker (or the microbus) has a place in the streets.
      state.hold += dt;
      const sun = light.direction;
      // Framed from the light at take-off, so a later change of hour does not restart the shot.
      const shot = state.shot ??= openingShot(project(openingFocus), [sun.x, sun.y, sun.z], light.night, terrain.heightAt);
      const drift = Math.min(state.hold, 12) * 3;
      state.start = { ...shot, position: [shot.position[0] + Math.sin(shot.yaw) * drift, shot.position[1],
        shot.position[2] + Math.cos(shot.yaw) * drift] };
      if (player.current && state.hold > .35) {
        state.phase = 'fly';
        state.clock = 0;
        const bus = player.current.shuttle;
        state.duration = bus && !['waiting', 'arrived'].includes(bus.state) ? BUS_FLIGHT : FLIGHT;
      }
      position = state.start.position;
      orientation = aim(quaternion, state.start);
      fov = 58;
    }
    if (state.phase === 'fly') {
      state.clock += dt;
      const t = state.clock / state.duration;
      const pose = flightPose(t, state.start, end, { fov: [58, saved.fov] });
      position = pose.position;
      // Skim over the rooftops rather than through them, looking a moment ahead along the path,
      // and let go just before touching down in the street.
      let needed = 0;
      for (const ahead of [0, .025, .05]) {
        const [x, y, z] = ahead ? flightPose(t + ahead, state.start, end).position : position;
        needed = Math.max(needed, rooftops(x, z, terrain, spatial) - y);
      }
      state.lift += (needed - state.lift) * (1 - Math.exp(-dt * (needed > state.lift ? 9 : 2.5)));
      position[1] += Math.max(0, state.lift) * (1 - smootherstep((t - .84) / .12));
      orientation = aim(quaternion, pose).slerp(saved.quaternion, smootherstep((t - .88) / .12));
      fov = pose.fov;
      if (t >= 1) return finish();
    }
    if (state.phase === 'skip') {
      // Leave from wherever the drone was last drawn (the camera now holds the walker's pose).
      state.from ??= state.last ?? { position: saved.position.clone(), quaternion: saved.quaternion.clone(), fov: saved.fov };
      state.clock += dt;
      const w = easeInOutCubic(state.clock / SKIP);
      if (w >= 1) return finish();
      position = state.from.position.clone().lerp(saved.position, w).toArray();
      orientation = quaternion.copy(state.from.quaternion).slerp(saved.quaternion, w);
      fov = state.from.fov + (saved.fov - state.from.fov) * w;
    }

    camera.position.fromArray(position);
    camera.quaternion.copy(orientation);
    camera.fov = fov;
    // A deeper near plane keeps the distant ridges from z-fighting while airborne.
    const altitude = camera.position.y - terrain.heightAt(camera.position.x, camera.position.z);
    camera.near = Math.max(saved.near, Math.min(6, altitude * .012));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    state.overridden = true;
    if (state.phase !== 'skip') state.last = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov };

    if (card.current) {
      const opacity = state.phase === 'fly' ? titleOpacity(state.clock, state.duration)
        : state.phase === 'skip' ? Math.max(0, state.opacity - dt * 4) : 0;
      if (Math.abs(opacity - state.opacity) > .01) {
        state.opacity = opacity;
        card.current.style.opacity = opacity.toFixed(3);
      }
    }
  });
  return null;
}
