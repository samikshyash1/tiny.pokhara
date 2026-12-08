import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { advanceMovement, movementHeight } from '../geo/movement.js';
import { parseView } from '../geo/view.js';
import { project } from '../geo/projection.js';
import { traversalStart } from '../geo/traversal.js';

const keys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyQ', 'KeyE', 'Space', 'ShiftLeft', 'ShiftRight']);

function Transport({ mode }) {
  if (mode === 'Walk') return (
    <>
      <mesh position={[0, 1.45, 0]}><sphereGeometry args={[.27, 16, 10]} /><meshStandardMaterial color="#ba7956" /></mesh>
      <mesh position={[0, 1.78, 0]}><cylinderGeometry args={[.28, .33, .24, 6]} /><meshStandardMaterial color="#9b4258" /></mesh>
      <mesh position={[0, .92, 0]}><capsuleGeometry args={[.31, .36, 4, 10]} /><meshStandardMaterial color="#508a7a" /></mesh>
      {[-.15, .15].map(x => <mesh key={x} position={[x, .29, 0]}>
        <capsuleGeometry args={[.11, .35, 4, 8]} /><meshStandardMaterial color="#293b4a" />
      </mesh>)}
      <mesh position={[0, .98, -.28]}><boxGeometry args={[.45, .42, .27]} /><meshStandardMaterial color="#e0ac5f" /></mesh>
    </>
  );
  if (mode === 'Drive') return (
    <>
      <mesh position={[0, .68, 0]}><boxGeometry args={[1.9, .68, 4.15]} /><meshStandardMaterial color="#ad5841" /></mesh>
      <mesh position={[0, 1.24, -.35]}><boxGeometry args={[1.55, .58, 2.1]} /><meshStandardMaterial color="#71898e" /></mesh>
      {[-1, 1].flatMap(x => [-1.27, 1.27].map(z => <mesh key={`${x}:${z}`} position={[x, .36, z]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[.35, .35, .28, 14]} /><meshStandardMaterial color="#252b2b" />
      </mesh>))}
    </>
  );
  if (mode === 'Sail') return (
    <>
      <mesh position={[0, .15, 0]} scale={[1, .21, 2.85]}>
        <sphereGeometry args={[1, 12, 8]} /><meshStandardMaterial color="#bd643d" />
      </mesh>
      <mesh position={[0, .35, -.6]}><boxGeometry args={[1.56, .15, 1.9]} /><meshStandardMaterial color="#d8aa6c" /></mesh>
      <mesh position={[0, 1.6, 0]}><cylinderGeometry args={[.055, .055, 2.6, 8]} /><meshStandardMaterial color="#6d5137" /></mesh>
      <mesh position={[.43, 1.78, 0]} rotation={[0, 0, -.35]}>
        <coneGeometry args={[.86, 1.82, 3]} /><meshStandardMaterial color="#f3e9c6" />
      </mesh>
    </>
  );
  return (
    <>
      <mesh rotation={[Math.PI / 2, 0, 0]}><capsuleGeometry args={[1.12, 6, 8, 14]} /><meshStandardMaterial color="#fbefdb" /></mesh>
      <mesh><boxGeometry args={[12, .25, 2.15]} /><meshStandardMaterial color="#bd644d" /></mesh>
      <mesh position={[0, 1.12, -3.05]}><boxGeometry args={[.26, 2.1, 1.55]} /><meshStandardMaterial color="#bd644d" /></mesh>
      <mesh position={[0, .67, 1.75]}><boxGeometry args={[1.25, 1.25, 1.45]} /><meshStandardMaterial color="#668697" /></mesh>
    </>
  );
}

export function Traversal({ mode, terrain, spatial, onFocus, input }) {
  const model = useRef(null);
  const pressed = useRef(new Set());
  const camera = useThree(state => state.camera);
  const canvas = useThree(state => state.gl.domElement);
  const location = useRef(null);
  const target = useRef(new Vector3());
  const chase = useRef(new Vector3());
  const lastFocus = useRef(null);
  const look = useRef({ yaw: 0, pitch: 0, pointer: null });
  const time = useRef(0);

  useEffect(() => {
    function keydown(event) {
      if (event.target.closest?.('input, select, textarea, button') || !keys.has(event.code)) return;
      event.preventDefault();
      pressed.current.add(event.code);
    }
    const keyup = event => pressed.current.delete(event.code);
    const blur = () => { pressed.current.clear(); input.current.clear(); look.current.pointer = null; };
    const mouseLook = mode === 'Walk' || mode === 'Fly';
    function startLook(event) {
      if (!mouseLook || event.button !== 0) return;
      if (event.pointerType === 'mouse' && canvas.requestPointerLock) {
        try { canvas.requestPointerLock()?.catch(() => {}); } catch { /* Drag remains available. */ }
      }
      canvas.setPointerCapture(event.pointerId);
      look.current.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
    function moveLook(event) {
      const pointer = look.current.pointer;
      const locked = document.pointerLockElement === canvas;
      if (!location.current || (!locked && pointer?.id !== event.pointerId)) return;
      const dx = locked ? event.movementX : event.clientX - pointer.x;
      const dy = locked ? event.movementY : event.clientY - pointer.y;
      if (pointer) { pointer.x = event.clientX; pointer.y = event.clientY; }
      look.current.yaw -= dx * .0027;
      look.current.pitch = Math.max(-1, Math.min(1, look.current.pitch - dy * .0027));
    }
    function endLook(event) {
      if (look.current.pointer?.id === event.pointerId) look.current.pointer = null;
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    canvas.addEventListener('pointerdown', startLook);
    window.addEventListener('pointermove', moveLook);
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      canvas.removeEventListener('pointerdown', startLook);
      window.removeEventListener('pointermove', moveLook);
      window.removeEventListener('pointerup', endLook);
      window.removeEventListener('pointercancel', endLook);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }, [input, canvas, mode]);

  useFrame((_, elapsed) => {
    const dt = Math.min(elapsed, .075);
    if (!location.current) {
      const view = parseView(window.location.hash);
      const start = traversalStart(mode, spatial, view && project(view.coordinates));
      if (!start) return;
      location.current = { ...start, altitude: terrain.heightAt(start.x, start.z) + 140, speed: 0, sideSpeed: 0, climb: 0 };
      target.current.copy(camera.getWorldDirection(chase.current).multiplyScalar(20).add(camera.position));
    }
    const state = location.current;
    state.heading += look.current.yaw;
    look.current.yaw = 0;
    const down = (...codes) => codes.some(code => pressed.current.has(code) || input.current.has(code));
    const lateral = Number(down('KeyD')) - Number(down('KeyA'));
    const arrows = Number(down('ArrowRight')) - Number(down('ArrowLeft'));
    advanceMovement(mode, state, {
      forward: Number(down('KeyW', 'ArrowUp')) - Number(down('KeyS', 'ArrowDown')),
      strafe: mode === 'Walk' || mode === 'Fly' ? lateral : 0,
      steer: mode === 'Walk' ? 0 : arrows + (mode === 'Fly' ? 0 : lateral),
      vertical: Number(down('KeyE')) - Number(down('KeyQ')),
      brake: down('Space'),
      boost: down('ShiftLeft', 'ShiftRight'),
    }, dt, terrain, spatial, spatial.covered);
    if (mode === 'Walk') state.heading -= arrows * dt * 1.6;

    const y = movementHeight(mode, state, terrain, spatial);
    time.current += dt;
    const bob = mode === 'Sail' ? .065 * Math.sin(time.current * 2.2) : 0;
    model.current.position.set(state.x, y + bob, state.z);
    model.current.rotation.set(0, state.heading, mode === 'Sail' ? bob * .5 : 0);
    model.current.visible = mode !== 'Walk';

    if (!lastFocus.current || Math.hypot(state.x - lastFocus.current[0], state.z - lastFocus.current[1]) > 400) {
      lastFocus.current = [state.x, state.z];
      onFocus(lastFocus.current);
    }
    const dx = Math.sin(state.heading), dz = Math.cos(state.heading);
    const distance = mode === 'Fly' ? 36 : mode === 'Walk' ? 0 : 11;
    const eye = mode === 'Walk' ? 1.66 : Math.max(3.5, distance * .32);
    chase.current.set(state.x - dx * distance, y + eye, state.z - dz * distance);
    const ground = terrain.heightAt(chase.current.x, chase.current.z);
    chase.current.y = Math.max(chase.current.y, ground + 1.45);
    const blend = 1 - Math.exp(-dt * (mode === 'Walk' ? 16 : 7));
    camera.position.lerp(chase.current, blend);
    camera.position.y = Math.max(camera.position.y, terrain.heightAt(camera.position.x, camera.position.z) + 1.35);
    chase.current.set(state.x + dx * 14, y + (mode === 'Walk' ? eye : 1) + Math.tan(look.current.pitch) * 14, state.z + dz * 14);
    target.current.lerp(chase.current, blend);
    camera.lookAt(target.current);
  });

  return <group ref={model}><Transport mode={mode} /></group>;
}
