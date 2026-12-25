import { usePassenger } from './usePassenger.js';
import { Sign } from './Facades.jsx';
import { gait } from '../simulation/gait.js';
import { Actors } from './Actors.jsx';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { advanceWalk, groundHeight } from '../geo/movement.js';
import { parseView } from '../geo/view.js';
import { project } from '../geo/projection.js';
import { walkStart } from '../geo/traversal.js';

const keys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);

// The traveller on foot: keyboard, touch and mouse-look walking with a chase or first-person
// camera, handing over to usePassenger while she boards, rides and leaves the microbus.
export function Traversal({ route,signals,reportRide,profile, running, obstacles,player,night, terrain, spatial, onFocus, input }) {
  const [firstPerson,setFirstPerson]=useState(false);
  const [actors]=useState(()=>[{seed:87291,x:0,y:0,z:0,heading:0,phase:0,stride:0,hidden:true}]);
  const pressed = useRef(new Set());
  const camera = useThree(state => state.camera);
  const canvas = useThree(state => state.gl.domElement);
  const location = useRef(null);
  const target = useRef(new Vector3());
  const chase = useRef(new Vector3());
  const lastFocus = useRef(null);
  const look = useRef({ yaw: 0, pitch: 0, pointer: null });
  const riding = useRef(false);
  const passenger=usePassenger({route,terrain,spatial,signals,obstacles,reportRide,camera,look,player,onFocus,profile});

  useEffect(() => {
    function keydown(event) {
      if (event.target.closest?.('input, select, textarea, button, summary, [contenteditable]') ||
          document.querySelector('dialog[open], details[open]:not(.credits), .results') || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.code==='KeyV' && !event.repeat) setFirstPerson(v=>!v);
      if (!keys.has(event.code)) return;
      event.preventDefault();
      pressed.current.add(event.code);
    }
    const keyup = event => pressed.current.delete(event.code);
    const blur = () => { pressed.current.clear(); input.current.clear(); look.current.pointer = null; look.current.yaw = 0; };
    function startLook(event) {
      if (event.button !== 0) return;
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
  }, [input, canvas]);

  useFrame((_, elapsed) => {
    const dt = Math.min(elapsed, .075);
    if (!location.current) {
      const view = parseView(window.location.hash);
      const previous=player.current;
      const start = walkStart(spatial,previous?[previous.x,previous.z]:view && project(view.coordinates));
      if (!spatial.covered(start.x,start.z)) return;
      location.current = { ...start, speed: 0, sideSpeed: 0 };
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
    state.heading += look.current.yaw;
    look.current.yaw = 0;
    const down = (...codes) => codes.some(code => pressed.current.has(code) || input.current.has(code));
    const {x:oldX,z:oldZ}=state;
    advanceWalk(state, {
      forward: Number(down('KeyW', 'ArrowUp')) - Number(down('KeyS', 'ArrowDown')),
      strafe: Number(down('KeyD')) - Number(down('KeyA')),
      boost: running || down('ShiftLeft', 'ShiftRight'),
      shuttle: passenger.bus,
    }, dt, terrain, spatial, spatial.covered);
    state.heading -= (Number(down('ArrowRight')) - Number(down('ArrowLeft'))) * dt * 1.6;

    const y = groundHeight(state, terrain, spatial);
    const avatar=actors[0];
    const travel=Math.hypot(state.x-oldX,state.z-oldZ);
    gait(avatar,travel,dt);
    // The body turns towards where she is actually going, a little behind the camera.
    const facing=travel>.0001 ? Math.atan2(state.x-oldX,state.z-oldZ) : state.heading;
    const turn=facing-avatar.heading;
    avatar.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-18*dt));
    Object.assign(avatar,{detailed:true,profile,outfit:profile.outfit,hidden:firstPerson,role:'player',kind:'Walk',x:state.x,y,z:state.z});
    player.current={x:state.x,z:state.z,heading:state.heading,speed:travel/Math.max(.001,dt),kind:'Walk',shuttle:passenger.bus};

    if (!lastFocus.current || Math.hypot(state.x - lastFocus.current[0], state.z - lastFocus.current[1]) > 55) {
      lastFocus.current = [state.x, state.z];
      onFocus(lastFocus.current);
    }
    // Chase camera behind her shoulder, pulled in where a building would block the view.
    const dx = Math.sin(state.heading), dz = Math.cos(state.heading);
    const distance = firstPerson?0:5.85;
    const eye = firstPerson?1.66:2.24;
    let clear=distance;
    for(let step=.5;step<=distance;step+=.5) {
      if(spatial.blocksBuilding(state.x-dx*step,state.z-dz*step,.22,eye)) { clear=step-.5; break; }
    }
    if(clear<1) avatar.hidden=true;
    chase.current.set(state.x - dx * clear, y + eye, state.z - dz * clear);
    const ground = terrain.heightAt(chase.current.x, chase.current.z);
    chase.current.y = Math.max(chase.current.y, ground + 1.45);
    const blend = 1 - Math.exp(-dt * 16);
    camera.position.lerp(chase.current, blend);
    camera.position.y = Math.max(camera.position.y, terrain.heightAt(camera.position.x, camera.position.z) + 1.35);
    chase.current.set(state.x + dx * 5, y + (firstPerson?1.66:1.34) + Math.tan(look.current.pitch) * 8, state.z + dz * 5);
    target.current.lerp(chase.current, blend);
    camera.lookAt(target.current);
  });

  return <>
    {passenger.bus && <>
      <Actors actors={passenger.riders} night={night}/>
      <Actors actors={[passenger.bus]} night={night} shadows/>
      <group ref={passenger.signs}><BusSigns to={passenger.sign}/>{night && <pointLight position={[0,2.1,0]} intensity={1.8} distance={3}/>}</group>
    </>}
    <Actors actors={actors} night={night} shadows/>
  </>;
}

function BusSigns({to}){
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
    <Sign label={to?.nepali?'पोखरा • '+to.nepali:'लेकसाइड • हल्लनचोक'} position={[0,2.23,-2.607]} angle={Math.PI} width={1.59} height={.19}/>
    <Sign label={to?.name?to.name.toUpperCase():'LAKESIDE • पोखरा'} position={[0,2.41,2.29]} angle={0} width={1.5} height={.17}/>
    {number(2.718,0)}{number(-2.643,Math.PI)}
  </>;
}
