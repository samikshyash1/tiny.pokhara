import { vehicle } from '../simulation/vehicles.js';
import { useFrame } from '@react-three/fiber';
import { useMemo,useRef } from 'react';
import { Color,Object3D } from 'three';
import { person } from '../simulation/people.js';

export function Actors({actors,update,night,shadows=false}) {
  const boxes=useRef(),round=useRef(),wheel=useRef(),lit=useRef();
  const [base,part,color]=useMemo(()=>[new Object3D(),new Object3D(),new Color()],[]);
  useFrame((_,delta)=>{
    const meshes={box:boxes.current,round:round.current,wheel:wheel.current,lit:lit.current};
    for(const mesh of Object.values(meshes)) mesh.count=0;
    function draw(shape,x,y,z,w,h,d,tint,pitch=0,roll=0) {
      const mesh=meshes[shape];
      if(mesh.count>=mesh.instanceMatrix.count) return;
      part.position.set(x,y,z);
      part.rotation.set(pitch,0,roll);
      part.scale.set(w,h,d);
      part.updateMatrix();
      part.matrix.premultiply(base.matrix);
      mesh.setMatrixAt(mesh.count,part.matrix);
      mesh.setColorAt(mesh.count++,color.set(tint));
    }
    for(const actor of actors) {
      update?.(actor,Math.min(delta,.075));
      if(actor.hidden) continue;
      base.position.set(actor.x,actor.y,actor.z);
      base.rotation.set(actor.pitch??0,actor.heading,actor.roll??0,'YXZ');
      base.scale.setScalar(actor.scale??1);
      if(actor.kind==='Walk') base.scale.x*=.92+(actor.seed%9)*.021;
      base.updateMatrix();
      const car=['Car','Taxi','Delivery','Bus'].includes(actor.kind);
      draw('round',0,.019,0,actor.kind==='Microbus'?2:car?1.95:.67,.043,actor.kind==='Microbus'?5.2:actor.kind==='Bus'?8:car?4.08:actor.kind==='Walk'?.52:1.83,'#393732');
      if(actor.kind!=='Walk') vehicle(draw,actor,night);
      else person(draw,actor.seed,actor.phase,actor.stride,actor.role,actor);
    }
    for(const mesh of Object.values(meshes)) {
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
    }
  });
  return [boxes,round,wheel,lit].map((ref,i)=>
    <instancedMesh key={i} ref={ref} args={[undefined,undefined,Math.max(1,actors.length)*(i===0?52:32)]} castShadow={shadows && i<3} frustumCulled={false}>
      {i===1?<sphereGeometry args={[.5,10,7]}/>:i===2?<cylinderGeometry args={[.5,.5,1,16]}/>:<boxGeometry/>}
      {i===3?<meshBasicMaterial/>:<meshStandardMaterial roughness={.73}/>}
    </instancedMesh>);
}
