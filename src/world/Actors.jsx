import { anatomy,limits,finish } from './anatomy.js';
import { bodywork,bodyworkLimits,bodyworkFinish } from './bodywork.js';

const sculpted={...anatomy,...bodywork};
const counts={...limits,...bodyworkLimits};
const finishes={...finish,...bodyworkFinish};
import { vehicle } from '../simulation/vehicles.js';
import { useFrame } from '@react-three/fiber';
import { useMemo,useRef } from 'react';
import { Color,Object3D } from 'three';
import { person,distantPerson,isGirl } from '../simulation/people.js';

export function Actors({actors,update,night,shadows=false}) {
  const body=useRef({});
  const glass=useRef(),ring=useRef();
  const boxes=useRef(),round=useRef(),wheel=useRef(),lit=useRef();
  const [base,part,color]=useMemo(()=>[new Object3D(),new Object3D(),new Color()],[]);
  const elapsed=useRef(0);
  const palette=useMemo(()=>new Map(),[]);
  useFrame(({camera},delta)=>{
    elapsed.current+=delta;
    // Player input remains frame-rate driven. Bound background simulation to 30 Hz.
    const dt=update && elapsed.current<1/30 ? 0 : Math.min(.075,elapsed.current);
    if(dt) elapsed.current=0;
    if(update && !dt && boxes.current.userData.drawn) return;
    boxes.current.userData.drawn=true;
    const meshes={...body.current,glass:glass.current,ring:ring.current,box:boxes.current,round:round.current,wheel:wheel.current,lit:lit.current};
    for(const mesh of Object.values(meshes)) mesh.count=0;
    function draw(shape,x,y,z,w,h,d,tint,pitch=0,roll=0,yaw=0) {
      const mesh=meshes[shape];
      if(mesh.count>=mesh.instanceMatrix.count) return;
      part.position.set(x,y,z);
      part.rotation.set(pitch,yaw,roll,'YXZ');
      part.scale.set(w,h,d);
      part.updateMatrix();
      part.matrix.premultiply(base.matrix);
      mesh.setMatrixAt(mesh.count,part.matrix);
      if(!palette.has(tint)) palette.set(tint,color.set(tint).clone());
      mesh.setColorAt(mesh.count++,palette.get(tint));
    }
    for(const actor of actors) {
      if(dt) update?.(actor,dt);
      if(actor.hidden) continue;
      base.position.set(actor.x,actor.y,actor.z);
      const distance=base.position.distanceToSquared(camera.position);
      if(update && distance>550*550) continue;
      base.rotation.set(actor.pitch??0,actor.heading,actor.roll??0,'YXZ');
      base.scale.setScalar(actor.scale??1);
      if(actor.kind==='Walk'){
        const girl=isGirl(actor.seed,actor.profile);
        base.scale.x*=girl?.91:.92+(actor.seed%9)*.021;
        if(girl) base.scale.y*=.965;
      }
      base.updateMatrix();
      const car=['Car','Taxi','Delivery','Bus'].includes(actor.kind);
      draw('round',0,.019,0,actor.kind==='Microbus'?2:car?1.95:.67,.043,actor.kind==='Microbus'?5.2:actor.kind==='Bus'?8:car?4.08:actor.kind==='Walk'?.52:1.83,'#393732');
      if(actor.kind!=='Walk') vehicle(draw,actor,night);
      else if(update && distance>55*55) distantPerson(draw,actor);
      else person(draw,actor.seed,actor.phase,actor.stride,actor.role,actor,!update || distance<18*18);
    }
    for(const mesh of Object.values(meshes)) {
      if(!mesh.count) continue;
      for(const attribute of [mesh.instanceMatrix,mesh.instanceColor]){
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0,mesh.count*attribute.itemSize);
        attribute.needsUpdate=true;
      }
    }
  });
  const standard=[boxes,round,wheel,lit,glass,ring].map((ref,i)=>
    <instancedMesh key={i} ref={ref} args={[undefined,undefined,Math.max(1,actors.length)*[actors.length===1?188:114,actors.length===1?72:52,8,8,16,1][i]]} castShadow={shadows && i<3} frustumCulled={false}>
      {i===5?<torusGeometry args={[.45,.052,8,24]}/>:i===1?<sphereGeometry args={actors.length===1?[.5,26,18]:[.5,10,7]}/>:i===2?<cylinderGeometry args={[.5,.5,1,16]}/>:<boxGeometry/>}
      {i===4?<meshStandardMaterial transparent opacity={.22} depthWrite={false} roughness={.14}/>:i===3?<meshBasicMaterial/>:<meshStandardMaterial roughness={.73}/>}
    </instancedMesh>);
  return <>{standard}{Object.entries(sculpted).map(([shape,geometry])=>
    <instancedMesh key={shape} ref={mesh=>{body.current[shape]=mesh;}}
      args={[geometry,undefined,Math.max(1,actors.length)*counts[shape]]}
      frustumCulled={false} castShadow={shadows}>
      <meshStandardMaterial roughness={.8} {...finishes[shape]}/>
    </instancedMesh>)}</>;
}
