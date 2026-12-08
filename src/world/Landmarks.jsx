import { Html } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { landmarkPlaces } from '../geo/places.js';
import { project } from '../geo/projection.js';
import { createLandmark } from './landmarkModels.js';

export const modeledSites = landmarkPlaces.filter(place => place.radius).map(place =>
  ({ ...place, position: project(place.coordinates) }));

function Landmark({ place, terrain, select, near, shadows }) {
  const [x, z] = place.position;
  const geometry = useMemo(() => createLandmark(place.id), [place.id]);
  useLayoutEffect(() => {
    for (const mesh of geometry.children) mesh.castShadow = shadows;
  }, [geometry, shadows]);
  useEffect(() => () => geometry.traverse(object => object.geometry?.dispose()), [geometry]);
  return (
    <group position={[x, terrain.heightAt(x, z), z]}>
      <primitive object={geometry} onClick={select && (event => { if (event.delta > 5) return; event.stopPropagation(); select(place); })} />
      {near && <Html position={[0, 34, 0]} center zIndexRange={[8, 0]}>
        <button type="button" className="scene-pin" onClick={() => select(place)}>{place.name}</button>
      </Html>}
    </group>
  );
}

const markerSites = landmarkPlaces.filter(place => !place.radius).map(place =>
  ({ ...place, position: project(place.coordinates) }));

export function Landmarks({ terrain, select, focus, showPins, shadows }) {
  const visible = showPins
    ? [...modeledSites, ...markerSites]
      .map(place => ({ place, distance: Math.hypot(place.position[0] - focus[0], place.position[1] - focus[1]) }))
      .filter(({ distance }) => distance < 2800)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 4)
      .map(({ place }) => place)
    : [];
  return <>
    {modeledSites.map(place => <Landmark key={place.id} place={place} terrain={terrain}
      select={select} shadows={shadows} near={visible.includes(place)} />)}
    {visible.filter(place => !place.radius).map(place => {
      const [x, z] = place.position;
      return <Html key={place.id} position={[x, terrain.heightAt(x, z) + 25, z]} center zIndexRange={[8, 0]}>
        <button type="button" className="scene-pin" onClick={() => select(place)}>{place.name}</button>
      </Html>;
    })}
  </>;
}
