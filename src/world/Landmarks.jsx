import { Html } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { landmarkPlaces } from '../geo/places.js';
import { project } from '../geo/projection.js';
import { createLandmark } from './landmarkModels.js';

export const modeledSites = landmarkPlaces.filter(place => place.radius).map(place =>
  ({ ...place, position: project(place.coordinates) }));

function Landmark({ place, terrain, select, near }) {
  const [x, z] = place.position;
  const geometry = useMemo(() => createLandmark(place.id), [place.id]);
  useEffect(() => () => geometry.traverse(object => object.geometry?.dispose()), [geometry]);
  return (
    <group position={[x, terrain.heightAt(x, z), z]}>
      <primitive object={geometry} onClick={event => { event.stopPropagation(); select(place); }} />
      {near && <Html position={[0, 34, 0]} center zIndexRange={[8, 0]}>
        <button type="button" className="scene-pin" onClick={() => select(place)}>{place.name}</button>
      </Html>}
    </group>
  );
}

const lakeside = landmarkPlaces.find(place => place.id === 'lakeside');
const [lakesideX, lakesideZ] = project(lakeside.coordinates);

export function Landmarks({ terrain, select, focus, showPins }) {
  return <>
    {modeledSites.map(place => (
      <Landmark key={place.id} place={place} terrain={terrain} select={select}
        near={showPins && Math.hypot(place.position[0] - focus[0], place.position[1] - focus[1]) < 2800} />
    ))}
    {showPins && Math.hypot(lakesideX - focus[0], lakesideZ - focus[1]) < 2200 &&
      <Html position={[lakesideX, terrain.heightAt(lakesideX, lakesideZ) + 26, lakesideZ]} center zIndexRange={[8, 0]}>
        <button type="button" className="scene-pin" onClick={() => select(lakeside)}>{lakeside.name}</button>
      </Html>}
  </>;
}
