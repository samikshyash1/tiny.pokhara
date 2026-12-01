import { OrbitControls } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { DoubleSide } from 'three';
import { openingFocus } from '../geo/config.js';
import { project } from '../geo/projection.js';
import { buildingGeometry, ribbonGeometry, waterGeometry } from './chunkGeometry.js';
import { terrainGeometry } from './terrainGeometry.js';

const focus = project(openingFocus);
export const cameraStart = [focus[0] + 3400, 3170, focus[1] + 4950];
const buildingColors = ['#dcbb99', '#eee1c2', '#c89b82', '#afb9ad', '#d9ceb0'];

function Terrain({ terrain }) {
  const geometry = useMemo(() => terrainGeometry(terrain), [terrain]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

const SurfaceChunk = memo(function SurfaceChunk({ chunk, terrain }) {
  const [roads, water, streams] = useMemo(() => [
    ribbonGeometry(chunk.roads, terrain),
    waterGeometry(chunk.water, terrain),
    ribbonGeometry(chunk.rivers, terrain, true),
  ], [chunk, terrain]);
  useEffect(() => () => {
    roads?.dispose();
    water?.dispose();
    streams?.dispose();
  }, [roads, water, streams]);

  return (
    <>
      {roads && <mesh geometry={roads}><meshStandardMaterial color="#d3c7ae" side={DoubleSide} /></mesh>}
      {water && <mesh geometry={water}><meshStandardMaterial color="#477d8a" roughness={0.28} /></mesh>}
      {streams && <mesh geometry={streams}><meshStandardMaterial color="#608d97" side={DoubleSide} /></mesh>}
    </>
  );
});

const Buildings = memo(function Buildings({ chunk, terrain }) {
  const geometries = useMemo(() => buildingGeometry(chunk.buildings, terrain, buildingColors.length), [chunk, terrain]);
  useEffect(() => () => {
    for (const geometry of geometries) geometry?.dispose();
  }, [geometries]);
  return geometries.map((geometry, index) => geometry && (
    <mesh key={buildingColors[index]} geometry={geometry}>
      <meshStandardMaterial color={buildingColors[index]} roughness={0.88} />
    </mesh>
  ));
});

function Camera({ terrain, reset, onFocus }) {
  const controls = useRef(null);
  const lastFocus = useRef(focus);
  const target = useMemo(() => [focus[0], terrain.heightAt(...focus), focus[1]], [terrain]);
  useEffect(() => {
    const orbit = controls.current;
    orbit.object.position.set(...cameraStart);
    orbit.target.set(...target);
    orbit.update();
    lastFocus.current = focus;
    onFocus(focus);
  }, [target, reset, onFocus]);
  useFrame(() => {
    const { x, z } = controls.current.target;
    if (Math.hypot(x - lastFocus.current[0], z - lastFocus.current[1]) > 550) {
      lastFocus.current = [x, z];
      onFocus(lastFocus.current);
    }
  });
  return <OrbitControls ref={controls} target={target} makeDefault enableDamping
    minDistance={65} maxDistance={20000} maxPolarAngle={Math.PI * 0.49} />;
}

export function World({ terrain, chunks, reset }) {
  const [detailFocus, setDetailFocus] = useState(focus);
  return (
    <>
      <color attach="background" args={['#d1ded4']} />
      <fog attach="fog" args={['#d1ded4', 12000, 27000]} />
      <hemisphereLight args={['#edf6ff', '#9b8263', 2.1]} />
      <directionalLight position={[-3800, 7000, -3200]} color="#fff0d5" intensity={2.2} />
      <Camera terrain={terrain} reset={reset} onFocus={setDetailFocus} />
      <Terrain terrain={terrain} />
      {chunks.map(chunk => <SurfaceChunk key={chunk.id} chunk={chunk} terrain={terrain} />)}
      {chunks.filter(({ center: [x, z] }) => Math.hypot(x - detailFocus[0], z - detailFocus[1]) < 5400)
        .map(chunk => <Buildings key={chunk.id} chunk={chunk} terrain={terrain} />)}
    </>
  );
}
