import { useLayoutEffect, useMemo, useRef } from 'react';
import { Color, Object3D } from 'three';

// Each row gives position, dimensions, yaw, colour and optional pitch/roll.
export function Instances({rows,shape='box',glow=false,shadows=false}) {
  const mesh=useRef(null);
  const temp=useMemo(()=>new Object3D(),[]);
  useLayoutEffect(()=>{
    if (!rows.length) return;
    const object=mesh.current;
    const color=new Color();
    rows.forEach(([x,y,z,w,h,d,yaw,tint,pitch=0,roll=0],i)=>{
      temp.position.set(x,y,z);
      temp.rotation.set(pitch,yaw,roll,'YXZ');
      temp.scale.set(w,h,d);
      temp.updateMatrix();
      object.setMatrixAt(i,temp.matrix);
      object.setColorAt(i,color.set(tint));
    });
    object.instanceMatrix.needsUpdate=true;
    object.instanceColor.needsUpdate=true;
    object.computeBoundingSphere();
  },[rows,temp]);
  if (!rows.length) return null;
  return <instancedMesh ref={mesh} args={[undefined,undefined,rows.length]} castShadow={shadows} receiveShadow={shadows}>
    {shape==='umbrella'?<coneGeometry args={[.5,1,10]}/>:shape==='torus'?<torusGeometry args={[.42,.08,6,18]}/>:shape==='box'?<boxGeometry/>:shape==='round'?<sphereGeometry args={[.5,10,8]}/>:<cylinderGeometry args={[.5,.5,1,12]}/>}
    {glow?<meshBasicMaterial/>:<meshStandardMaterial roughness={.8}/>}
  </instancedMesh>;
}
