import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DataTexture, DoubleSide, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, Vector3 } from 'three';
import { openingFocus } from '../geo/config.js';
import { orbitOffset, parseView, viewHash } from '../geo/view.js';
import { clampCoordinates, project, unproject } from '../geo/projection.js';
import { buildingGeometry, ribbonGeometry, surfaceGeometry } from './chunkGeometry.js';
import { Landmarks, modeledSites } from './Landmarks.jsx';
import { Traversal } from './Traversal.jsx';
import { Atmosphere } from './Atmosphere.jsx';
import { Vegetation } from './Vegetation.jsx';
import { createWaterMaterial } from './waterMaterial.js';
import { terrainGeometry } from './terrainGeometry.js';

const focus = project(openingFocus);
const openingOffset = [870, 1160, 1520];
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

function Terrain({ terrain, shadows }) {
  const geometry = useMemo(() => terrainGeometry(terrain), [terrain]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow={shadows}>
      <meshStandardMaterial vertexColors roughness={1} />
    </mesh>
  );
}

const SurfaceChunk = memo(function SurfaceChunk({ chunk, terrain, showRoads, showWater, waterMaterial, shadows }) {
  const [roads, water, streams, airfield, airfieldLines] = useMemo(() => [
    ribbonGeometry(chunk.roads, terrain),
    surfaceGeometry(chunk.water, terrain, { water: true, spacing: 100 }),
    ribbonGeometry(chunk.rivers, terrain, true),
    surfaceGeometry(chunk.airfield, terrain, { lift: .68, spacing: 35 }),
    ribbonGeometry(chunk.airfieldLines, terrain),
  ], [chunk, terrain]);
  useEffect(() => () => {
    for (const geometry of [roads, water, streams, airfield, airfieldLines]) geometry?.dispose();
  }, [roads, water, streams, airfield, airfieldLines]);

  return (
    <>
      {showRoads && roads && <mesh geometry={roads} receiveShadow={shadows}><meshStandardMaterial color="#b1aa9a" roughness={0.97} side={DoubleSide} /></mesh>}
      {showRoads && (airfield || airfieldLines) && <group>
        {airfield && <mesh geometry={airfield}><meshStandardMaterial color="#5b615e" roughness={.91} /></mesh>}
        {airfieldLines && <mesh geometry={airfieldLines}><meshStandardMaterial color="#5b615e" roughness={.91} /></mesh>}
      </group>}
      {showWater && water && <mesh geometry={water} material={waterMaterial} />}
      {showWater && streams && <mesh geometry={streams}><meshStandardMaterial color="#608d97" roughness={.48} /></mesh>}
    </>
  );
});

const Buildings = memo(function Buildings({ chunk, terrain, materials, detailed, shadows }) {
  const geometry = useMemo(() => buildingGeometry(chunk.buildings.filter(({ rings }) => {
    const [px, pz] = rings[0][0];
    return !modeledSites.some(({ position: [x, z], radius }) =>
      Math.hypot(px - x, pz - z) < radius
      && rings[0].every(([rx, rz]) => Math.hypot(rx - x, rz - z) < radius));
  }), terrain), [chunk, terrain]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry && (
    <mesh geometry={geometry} material={detailed ? materials.detail : materials.simple}
      castShadow={shadows && detailed} />
  );
});

function Camera({ terrain, reset, selected, onFocus, shareView, cameraCommand }) {
  const controls = useRef(null);
  const destination = useRef(null);
  const lastFocus = useRef(focus);
  const saveTimer = useRef(0);
  const settling = useRef(false);
  const invalidate = useThree(state => state.invalidate);
  const get = useThree(state => state.get);
  const canvas = useThree(state => state.gl.domElement);
  const target = useMemo(() => [focus[0], terrain.heightAt(...focus), focus[1]], [terrain]);

  const saveView = useCallback(() => {
    const orbit = controls.current;
    if (!orbit) return;
    const coordinates = clampCoordinates(unproject(orbit.target.x, orbit.target.z));
    const offset = orbit.object.position.clone().sub(orbit.target).toArray();
    const hash = viewHash(coordinates, offset, get().size.height, orbit.object.fov, window.location.hash);
    window.history.replaceState(window.history.state, '', hash);
  }, [get]);

  const scheduleSave = useCallback(() => {
    if (!settling.current) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      settling.current = false;
      saveView();
    }, 120);
  }, [saveView]);

  useEffect(() => {
    shareView.current = saveView;
    cameraCommand.current = command => {
      const orbit = controls.current;
      if (!orbit) return;
      destination.current = null;
      if (command === 'north') {
        const { x, z } = orbit.target;
        const [longitude, latitude] = unproject(x, z);
        const [northX, northZ] = project([longitude, latitude + .001]);
        orbit.setAzimuthalAngle(Math.atan2(x - northX, z - northZ));
      } else orbit.setScale(command === 'in' ? .8 : 1.25);
      settling.current = true;
      scheduleSave();
      invalidate();
    };
    return () => {
      shareView.current = null;
      cameraCommand.current = null;
      window.clearTimeout(saveTimer.current);
    };
  }, [shareView, cameraCommand, saveView, scheduleSave, invalidate]);

  useEffect(() => {
    const orbit = controls.current;
    orbit.listenToKeyEvents(canvas);
    function saveAfterKey(event) {
      if (!event.key.startsWith('Arrow') || !event.defaultPrevented) return;
      destination.current = null;
      settling.current = true;
      scheduleSave();
    }
    canvas.addEventListener('keydown', saveAfterKey);
    return () => {
      canvas.removeEventListener('keydown', saveAfterKey);
      orbit.stopListenToKeyEvents();
    };
  }, [canvas, scheduleSave]);

  useEffect(() => {
    function restoreView() {
      settling.current = false;
      window.clearTimeout(saveTimer.current);
      const orbit = controls.current;
      // Consume any remaining damping before applying a specific saved pose.
      orbit.enableDamping = false;
      orbit.update();
      orbit.enableDamping = true;
      const view = parseView(window.location.hash);
      const point = view ? project(view.coordinates) : focus;
      const [x, z] = point;
      const y = terrain.heightAt(x, z);
      if (view) {
        const [dx, dy, dz] = orbitOffset(view, get().size.height, orbit.object.fov);
        orbit.object.position.set(x + dx, y + dy, z + dz);
      } else {
        const { width, height } = get().size;
        const portraitScale = Math.max(1, Math.min(1.55, height / Math.max(1, width)));
        orbit.object.position.set(
          x + openingOffset[0] * portraitScale,
          y + openingOffset[1] * portraitScale,
          z + openingOffset[2] * portraitScale,
        );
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
    settling.current = false;
    window.clearTimeout(saveTimer.current);
    const [x, z] = project(selected.coordinates);
    const y = terrain.heightAt(x, z);
    const distance = selected.category === 'Lake' ? 1250 : selected.category === 'Airport' ? 900 : 150;
    const cameraX = x + distance * .65;
    const cameraZ = z + distance;
    destination.current = {
      position: new Vector3(cameraX, Math.max(y + distance * .58, terrain.heightAt(cameraX, cameraZ) + 8), cameraZ),
      target: new Vector3(x, y, z),
    };
    invalidate();
  }, [selected, terrain, invalidate]);

  useFrame((_, delta) => {
    const orbit = controls.current;
    const goal = destination.current;
    let arrived = false;
    if (goal) {
      const step = 1 - Math.exp(-Math.min(delta, .1) * 7);
      orbit.target.lerp(goal.target, step);
      orbit.object.position.lerp(goal.position, step);
      orbit.update();
      if (orbit.object.position.distanceTo(goal.position) < .7
        && orbit.target.distanceTo(goal.target) < .7) {
        destination.current = null;
        arrived = true;
      }
      else invalidate();
    }
    const { x, z } = orbit.target;
    const coordinates = unproject(x, z);
    const bounded = clampCoordinates(coordinates);
    const [boundedX, boundedZ] = coordinates[0] === bounded[0] && coordinates[1] === bounded[1]
      ? [x, z] : project(bounded);
    const boundedY = terrain.heightAt(boundedX, boundedZ);
    if (boundedX !== x || boundedZ !== z || Math.abs(boundedY - orbit.target.y) > 0.001) {
      orbit.object.position.y += boundedY - orbit.target.y;
      orbit.target.y = boundedY;
      orbit.target.x = boundedX;
      orbit.target.z = boundedZ;
      orbit.object.position.x += boundedX - x;
      orbit.object.position.z += boundedZ - z;
      orbit.object.lookAt(orbit.target);
    }
    const camera = orbit.object;
    if (camera.position.x >= terrain.minX && camera.position.x <= terrain.maxX
      && camera.position.z >= terrain.minZ && camera.position.z <= terrain.maxZ) {
      const ground = terrain.heightAt(camera.position.x, camera.position.z) + 8;
      if (camera.position.y < ground) {
        camera.position.y = ground;
        camera.lookAt(orbit.target);
      }
    }
    if (arrived) saveView();
    if (Math.hypot(boundedX - lastFocus.current[0], boundedZ - lastFocus.current[1]) > 550) {
      lastFocus.current = [boundedX, boundedZ];
      onFocus(lastFocus.current);
    }
  });

  return <OrbitControls ref={controls} target={target} makeDefault enableDamping
    dampingFactor={0.09}
    onStart={() => {
      destination.current = null;
      settling.current = false;
      window.clearTimeout(saveTimer.current);
    }}
    onChange={scheduleSave}
    onEnd={() => {
      settling.current = true;
      scheduleSave();
    }}
    minDistance={24} maxDistance={20000} maxPolarAngle={Math.PI * .485} />;
}

function Sun({ terrain, focus, night, weather, shadows, chunks, buildings, landmarks }) {
  const light = useRef(null);
  const invalidate = useThree(state => state.invalidate);
  const [x, z] = focus;
  const y = terrain.heightAt(x, z);
  useLayoutEffect(() => {
    const sun = light.current;
    sun.target.position.set(x, y, z);
    sun.target.updateMatrixWorld();
    if (shadows) sun.shadow.needsUpdate = true;
    invalidate();
  }, [x, y, z, shadows, chunks, buildings, landmarks, invalidate]);
  const overcast = Math.min(1, Math.max(0, (weather?.cloud_cover ?? 0) / 100));

  return <directionalLight ref={light} position={[x - 1050, y + 1800, z - 950]}
    color={night ? '#9abce9' : '#fff0d5'} intensity={night ? .6 : 1.9 - overcast * .75}
    castShadow={shadows} shadow-autoUpdate={false} shadow-mapSize={[1024, 1024]}
    shadow-camera-left={-1050} shadow-camera-right={1050} shadow-camera-top={1050}
    shadow-camera-bottom={-1050} shadow-camera-near={100} shadow-camera-far={4500}
    shadow-normalBias={.85} shadow-bias={-.0002} />;
}

export function World({ terrain, chunks, reset, selected, onSelect, mode, layers, input, night, weather, shareView, cameraCommand, spatial }) {
  const [detailFocus, setDetailFocus] = useState(() => {
    const view = parseView(window.location.hash);
    return view ? project(view.coordinates) : focus;
  });
  const materials = useMemo(() => ({
    detail: new MeshStandardMaterial({ map: createFacadeTexture(), vertexColors: true, roughness: .88 }),
    simple: new MeshStandardMaterial({ vertexColors: true, roughness: .88 }),
  }), []);
  const waterMaterial = useMemo(createWaterMaterial, []);
  const trees = useMemo(() => ({
    geometry: new IcosahedronGeometry(.5, 0),
    material: new MeshStandardMaterial({ color: '#ffffff', roughness: 1 }),
  }), []);
  useEffect(() => () => {
    materials.detail.map.dispose();
    materials.detail.dispose();
    materials.simple.dispose();
    waterMaterial.normalMap.dispose();
    waterMaterial.dispose();
    trees.geometry.dispose();
    trees.material.dispose();
  }, [materials, waterMaterial, trees]);
  useFrame((_, delta) => {
    if (!layers.activity || !layers.water) return;
    const offset = waterMaterial.normalMap.offset;
    offset.x = (offset.x + Math.min(delta, .05) * .055) % 1;
    offset.y = (offset.y + Math.min(delta, .05) * .032) % 1;
  });
  const shadows = layers.shadows && !night;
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
      coordinates: unproject(x, z),
      description: 'Building footprint from OpenStreetMap.',
      height: building.height,
      heightSource: building.heightSource,
    }, false);
  }

  return (
    <>
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, 11500, 27000]} />
      <hemisphereLight args={['#edf6ff', '#9b8263', night ? .72 : 1.5]} />
      <Sun terrain={terrain} focus={detailFocus} night={night} weather={weather}
        shadows={shadows} chunks={chunks} buildings={layers.buildings} landmarks={layers.landmarks} />
      {mode === 'Explore'
        ? <Camera terrain={terrain} reset={reset} selected={selected} onFocus={setDetailFocus} shareView={shareView} cameraCommand={cameraCommand} />
        : <Traversal key={mode} mode={mode} terrain={terrain} spatial={spatial} input={input} onFocus={setDetailFocus} />}
      <Terrain terrain={terrain} shadows={shadows} />
      <Atmosphere terrain={terrain} night={night} weather={weather} active={layers.activity} />
      {chunks.map(chunk => <SurfaceChunk key={chunk.id} chunk={chunk} terrain={terrain}
        showRoads={layers.roads} showWater={layers.water} waterMaterial={waterMaterial} shadows={shadows} />)}
      {layers.vegetation && chunks.filter(chunk => chunk.trees.length &&
        Math.hypot(chunk.center[0] - detailFocus[0], chunk.center[1] - detailFocus[1]) < 5500)
        .map(chunk => <Vegetation key={chunk.id} trees={chunk.trees} terrain={terrain} {...trees} />)}
      {layers.buildings && <group onClick={mode === 'Explore' ? selectBuilding : undefined}>
        {chunks.map(chunk => {
          const distance = Math.hypot(chunk.center[0] - detailFocus[0], chunk.center[1] - detailFocus[1]);
          return distance < 5400 && <Buildings key={chunk.id} chunk={chunk} terrain={terrain}
            materials={materials} detailed={distance < 2300} shadows={shadows} />;
        })}
      </group>}
      {layers.landmarks && <Landmarks terrain={terrain} select={onSelect} focus={detailFocus} shadows={shadows} showPins={mode === 'Explore'} />}
    </>
  );
}
