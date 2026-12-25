import { streetLife } from '../simulation/streetLife.js';
import { Instances } from './Instances.jsx';
import { shuttleRoute } from '../simulation/shuttle.js';
import { shadeFacades } from './finishes.js';
import { intersections } from '../simulation/signals.js';
import { Grounds } from './Grounds.jsx';
import { lighting } from './lighting.js';
import { sky,easeRain } from '../simulation/sky.js';
import { containsPoint } from '../geo/spatial.js';
import { Mountains, Weather } from './Weather.jsx';
import { widthSource, roadWidth } from '../geo/features.js';
import { CityLife } from './CityLife.jsx';
import { Street } from './Street.jsx';
import { Facades } from './Facades.jsx';
import { styleFor } from './architecture.js';
import { OrbitControls,Line } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DataTexture, DoubleSide, IcosahedronGeometry, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, Vector3 } from 'three';
import { openingFocus } from '../geo/config.js';
import { orbitOffset, parseView, viewHash } from '../geo/view.js';
import { clampCoordinates, project, unproject } from '../geo/projection.js';
import { buildingGeometry, featureAtFace, ribbonGeometry, surfaceGeometry } from './chunkGeometry.js';
import { Landmarks, modeledSites } from './Landmarks.jsx';
import { Beacons } from './Beacons.jsx';
import { Traversal } from './Traversal.jsx';
import { Intro } from './Intro.jsx';
import { SunGlare } from './SunGlare.jsx';
import { Vegetation } from './Vegetation.jsx';
import { createWaterMaterial, wetRoad } from './waterMaterial.js';
import { terrainGeometry, terrainHit, terrainHaze } from './terrainGeometry.js';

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

function Terrain({ terrain, shadows, pick }) {
  const geometry = useMemo(() => terrainGeometry(terrain), [terrain]);
  const scratch = useMemo(() => Array.from({ length: 6 }, () => new Vector3()), []);
  const raycast = useMemo(() => function (raycaster, results) {
    const hit = terrainHit(terrain, raycaster.ray, raycaster.near, raycaster.far, scratch);
    if (hit) results.push({ ...hit, object: this });
  }, [terrain, scratch]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} receiveShadow={shadows} onClick={pick} raycast={raycast}>
      <meshStandardMaterial vertexColors roughness={1} onBeforeCompile={terrainHaze} />
    </mesh>
  );
}

const SurfaceChunk = memo(function SurfaceChunk({ chunk, terrain, showRoads, showWater, waterMaterial, roadMaterial, shadows, pick }) {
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
      {showRoads && roads && <mesh geometry={roads} material={roadMaterial} receiveShadow={shadows} onClick={pick && (event => pick(event, 'Road', featureAtFace(roads, chunk.roads, event.faceIndex)))} />}
      {showRoads && (airfield || airfieldLines) && <group>
        {airfield && <mesh geometry={airfield} onClick={pick && (event => pick(event, 'Airport surface'))}><meshStandardMaterial color="#5b615e" roughness={.91} /></mesh>}
        {airfieldLines && <mesh geometry={airfieldLines} onClick={pick && (event => pick(event, 'Airport surface'))}><meshStandardMaterial color="#5b615e" roughness={.91} /></mesh>}
      </group>}
      {showWater && water && <mesh geometry={water} material={waterMaterial} onClick={pick && (event => pick(event, 'Water', featureAtFace(water, chunk.water, event.faceIndex)))} />}
      {showWater && streams && <mesh geometry={streams} onClick={pick && (event => pick(event, 'Waterway', featureAtFace(streams, chunk.rivers, event.faceIndex)))}><meshStandardMaterial color="#608d97" roughness={.48} /></mesh>}
    </>
  );
});

function districts(chunk) {
  const blocks=new Map();
  for (const b of chunk.buildings) {
    const [x,z]=b.rings[0][0];
    const cx=(Math.floor(x/320)+.5)*320,cz=(Math.floor(z/320)+.5)*320;
    const id=chunk.id+'/'+cx+'/'+cz;
    if(!blocks.has(id)) blocks.set(id,{id,center:[cx,cz],buildings:[]});
    blocks.get(id).buildings.push(b);
  }
  return [...blocks.values()];
}

const blockCache=new WeakMap();
function blocksFor(chunk){
  if (!blockCache.has(chunk)) blockCache.set(chunk,districts(chunk));
  return blockCache.get(chunk);
}

const Buildings = memo(function Buildings({ chunk, terrain, materials, detailed, shadows, pick,showLandmarks }) {
  // Replace only the footprint containing a modeled marker, never every
  // neighbouring structure inside the landmark label's radius.
  const buildings = useMemo(()=>showLandmarks?chunk.buildings.filter(b=>
    !modeledSites.some(site=>containsPoint(b.rings,...site.position))):chunk.buildings,[chunk,showLandmarks]);
  const geometry = useMemo(() => buildingGeometry(buildings, terrain), [buildings, terrain]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry && (
    <mesh geometry={geometry} material={detailed ? materials.detail : materials.simple}
      castShadow={shadows && detailed}
      onClick={pick && (event => pick(event, 'Building', featureAtFace(geometry, buildings, event.faceIndex)))} />
  );
});

function Camera({ terrain, reset, selected, onFocus, shareView, cameraCommand, returning }) {
  const controls = useRef(null);
  const destination = useRef(null);
  const lastFocus = useRef(focus);
  const saveTimer = useRef(0);
  const settling = useRef(false);
  const animateRestore = useRef(returning);
  const handledReset = useRef(reset);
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
    function restoreView(animate = false) {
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
      const { width, height } = get().size;
      const portraitScale = Math.max(1, Math.min(1.55, height / Math.max(1, width)));
      const [dx, dy, dz] = view ? orbitOffset(view, height, orbit.object.fov)
        : openingOffset.map(value => value * portraitScale);
      const position = new Vector3(x + dx, y + dy, z + dz);
      const target = new Vector3(x, y, z);
      if (animateRestore.current || animate || handledReset.current !== reset) {
        animateRestore.current = false;
        orbit.target.copy(orbit.object.getWorldDirection(new Vector3()).multiplyScalar(35).add(orbit.object.position));
        destination.current = { position, target, save: false };
      } else {
        orbit.object.position.copy(position);
        orbit.target.copy(target);
        orbit.update();
        destination.current = null;
      }
      handledReset.current = reset;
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
    const y = selected.focusHeight ?? terrain.heightAt(x, z);
    const distance = selected.distance ?? (selected.category === 'Lake' ? 1250 : selected.category === 'Airport' ? 900 : 150);
    const cameraX = x + distance * .65;
    const cameraZ = z + distance;
    destination.current = {
      position: new Vector3(cameraX, Math.max(y + distance * .58, terrain.heightAt(cameraX, cameraZ) + 8), cameraZ),
      target: new Vector3(x, terrain.heightAt(x, z), z),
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
        arrived = goal.save !== false;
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
    if (Math.hypot(boundedX - lastFocus.current[0], boundedZ - lastFocus.current[1]) > 85) {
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

function Sun({ lighting, light, terrain, focus, shadows, chunks, buildings, landmarks }) {
  const invalidate = useThree(state => state.invalidate);
  const [x, z] = focus;
  const y = terrain.heightAt(x, z);
  useLayoutEffect(() => {
    const sun = light.current;
    sun.target.position.set(x, y, z);
    sun.target.updateMatrixWorld();
    if (shadows) sun.shadow.needsUpdate = true;
    invalidate();
  }, [x, y, z, shadows, chunks, buildings, landmarks, invalidate,lighting]);
  const position = lighting.direction.clone().multiplyScalar(2200).add(new Vector3(x, y, z));
  return <directionalLight ref={light} position={position}
    color={lighting.sunlight} intensity={lighting.strength}
    castShadow={shadows} shadow-autoUpdate={false} shadow-mapSize={[1024, 1024]}
    shadow-camera-left={-1050} shadow-camera-right={1050} shadow-camera-top={1050}
    shadow-camera-bottom={-1050} shadow-camera-near={100} shadow-camera-far={4500}
    shadow-normalBias={.85} shadow-bias={-.0002} />;
}

export function World({ rain=0, reportRide, profile, listener, running, hour,route,obstacles, reportFocus, player, terrain, chunks, reset, selected, onSelect, mode, layers, input, night, shareView, cameraCommand, spatial }) {
  const [detailFocus, setDetailFocus] = useState(() => {
    const view = parseView(window.location.hash);
    return view ? project(view.coordinates) : focus;
  });
  const patios=useMemo(()=>layers.buildings?streetLife(chunks,detailFocus,terrain,spatial):null,
    [layers.buildings,chunks,detailFocus,terrain,spatial]);
  const shuttle=useMemo(()=>shuttleRoute(chunks),[chunks]);
  const signals=useMemo(()=>intersections(chunks,detailFocus),[chunks,detailFocus]);
  const updateFocus = useCallback(point => { setDetailFocus(point); reportFocus(point); }, [reportFocus]);
  const materials = useMemo(() => ({
    detail: new MeshStandardMaterial({ map: createFacadeTexture(), onBeforeCompile:shadeFacades, vertexColors: true, roughness: .88 }),
    simple: new MeshStandardMaterial({ vertexColors: true, roughness: .88 }),
  }), []);
  const waterMaterial = useMemo(createWaterMaterial, []);
  const roadMaterial = useMemo(() => {
    const pixels=new Uint8Array(128*128*4);
    for(let i=0;i<pixels.length;i+=4){
      const grain=208+((Math.imul(i>>2,1597334677)>>>23)%48);
      pixels.set([grain,grain,grain,255],i);
    }
    const map=new DataTexture(pixels,128,128);
    map.wrapS=map.wrapT=RepeatWrapping;
    map.minFilter=LinearMipmapLinearFilter;
    map.magFilter=LinearFilter;
    map.generateMipmaps=true;
    map.needsUpdate=true;
    return wetRoad(new MeshStandardMaterial({map,vertexColors:true,roughness:.91,side:DoubleSide}));
  },[]);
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
    roadMaterial.map.dispose();
    roadMaterial.dispose();
    trees.geometry.dispose();
    trees.material.dispose();
  }, [materials, waterMaterial, roadMaterial, trees]);
  const surroundings=useMemo(()=>{
    const [x,z]=detailFocus;
    const lake=[[0,0],[70,0],[-70,0],[0,70],[0,-70]].some(([u,v])=>spatial.waterAt(x+u,z+v));
    const green=chunks.some(c=>c.trees.some(([u,v])=>Math.hypot(x-u,z-v)<110)) ||
      Boolean(patios?.plants.length) || Math.hypot(x+2020,z-780)<185;
    return {lake,green};
  },[chunks,detailFocus,spatial,patios]);
  useLayoutEffect(()=>{ sky.target=rain; },[rain]);
  useFrame(({camera}, delta) => {
    easeRain(sky,Math.min(delta,.1));
    listener.current=mode==='Explore'
      ? {x:detailFocus[0],z:detailFocus[1],heading:Math.atan2(detailFocus[0]-camera.position.x,detailFocus[1]-camera.position.z)}
      : player.current;
    if(listener.current) Object.assign(listener.current,surroundings,{rain:sky.rain});
    if (!layers.activity || !layers.water) return;
    const offset = waterMaterial.normalMap.offset;
    offset.x = (offset.x + Math.min(delta, .05) * .055) % 1;
    offset.y = (offset.y + Math.min(delta, .05) * .032) % 1;
  });
  const shadows = layers.shadows && !night;
  const wet=rain>0;
  // Dry palette for the sun's path; <Weather> blends it with rain into fog, sky, lights and surfaces each frame.
  const light = useMemo(() => lighting(hour, 0), [hour]);
  const hemisphere = useRef(null), sunlight = useRef(null);

  const traversed = useRef(false);
  useEffect(() => {
    traversed.current = mode !== 'Explore';
  }, [mode]);

  const pickFeature = useCallback((event, category = 'Terrain', feature) => {
    if (mode !== 'Explore' || event.delta > 5) return;
    event.stopPropagation();
    const { x, y, z } = event.point;
    const road = category === 'Road' ? feature ?? spatial.nearestRoad(x, z, 14, true)?.road : null;
    const names = { Building: 'Mapped building', Road: 'Mapped road', Water: 'Mapped water body',
      Waterway: 'Mapped waterway', Terrain: 'Selected location', 'Airport surface': 'Mapped airfield surface' };
    onSelect({
      id:feature?.id,
      source:/^(way|relation|node)\/\d+$/.test(feature?.id)?'https://www.openstreetmap.org/'+feature.id:undefined,
      name: feature?.name || road?.name || names[category],
      category: road?.bridge ? 'Bridge' : category,
      coordinates: unproject(x, z),
      width:road && roadWidth(road), widthSource:road && widthSource(road),
      architecture:category==='Building' && feature ? styleFor(feature) : undefined,
      height: feature?.height,
      heightSource: feature?.heightSource,
      focusHeight: y,
      distance: category === 'Building' ? Math.max(65, (feature?.height ?? 5) * 5)
        : category === 'Water' ? 360 : category === 'Airport surface' ? 520 : 110,
      description: category === 'Terrain' ? undefined : 'Feature from OpenStreetMap.',
    });
  }, [mode, spatial, onSelect]);
  const pick = mode === 'Explore' ? pickFeature : undefined;
  const routePoints=useMemo(()=>route?.path?.map(([x,z])=>[x,terrain.heightAt(x,z)+.75,z]),[route,terrain]);
  const selection = selected && project(selected.coordinates);

  return (
    <>
      <hemisphereLight ref={hemisphere} args={[light.ambient, night ? '#57557f' : '#b59b87', light.fill]} />
      <Sun lighting={light} light={sunlight} terrain={terrain} focus={detailFocus}
        shadows={shadows} chunks={chunks} buildings={layers.buildings} landmarks={layers.landmarks} />
      {mode === 'Explore'
        ? <Camera terrain={terrain} reset={reset} selected={selected} onFocus={updateFocus} shareView={shareView} cameraCommand={cameraCommand} returning={traversed.current} />
        : <Traversal route={shuttle} signals={signals} reportRide={reportRide} profile={profile} running={running} obstacles={obstacles} player={player} night={night} terrain={terrain} spatial={spatial} input={input} onFocus={updateFocus} />}
      <Intro mode={mode} player={player} terrain={terrain} spatial={spatial} light={light} />
      <Terrain terrain={terrain} shadows={shadows} pick={pick} />
      {routePoints?.length>1 && <Line points={routePoints} color="#11b8da" lineWidth={4} depthTest={false} renderOrder={10}/>}
      {selection && <mesh position={[selection[0], (selected.focusHeight ?? terrain.heightAt(...selection)) + .7, selection[1]]}
        rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.5, 5, 32]} /><meshBasicMaterial color="#f0c66e" depthWrite={false} depthTest={false} />
      </mesh>}
      <Mountains/>
      <Weather hour={hour} light={light} terrain={terrain} roads={roadMaterial} water={waterMaterial}
        hemisphere={hemisphere} sun={sunlight} active={layers.activity} />
      <SunGlare light={light} terrain={terrain} spatial={spatial} player={player} />
      {chunks.filter(c=>mode==='Explore'||Math.hypot(c.center[0]-detailFocus[0],c.center[1]-detailFocus[1])<2100).map(chunk => <SurfaceChunk key={chunk.id} chunk={chunk} terrain={terrain}
        showRoads={layers.roads} showWater={layers.water} waterMaterial={waterMaterial} roadMaterial={roadMaterial} shadows={shadows} pick={pick} />)}
      {layers.vegetation && chunks.filter(chunk => chunk.trees.length &&
        Math.hypot(chunk.center[0] - detailFocus[0], chunk.center[1] - detailFocus[1]) < 5500)
        .map(chunk => <Vegetation key={chunk.id} trees={chunk.trees} terrain={terrain} {...trees} />)}
      {layers.buildings && <group>
        {chunks.flatMap(blocksFor).map(chunk => {
          const distance = Math.hypot(chunk.center[0] - detailFocus[0], chunk.center[1] - detailFocus[1]);
          return distance < (mode==='Explore'?3500:750) && <Buildings key={chunk.id} chunk={chunk} terrain={terrain}
            materials={materials} showLandmarks={layers.landmarks} detailed={distance < 850} shadows={shadows} pick={pick}  />;
        })}
      </group>}
      {layers.roads && <Street signals={signals} spatial={spatial} wet={wet} chunks={chunks} focus={detailFocus} night={night} terrain={terrain}/>}
      {patios && <>
        <Instances rows={patios.boxes}/>
        <Instances rows={patios.plants} shape="round"/>
        <Instances rows={patios.parasols} shape="umbrella"/>
        <Instances rows={patios.lights} glow={night}/>
      </>}
      {layers.life && <CityLife patios={patios} landmarks={layers.landmarks} signals={signals} obstacles={obstacles} chunks={chunks} focus={detailFocus} terrain={terrain} spatial={spatial} night={night} shadows={shadows} player={player}/>}
      {layers.buildings && <Facades terrain={terrain} chunks={chunks} focus={detailFocus} spatial={spatial} night={night} shadows={shadows}/>}
      {layers.landmarks && <Grounds terrain={terrain} spatial={spatial} chunks={chunks} focus={detailFocus}/>}
      {layers.landmarks && <Landmarks terrain={terrain} select={mode === 'Explore' ? onSelect : undefined} focus={detailFocus} shadows={shadows} showPins={mode === 'Explore'} />}
      {layers.landmarks && mode !== 'Explore' && <Beacons terrain={terrain} night={night} visible />}
    </>
  );
}
