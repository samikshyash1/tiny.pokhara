import { Canvas } from '@react-three/fiber';
import { cameraStart, World } from './World.jsx';

export default function Scene(props) {
  const { layers, mode } = props;
  return (
    <Canvas frameloop={mode === 'Explore' && !layers.activity ? 'demand' : 'always'}
      dpr={[1, 1.25]} camera={{ position: cameraStart, fov: 43, near: .65, far: 60000 }}
      fallback={<p className="notice">The browser could not open a WebGL canvas.</p>}>
      <World {...props} />
    </Canvas>
  );
}
