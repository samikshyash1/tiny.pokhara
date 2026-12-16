import { Canvas } from '@react-three/fiber';
import { cameraStart, World } from './World.jsx';

export default function Scene(props) {
  const { layers, mode } = props;
  return (
    <Canvas frameloop={mode === 'Explore' && !layers.activity && !layers.life && !layers.rain ? 'demand' : 'always'}
      shadows={layers.shadows && !props.night}
      onCreated={({ gl }) => {
        gl.domElement.tabIndex = 0;
        gl.domElement.setAttribute('aria-label', '3D map. Use the arrow keys to pan.');
      }}
      dpr={[1, 1.25]} camera={{ position: cameraStart, fov: 43, near: .65, far: 115000 }}
      fallback={<p className="notice">The browser could not open a WebGL canvas.</p>}>
      <World {...props} />
    </Canvas>
  );
}
