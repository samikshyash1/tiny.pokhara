import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D } from 'three';
import { project } from '../geo/projection.js';

const cloudCenters = [[83.936, 28.232], [83.97, 28.255], [84.015, 28.236]].map(project);

export function Atmosphere({ terrain, night, weather, active }) {
  const clouds = useRef(null);
  const cloudCount = weather?.cloud_cover < 25 ? 1 : 3;
  const transforms = useMemo(() => {
    const dummy = new Object3D();
    return cloudCenters.slice(0, cloudCount).flatMap(([x, z], index) =>
      [-1, 0, 1, 2].map((offset, step) => {
        dummy.position.set(x + offset * 210, Math.max(1450, terrain.heightAt(x, z) + 440) + (step % 2) * 40, z + index * 60);
        dummy.scale.set(260 - (step % 2) * 35, 48 + (step % 2) * 32, 132 + step * 14);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      }));
  }, [terrain, cloudCount]);

  useLayoutEffect(() => {
    transforms.forEach((matrix, index) => clouds.current.setMatrixAt(index, matrix));
    clouds.current.instanceMatrix.needsUpdate = true;
    clouds.current.computeBoundingSphere();
  }, [transforms]);

  useFrame((_, delta) => {
    if (active) clouds.current.position.x = (clouds.current.position.x + Math.min(delta, .05) * 4) % 1500;
  });

  return <instancedMesh key={transforms.length} ref={clouds} args={[undefined, undefined, transforms.length]}>
    <sphereGeometry args={[1, 16, 10]} />
    <meshStandardMaterial color={night ? '#687b98' : '#e4ece5'} roughness={.94} />
  </instancedMesh>;
}
