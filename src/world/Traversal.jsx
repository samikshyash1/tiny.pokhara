import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { Vector3 } from 'three';
import { bridgeHeightAt } from '../geo/features.js';
import { waterSurfaceAt } from '../geo/water.js';
import { traversalStart } from '../geo/traversal.js';

const speeds = { Walk: 5.5, Drive: 32, Sail: 15, Fly: 84 };
const keys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyQ', 'KeyE']);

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
  const location = useRef(null);
  const target = useRef(new Vector3());
  const chase = useRef(new Vector3());
  const lastFocus = useRef(null);

  useEffect(() => {
    function keydown(event) {
      if (event.target.closest?.('input, select, textarea, button') || !keys.has(event.code)) return;
      event.preventDefault();
      pressed.current.add(event.code);
    }
    const keyup = event => pressed.current.delete(event.code);
    const blur = () => { pressed.current.clear(); input.current.clear(); };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
    };
  }, [input]);

  useFrame((_, elapsed) => {
    const dt = Math.min(elapsed, .05);
    if (!location.current) {
      const start = traversalStart(mode, spatial);
      if (!start) return;
      location.current = { ...start, altitude: 140 };
    }

    const state = location.current;
    const down = (...codes) => codes.some(code => pressed.current.has(code) || input.current.has(code));
    const forward = Number(down('KeyW', 'ArrowUp')) - Number(down('KeyS', 'ArrowDown'));
    const steer = Number(down('KeyA', 'ArrowLeft')) - Number(down('KeyD', 'ArrowRight'));
    state.heading += steer * dt * (mode === 'Fly' ? 1.15 : 2.05);
    if (mode === 'Fly') {
      state.altitude = Math.max(45, Math.min(1400,
        state.altitude + (Number(down('KeyE')) - Number(down('KeyQ'))) * dt * 80));
    }
    const dx = Math.sin(state.heading);
    const dz = Math.cos(state.heading);
    const speed = speeds[mode] * dt * forward;
    const x = Math.max(terrain.minX + 20, Math.min(terrain.maxX - 20, state.x + dx * speed));
    const z = Math.max(terrain.minZ + 20, Math.min(terrain.maxZ - 20, state.z + dz * speed));
    const road = mode === 'Drive' || mode === 'Walk' ? spatial.nearestRoad(x, z) : null;
    const wet = mode !== 'Fly' && spatial.waterAt(x, z);
    const bridge = road?.road.bridge && road.distance < 6;
    if (mode === 'Fly'
      || mode === 'Sail' && wet
      || mode === 'Drive' && road?.distance < 9 && (!wet || bridge)
      || mode === 'Walk' && (!wet || bridge) && !spatial.buildingAt(x, z)) {
      state.x = x;
      state.z = z;
    }

    const currentRoad = road && state.x === x && state.z === z ? road
      : mode === 'Drive' || mode === 'Walk' ? spatial.nearestRoad(state.x, state.z, 6) : null;
    const currentWater = mode === 'Sail' && (state.x === x && state.z === z ? wet : spatial.waterAt(state.x, state.z));
    const y = currentWater ? waterSurfaceAt(currentWater, terrain, state.x, state.z) + .3
      : currentRoad?.road.bridge && currentRoad.distance < 6
      ? bridgeHeightAt(terrain, currentRoad.road.points, currentRoad.t)
      : terrain.heightAt(state.x, state.z) + (mode === 'Fly' ? state.altitude : mode === 'Sail' ? 2.4 : .4);
    model.current.position.set(state.x, y, state.z);
    model.current.rotation.y = state.heading;
    if (!lastFocus.current || Math.hypot(state.x - lastFocus.current[0], state.z - lastFocus.current[1]) > 500) {
      lastFocus.current = [state.x, state.z];
      onFocus(lastFocus.current);
    }
    const distance = mode === 'Fly' ? 110 : mode === 'Walk' ? 9 : 19;
    chase.current.set(state.x - dx * distance, y + distance * .43, state.z - dz * distance);
    chase.current.y = Math.max(chase.current.y, terrain.heightAt(chase.current.x, chase.current.z) + 2.5);
    if (camera.position.distanceTo(chase.current) > 600) camera.position.copy(chase.current);
    else camera.position.lerp(chase.current, 1 - Math.exp(-dt * 7));
    target.current.set(state.x + dx * distance * .22, y + (mode === 'Walk' ? .85 : 0), state.z + dz * distance * .22);
    camera.lookAt(target.current);
  });

  return <group ref={model}><Transport mode={mode} /></group>;
}
