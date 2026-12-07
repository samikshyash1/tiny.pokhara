import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, Vector3 } from 'three';
import { openingFocus } from '../geo/config.js';
import { orbitOffset, parseView } from '../geo/view.js';
import { project, unproject } from '../geo/projection.js';
import { buildingGeometry, ribbonGeometry, waterGeometry } from './chunkGeometry.js';
import { createSpatialIndex } from '../geo/spatial.js';
import { Landmarks, modeledSites } from './Landmarks.jsx';
import { Traversal } from './Traversal.jsx';
import { Atmosphere } from './Atmosphere.jsx';
import { terrainGeometry } from './terrainGeometry.js';

const focus = project(openingFocus);
const openingOffset = [105, 118, 160];
export const cameraStart = [focus[0] + openingOffset[0], openingOffset[1], focus[1] + openingOffset[2]];

function createFacadeTexture() {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let shade = 255;
      if (x >= 7 && x <= 24 && y >= 8 && y <= 24) shade = 157;
      if (x >= 9 && x <= 22 && y >= 10 && y <= 22) {
        shade = x === 15 || x === 16 || y === 16 ? 143 : y > 16 ? 107 : 75;
      }
      if (x >= 6 && x <= 25 && y === 7) shade = 226;
      pixels.set([shade, shade, shade, 255], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function Terrain({ terrain }) {
  const geometry = useMemo(() => terrainGeometry(terrain), [terrain]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

const SurfaceChunk = memo(function SurfaceChunk({ chunk, terrain, layers }) {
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
      {layers.roads && roads && <mesh geometry={roads}><meshStandardMaterial color="#b1aa9a" roughness={0.97} side={DoubleSide} /></mesh>}
      {layers.water && water && <mesh geometry={water}><meshStandardMaterial color="#387e8c" roughness={0.42} /></mesh>}
      {layers.water && streams && <mesh geometry={streams}><meshStandardMaterial color="#608d97" side={DoubleSide} /></mesh>}
    </>
  );
});

const Buildings = memo(function Buildings({ chunk, terrain, facade, detailed }) {
  const geometry = useMemo(() => buildingGeometry(chunk.buildings.filter(({ rings }) => {
    const [px, pz] = rings[0][0];
    return !modeledSites.some(({ position: [x, z], radius }) =>
      Math.hypot(px - x, pz - z) < radius
      && rings[0].every(([rx, rz]) => Math.hypot(rx - x, rz - z) < radius));
  }), terrain), [chunk, terrain]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry && (
    <mesh geometry={geometry}>
      <meshStandardMaterial map={detailed ? facade : null} vertexColors roughness={0.88} />
    </mesh>
  );
});

function Camera({ terrain, reset, selected, onFocus }) {
  const controls = useRef(null);
  const destination = useRef(null);
  const lastFocus = useRef(focus);
  const invalidate = useThree(state => state.invalidate);
  const get = useThree(state => state.get);
  const target = useMemo(() => [focus[0], terrain.heightAt(...focus), focus[1]], [terrain]);

  useEffect(() => {
    function restoreView() {
      const orbit = controls.current;
      const view = parseView(window.location.hash);
      const point = view ? project(view.coordinates) : focus;
      const [x, z] = point;
      const y = terrain.heightAt(x, z);
      if (view) {
        const [dx, dy, dz] = orbitOffset(view, get().size.height, orbit.object.fov);
        orbit.object.position.set(x + dx, y + dy, z + dz);
      } else {
        orbit.object.position.set(x + openingOffset[0], y + openingOffset[1], z + openingOffset[2]);
      }
      orbit.target.set(x, y, z);
      orbit.update();
      destination.current = null;
      lastFocus.current = point;
      onFocus(point);
      invalidate();
    }

    restoreView();
    window.addEventListener('hashchange', restoreView);
    return () => window.removeEventListener('hashchange', restoreView);
  }, [terrain, reset, onFocus, invalidate, get]);

  useEffect(() => {
    if (!selected) return;
    const [x, z] = project(selected.coordinates);
    const y = terrain.heightAt(x, z);
    const distance = selected.category === 'Lake' ? 1250 : selected.category === 'Airport' ? 900 : 150;
    destination.current = {
      position: new Vector3(x + distance * .65, y + distance * .58, z + distance),
      target: new Vector3(x, y + 4, z),
    };
    invalidate();
  }, [selected, terrain, invalidate]);

  useFrame((_, delta) => {
    const orbit = controls.current;
    const goal = destination.current;
    if (goal) {
      const step = 1 - Math.exp(-Math.min(delta, .1) * 7);
      orbit.target.lerp(goal.target, step);
      orbit.object.position.lerp(goal.position, step);
      orbit.update();
      if (orbit.object.position.distanceTo(goal.position) < .7) destination.current = null;
      else invalidate();
    }
    const { x, z } = orbit.target;
    if (Math.hypot(x - lastFocus.current[0], z - lastFocus.current[1]) > 550) {
      lastFocus.current = [x, z];
      onFocus(lastFocus.current);
    }
  });

  return <OrbitControls ref={controls} target={target} makeDefault enableDamping
    onStart={() => { destination.current = null; }}
    minDistance={24} maxDistance={20000} maxPolarAngle={Math.PI * .485} />;
}

export function World({ terrain, chunks, reset, selected, onSelect, mode, layers, input, night, weather }) {
  const [detailFocus, setDetailFocus] = useState(() => {
    const view = parseView(window.location.hash);
    return view ? project(view.coordinates) : focus;
  });
  const facade = useMemo(createFacadeTexture, []);
  useEffect(() => () => facade.dispose(), [facade]);
  const [spatial] = useState(createSpatialIndex);
  const indexedChunks = useRef(0);
  useLayoutEffect(() => {
    for (; indexedChunks.current < chunks.length; indexedChunks.current++) {
      spatial.addChunk(chunks[indexedChunks.current]);
    }
  }, [chunks, spatial]);
  const sky = night ? '#1b2c43' : weather?.cloud_cover > 75 ? '#b8c8cc' : '#d1ded4';

  function selectBuilding(event) {
    if (mode !== 'Explore') return;
    event.stopPropagation();
    // A wall hit can lie on the footprint edge. Probe just inside along the pick ray.
    const { x, z } = event.point;
    const building = spatial.buildingAt(x, z)
      ?? spatial.buildingAt(x + event.ray.direction.x * .3, z + event.ray.direction.z * .3);
    if (!building) return;
    onSelect({
      name: building.name || 'Mapped building', category: 'Building',
      coordinates: unproject(x, z), description: 'Building footprint from OpenStreetMap.',
    }, false);
  }

  return (
    <>
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, 11500, 27000]} />
      <hemisphereLight args={['#edf6ff', '#9b8263', night ? .72 : 1.5]} />
      <directionalLight position={[-3800, 7000, -3200]} color={night ? '#9abce9' : '#fff0d5'}
        intensity={night ? .6 : 1.8} />
      {mode === 'Explore'
        ? <Camera terrain={terrain} reset={reset} selected={selected} onFocus={setDetailFocus} />
        : <Traversal key={mode} mode={mode} terrain={terrain} spatial={spatial} input={input} onFocus={setDetailFocus} />}
      <Terrain terrain={terrain} />
      <Atmosphere terrain={terrain} night={night} weather={weather} active={layers.activity} />
      {chunks.map(chunk => <SurfaceChunk key={chunk.id} chunk={chunk} terrain={terrain} layers={layers} />)}
      {layers.buildings && <group onClick={mode === 'Explore' ? selectBuilding : undefined}>
        {chunks.map(chunk => {
          const distance = Math.hypot(chunk.center[0] - detailFocus[0], chunk.center[1] - detailFocus[1]);
          return distance < 5400 && <Buildings key={chunk.id} chunk={chunk} terrain={terrain}
            facade={facade} detailed={distance < 2300} />;
        })}
      </group>}
      {layers.landmarks && <Landmarks terrain={terrain} select={onSelect} focus={detailFocus} showPins={mode === 'Explore'} />}
    </>
  );
}
