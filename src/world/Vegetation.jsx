import { memo, useLayoutEffect, useRef } from 'react';
import { Color, Object3D } from 'three';

const greens = ['#41684c', '#567b4e', '#63804c'].map(value => new Color(value));

export const Vegetation = memo(function Vegetation({ trees, terrain, geometry, material }) {
  const canopy = useRef(null);
  useLayoutEffect(() => {
    if (!canopy.current) return;
    const dummy = new Object3D();
    for (let i = 0; i < trees.length; i++) {
      const [x, z, height] = trees[i];
      const shape = (Math.abs(Math.imul(Math.round(x), 31) ^ Math.round(z)) % 9) / 8;
      dummy.position.set(x, terrain.heightAt(x, z) + height * .44, z);
      dummy.scale.set(height * (.38 + shape * .52), height * (1.18 - shape * .32), height * (.38 + shape * .48));
      dummy.rotation.set(0, shape * Math.PI * 2, (shape - .5) * .15);
      dummy.updateMatrix();
      canopy.current.setMatrixAt(i, dummy.matrix);
      canopy.current.setColorAt(i, greens[i % greens.length]);
    }
    canopy.current.instanceMatrix.needsUpdate = true;
    canopy.current.instanceColor.needsUpdate = true;
    canopy.current.computeBoundingSphere();
  }, [trees, terrain]);

  return trees.length > 0 && <instancedMesh ref={canopy} args={[geometry, material, trees.length]} />;
});
