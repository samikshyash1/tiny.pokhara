import { Canvas } from '@react-three/fiber';
import { Component, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createTerrain } from './geo/terrain.js';
import { streamChunks } from './geo/vector.js';
import { cameraStart, World } from './world/World.jsx';
import './style.css';

const webglAvailable = (() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
})();

class RenderBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <p role="alert" className="notice">The 3D scene failed to render. Reload to try again.</p>
      : this.props.children;
  }
}

function App() {
  const [terrain, setTerrain] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [reset, setReset] = useState(0);

  useEffect(() => {
    if (!webglAvailable) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function openWorld() {
      try {
        const surface = await createTerrain(signal);
        signal.throwIfAborted();
        setTerrain(surface);
        await streamChunks(signal, chunk => setChunks(previous => [...previous, chunk]), setProgress);
      } catch {
        if (!signal.aborted) {
          controller.abort();
          setError('Pokhara’s geographic data could not load. Check your connection and try again.');
        }
      }
    }
    openWorld();
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setError('');
    setTerrain(null);
    setChunks([]);
    setProgress(null);
    setAttempt(previous => previous + 1);
  }

  const status = !webglAvailable ? 'This 3D world requires a browser with WebGL 2.'
    : error || (!terrain ? 'Loading elevation…'
      : !progress || progress.complete < progress.total
        ? `Loading streets and buildings${progress ? ` · ${progress.complete}/${progress.total}` : '…'}`
        : progress.failures
          ? `${progress.failures} of ${progress.total} city tiles could not load.` : '');

  return (
    <main className="relative isolate h-dvh overflow-hidden">
      {terrain && (
        <RenderBoundary>
          <div className="absolute inset-0" role="region" aria-label="Interactive 3D miniature of Pokhara">
            <Canvas frameloop="demand" dpr={[1, 1.5]} camera={{ position: cameraStart, fov: 43, near: 3, far: 60000 }}
              fallback={<p className="notice">The browser could not open a WebGL canvas.</p>}>
              <World terrain={terrain} chunks={chunks} reset={reset} />
            </Canvas>
          </div>
        </RenderBoundary>
      )}
      <header className="brand absolute left-4 top-4 sm:left-6 sm:top-6">
        <span lang="ne">सानो पोखरा</span>
        <h1>Tiny Pokhara</h1>
      </header>
      {status && (
        <div className="notice" role="status">
          <p>{status}</p>
          {(error || progress?.failures > 0) && <button type="button" onClick={retry}>Retry</button>}
        </div>
      )}
      {terrain && (
        <div className="controls absolute bottom-11 left-4 flex flex-wrap items-center gap-3 sm:left-6">
          <button type="button" onClick={() => setReset(value => value + 1)}>Reset camera</button>
          <span>Drag to orbit · Scroll or pinch to zoom</span>
        </div>
      )}
      <footer className="attribution absolute bottom-0 right-0">
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
        <a href="https://openfreemap.org/">OpenFreeMap</a>
        <a href="https://openmaptiles.org/">© OpenMapTiles</a>
        <a href="https://mapterhorn.com/attribution/">Elevation sources</a>
      </footer>
    </main>
  );
}

createRoot(document.querySelector('#root')).render(<App />);
