import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import { northernTerrain } from '../geo/terrain.js';
import { terrainGeometry, terrainHaze } from './terrainGeometry.js';

export function Mountains() {
  const [mesh,setMesh]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    let geometry;
    northernTerrain(controller.signal).then(grid=>{
      if(controller.signal.aborted) return;
      geometry = terrainGeometry(grid, true);
      setMesh(geometry);
    }).catch(error=>{if(!controller.signal.aborted) console.warn('Skyline unavailable',error);});
    return ()=>{controller.abort();geometry?.dispose();};
  },[]);
  return mesh && <mesh geometry={mesh}><meshStandardMaterial vertexColors flatShading roughness={1} onBeforeCompile={terrainHaze}/></mesh>;
}

export function Rain() {
  const lines=useRef(null);
  const drops=useMemo(()=>{
    const array=new Float32Array(900*6);
    for(let i=0;i<array.length;i+=6){
      const x=Math.random()*34-17,y=Math.random()*24-12,z=Math.random()*34-17;
      array.set([x,y,z,x+.046,y-.48,z],i);
    }
    return array;
  },[]);
  useFrame(({camera},dt)=>{
    lines.current.position.copy(camera.position);
    for(let i=1;i<drops.length;i+=6){
      drops[i]-=Math.min(dt,.075)*13;
      if(drops[i]<-12) drops[i]+=24;
      drops[i+3]=drops[i]-.48;
    }
    lines.current.geometry.attributes.position.needsUpdate=true;
  });
  return <lineSegments ref={lines} frustumCulled={false}>
    <bufferGeometry><bufferAttribute attach="attributes-position" args={[drops,3]}/></bufferGeometry>
    <lineBasicMaterial transparent opacity={.34} depthWrite={false} color="#d6ecfc"/>
  </lineSegments>;
}
