import { Canvas } from '@react-three/fiber';
import { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createTerrain } from './geo/terrain.js';
import { parseView } from './geo/view.js';
import { cameraStart, World } from './world/World.jsx';
import { Explorer } from './ui/Explorer.jsx';
import { fetchWeather } from './weather.js';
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
  const [detail, setDetail] = useState(null);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState('Explore');
  const [weather, setWeather] = useState(null);
  const [lightOverride, setLightOverride] = useState(null);
  const [layers, setLayers] = useState({ buildings: true, roads: true, water: true, landmarks: true, activity: false });
  const input = useRef(new Set());
  const world = useRef({ terrain: null, loaded: new Set() });
  const places = useMemo(() => chunks.flatMap(chunk => chunk.places), [chunks]);
  const tilesReady = Boolean(progress && progress.complete >= progress.total && world.current.loaded.size > 0);
  const night = lightOverride ?? weather?.is_day === 0;

  const choosePlace = useCallback((place, focus = true) => {
    setDetail(place);
    if (focus) {
      setMode('Explore');
      setSelected({ ...place });
    }
  }, []);
  const changeMode = useCallback(value => {
    input.current.clear();
    setMode(value);
    setSelected(null);
    setDetail(null);
  }, []);
  function resetCamera() {
    changeMode('Explore');
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (fragment.has('view')) {
      fragment.delete('view');
      url.hash = fragment.toString();
      window.history.replaceState(window.history.state, '', url);
    }
    setReset(value => value + 1);
  }

  useEffect(() => {
    if (!webglAvailable) return;
    const controller = new AbortController();
    const refresh = () => fetchWeather(controller.signal).then(setWeather).catch(() => {});
    refresh();
    const timer = window.setInterval(refresh, 15 * 60 * 1000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!webglAvailable) return;
    const controller = new AbortController();
    const { signal } = controller;
    const worker = new Worker(new URL('./geo/vector.worker.js', import.meta.url), { type: 'module' });
    let pending = [];
    let nextProgress;
    let frame = 0;

    function flush() {
      frame = 0;
      if (pending.length) {
        const batch = pending;
        pending = [];
        for (const chunk of batch) world.current.loaded.add(chunk.id);
        setChunks(previous => [...previous, ...batch]);
      }
      if (nextProgress) setProgress(nextProgress);
    }

    const fail = () => setError('Pokhara’s geographic data could not load. Check your connection and try again.');
    worker.onmessage = ({ data }) => {
      if (data.chunk) pending.push(data.chunk);
      if (data.progress) nextProgress = data.progress;
      if (data.error) fail();
      if (data.done || data.error) worker.terminate();
      if (!frame) frame = requestAnimationFrame(flush);
    };
    worker.onerror = fail;
    worker.postMessage({ loaded: [...world.current.loaded], focus: parseView(window.location.hash)?.coordinates });

    if (!world.current.terrain) {
      createTerrain(signal).then(surface => {
        if (signal.aborted) return;
        world.current.terrain = surface;
        setTerrain(surface);
      }).catch(() => { if (!signal.aborted) fail(); });
    }

    return () => {
      controller.abort();
      worker.terminate();
      cancelAnimationFrame(frame);
    };
  }, [attempt]);

  function retry() {
    setError('');
    setProgress({ complete: world.current.loaded.size, total: progress?.total ?? 0, failures: 0 });
    setAttempt(previous => previous + 1);
  }

  const status = !webglAvailable ? 'This 3D world requires a browser with WebGL 2.'
    : error || (!terrain ? 'Loading elevation…'
      : !progress || progress.complete < progress.total
        ? `Loading streets and buildings${progress ? ` · ${progress.complete}/${progress.total}` : '…'}`
        : progress.failures
          ? `${progress.failures} geographic tiles are still unavailable.` : '');

  return (
    <main className="relative isolate h-dvh overflow-hidden">
      {terrain && (
        <RenderBoundary>
          <div className="absolute inset-0" role="region" aria-label="Interactive 3D miniature of Pokhara">
            <Canvas frameloop={mode === 'Explore' && !layers.activity ? 'demand' : 'always'} dpr={[1, 1.25]} camera={{ position: cameraStart, fov: 43, near: .65, far: 60000 }}
              fallback={<p className="notice">The browser could not open a WebGL canvas.</p>}>
              <World terrain={terrain} chunks={chunks} reset={reset} selected={selected}
                onSelect={choosePlace} mode={mode} layers={layers} input={input} night={night} weather={weather} />
            </Canvas>
          </div>
        </RenderBoundary>
      )}
      <header className="brand absolute left-4 top-4 sm:left-6 sm:top-6">
        <span lang="ne">सानो पोखरा</span>
        <h1>Tiny Pokhara</h1>
      </header>
      {status && (
        <div className={terrain ? 'tile-status' : 'notice'} role="status">
          <p>{status}</p>
          {(error || progress?.failures > 0) && <button type="button" onClick={retry}>Retry</button>}
        </div>
      )}
      {terrain && <Explorer places={places} detail={detail} onSelect={choosePlace} onClose={() => setDetail(null)}
        mode={mode} setMode={changeMode} input={input} reset={resetCamera} layers={layers} setLayers={setLayers}
        weather={weather} night={night} setNight={() => setLightOverride(!night)} traversalReady={tilesReady} />}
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
