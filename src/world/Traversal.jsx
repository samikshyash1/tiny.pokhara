import { chassis } from '../simulation/chassis.js';
import { usePassenger } from './usePassenger.js';
import { Sign } from './Facades.jsx';
import { gait } from '../simulation/gait.js';
import { Actors } from './Actors.jsx';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { advanceMovement, movementHeight } from '../geo/movement.js';
import { parseView } from '../geo/view.js';
import { project } from '../geo/projection.js';
import { traversalStart } from '../geo/traversal.js';

const keys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'KeyQ', 'KeyE', 'Space', 'ShiftLeft', 'ShiftRight']);

function Transport({ mode }) {
  if (mode==='Walk' || mode==='Drive') return null;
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

export function Traversal({ route,signals,reportRide,profile, outfit, running, obstacles,player,vehicle,night,mode, terrain, spatial, onFocus, input }) {
  const [firstPerson,setFirstPerson]=useState(false);
  const [actors]=useState(()=>[{seed:87291,x:0,y:0,z:0,heading:0,phase:0,stride:0,hidden:true}]);
  const model = useRef(null);
  const beams = useRef(null);
  const pressed = useRef(new Set());
  const camera = useThree(state => state.camera);
  const canvas = useThree(state => state.gl.domElement);
  const location = useRef(null);
  const target = useRef(new Vector3());
  const chase = useRef(new Vector3());
  const lastFocus = useRef(null);
  const look = useRef({ yaw: 0, pitch: 0, pointer: null });
  const time = useRef(0);
  const riding = useRef(false);
  const passenger=usePassenger({mode,route,terrain,spatial,signals,obstacles,reportRide,camera,look,player,onFocus,profile});

  useEffect(() => {
    function keydown(event) {
      if (event.target.closest?.('input, select, textarea, button, summary, [contenteditable]') ||
          document.querySelector('dialog[open], details[open]:not(.credits), .results, .vehicle-choices') || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code==='KeyV' && !event.repeat && mode==='Walk') setFirstPerson(v=>!v);
      if (!keys.has(event.code)) return;
      event.preventDefault();
      pressed.current.add(event.code);
    }
    const keyup = event => pressed.current.delete(event.code);
    const blur = () => { pressed.current.clear(); input.current.clear(); look.current.pointer = null; look.current.yaw = 0; };
    const mouseLook = mode === 'Walk' || mode === 'Fly';
    function startLook(event) {
      if (!mouseLook || event.button !== 0) return;
      // Passengers drag to look so the cursor stays free for the stop and exit button.
      if (event.pointerType === 'mouse' && canvas.requestPointerLock && !riding.current) {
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
    document.addEventListener('visibilitychange',blur);
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    const onFocusIn = event => { if(!event.target.closest?.('.movement')) blur(); };
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('city-pause',blur);
    canvas.addEventListener('pointerdown', startLook);
    window.addEventListener('pointermove', moveLook);
    window.addEventListener('pointerup', endLook);
    window.addEventListener('pointercancel', endLook);
    return () => {
      blur();
      document.removeEventListener('visibilitychange',blur);
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      window.removeEventListener('focusin',onFocusIn);
      window.removeEventListener('city-pause',blur);
      canvas.removeEventListener('pointerdown', startLook);
      window.removeEventListener('pointermove', moveLook);
      window.removeEventListener('pointerup', endLook);
      window.removeEventListener('pointercancel', endLook);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
    };
  }, [input, canvas, mode, vehicle]);

  useFrame((_, elapsed) => {
    const dt = Math.min(elapsed, .075);
    if (!location.current) {
      const view = parseView(window.location.hash);
      const previous=player.current;
      const start = traversalStart(mode, spatial,previous?[previous.x,previous.z]:view && project(view.coordinates));
      if (!start || (mode==='Walk' && !spatial.covered(start.x,start.z))) return;
      location.current = { ...start, altitude: terrain.heightAt(start.x, start.z) + 140, speed: 0, sideSpeed: 0, climb: 0 };
      target.current.copy(camera.getWorldDirection(chase.current).multiplyScalar(20).add(camera.position));
    }
    const state = location.current;
    const aboard=passenger.tick(dt,state,actors[0],target.current);
    if(aboard && !riding.current && document.pointerLockElement===canvas) document.exitPointerLock();
    riding.current=aboard;
    if(aboard){
      pressed.current.clear();
      input.current.clear();
      if(firstPerson) setFirstPerson(false);
      return;
    }
    if (mode==='Drive' && state.vehicle!==vehicle) {
      Object.assign(state,{vehicle,speed:0,steering:0});
    }
    state.heading += look.current.yaw;
    look.current.yaw = 0;
    const down = (...codes) => codes.some(code => pressed.current.has(code) || input.current.has(code));
    const lateral = Number(down('KeyD')) - Number(down('KeyA'));
    const arrows = Number(down('ArrowRight')) - Number(down('ArrowLeft'));
    const {x:oldX,z:oldZ}=state;
    advanceMovement(mode, state, {
      forward: Number(down('KeyW', 'ArrowUp')) - Number(down('KeyS', 'ArrowDown')),
      strafe: mode === 'Walk' || mode === 'Fly' ? lateral : 0,
      steer: mode === 'Walk' ? 0 : arrows + (mode === 'Fly' ? 0 : lateral),
      vertical: Number(down('KeyE')) - Number(down('KeyQ')),
      brake: down('Space'),
      vehicle, obstacles:obstacles.current,shuttle:passenger.bus,
      boost: (mode==='Walk' && running) || down('ShiftLeft', 'ShiftRight'),
    }, dt, terrain, spatial, spatial.covered);
    if (mode === 'Walk') state.heading -= arrows * dt * 1.6;

    const y = movementHeight(mode, state, terrain, spatial);
    time.current += dt;
    const bob = mode === 'Sail' ? .065 * Math.sin(time.current * 2.2) : 0;
    model.current.position.set(state.x, y + bob, state.z);
    model.current.rotation.set(0, state.heading, mode === 'Sail' ? bob * .5 : 0);
    const avatar=actors[0];
    const travel=Math.hypot(state.x-oldX,state.z-oldZ);
    if(mode==='Walk') gait(avatar,travel,dt);

    const facing=mode==='Walk' && travel>.0001 ? Math.atan2(state.x-oldX,state.z-oldZ) : state.heading;
    const turn=facing-avatar.heading;
    avatar.heading=mode==='Walk' ? avatar.heading+Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-18*dt)) : state.heading;
    Object.assign(avatar,{detailed:true,steering:state.steering,profile,outfit,hidden:firstPerson,role:'player',kind:mode==='Drive'?vehicle:'Walk',x:state.x,y,z:state.z});
    player.current={x:state.x,z:state.z,heading:state.heading,speed:mode==='Walk'?travel/Math.max(.001,dt):state.speed,kind:mode==='Walk'?avatar.kind:mode==='Drive'?vehicle:mode,shuttle:passenger.bus};
    if(mode==='Drive'){
      avatar.speed=state.speed;
      const rise=offset=>movementHeight(mode,{
        x:state.x+Math.sin(state.heading)*offset,z:state.z+Math.cos(state.heading)*offset,
      },terrain,spatial);
      chassis(avatar,travel*Math.sign(state.speed),state.steering,rise);
      model.current.position.y=avatar.y+avatar.bob;
    }
    if(mode==='Drive') model.current.rotation.set(avatar.pitch,state.heading,0,'YXZ');
    if(beams.current){
      beams.current.position.set(state.x+Math.sin(state.heading)*2,y+1,state.z+Math.cos(state.heading)*2);
      beams.current.target.position.set(state.x+Math.sin(state.heading)*14,y,state.z+Math.cos(state.heading)*14);
      beams.current.target.updateMatrixWorld();
    }

    if (!lastFocus.current || Math.hypot(state.x - lastFocus.current[0], state.z - lastFocus.current[1]) > 55) {
      lastFocus.current = [state.x, state.z];
      onFocus(lastFocus.current);
    }
    const dx = Math.sin(state.heading), dz = Math.cos(state.heading);
    const distance = mode === 'Sail' ? 10.5 : mode === 'Fly' ? 36 : mode === 'Walk' ? firstPerson?0:5.85 : vehicle==='Microbus' ? 13 : vehicle==='Car' ? 10.5 : 7.8;
    const eye = mode === 'Walk' ? firstPerson?1.66:2.24 : Math.max(3.5, distance * .32);
    let clear=distance;
    if (mode==='Walk'||mode==='Drive') {
      for(let step=.5;step<=distance;step+=.5) {
        if(spatial.blocksBuilding(state.x-dx*step,state.z-dz*step,.22,eye)) { clear=step-.5; break; }
      }
      if(mode==='Walk' && clear<1) avatar.hidden=true;
    }
    chase.current.set(state.x - dx * clear, y + eye, state.z - dz * clear);
    const ground = terrain.heightAt(chase.current.x, chase.current.z);
    chase.current.y = Math.max(chase.current.y, ground + 1.45);
    const blend = 1 - Math.exp(-dt * (mode === 'Walk' ? 16 : mode==='Drive' ? 10 : 7));
    camera.position.lerp(chase.current, blend);
    camera.position.y = Math.max(camera.position.y, terrain.heightAt(camera.position.x, camera.position.z) + 1.35);
    chase.current.set(state.x + dx * 5, y + (mode === 'Walk' ? firstPerson?1.66:1.34 : .22) + Math.tan(look.current.pitch) * 8, state.z + dz * 5);
    target.current.lerp(chase.current, blend);
    camera.lookAt(target.current);
  });

  return <>
    {passenger.bus && <>
      <Actors actors={passenger.riders} night={night}/>
      <Actors actors={[passenger.bus]} night={night} shadows/>
      <group ref={passenger.signs}><BusSigns/>{night && <pointLight position={[0,2.1,0]} intensity={1.8} distance={3}/>}</group>
    </>}
    {night && mode==='Drive' && <spotLight ref={beams} color="#fff3d7" distance={33} intensity={165} angle={.55} penumbra={.47}/>}
    <group ref={model}><Transport mode={mode} />
      {mode==='Drive' && vehicle==='Microbus' && <>
        <BusSigns/>
      </>}</group>
    {(mode==='Walk'||mode==='Drive') && <Actors actors={actors} night={night} shadows/>}
  </>;
}

export function BusSigns(){
  // Public transport plate: white Devanagari on black.
  const [plate]=useState(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=256; canvas.height=80;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#111214'; ctx.fillRect(0,0,256,80);
    ctx.strokeStyle='#f4f1e8'; ctx.lineWidth=4; ctx.strokeRect(6,6,244,68);
    ctx.fillStyle='#f4f1e8'; ctx.textAlign='center'; ctx.font='bold 44px system-ui';
    ctx.fillText('ग १ ख ०४२६',128,56,226);
    return canvas;
  });
  const number=(z,angle)=><mesh position={[0,z>0?.6:.62,z]} rotation={[0,angle,0]}>
    <planeGeometry args={[.42,.126]}/>
    <meshBasicMaterial><canvasTexture attach="map" args={[plate]} colorSpace="srgb"/></meshBasicMaterial>
  </mesh>;
  return <>
    <Sign label="लेकसाइड • हल्लनचोक" position={[0,2.23,-2.607]} angle={Math.PI} width={1.59} height={.19}/>
    <Sign label="LAKESIDE • पोखरा" position={[0,2.41,2.29]} angle={0} width={1.5} height={.17}/>
    {number(2.718,0)}{number(-2.643,Math.PI)}
  </>;
}
