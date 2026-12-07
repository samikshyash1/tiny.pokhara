import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createTerrain } from './geo/terrain.js';
import { createSpatialIndex } from './geo/spatial.js';
import { traversalStart } from './geo/traversal.js';
import { parseView } from './geo/view.js';
import { Explorer } from './ui/Explorer.jsx';
import { fetchWeather } from './weather.js';
import './style.css';

const loadScene = () => import('./world/Scene.jsx');
const Scene = lazy(loadScene);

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

  componentDidCatch(error) {
    console.error('Tiny Pokhara scene error', error);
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
  const [layers, setLayers] = useState({ buildings: true, roads: true, water: true, vegetation: true, landmarks: true, activity: false });
  const input = useRef(new Set());
  const shareView = useRef(null);
  const [spatial] = useState(createSpatialIndex);
  const world = useRef({ terrain: null, loaded: new Set() });
  const places = useMemo(() => chunks.flatMap(chunk => chunk.places), [chunks]);
  const traversalReady = {
    Drive: Boolean(traversalStart('Drive', spatial)),
    Sail: Boolean(traversalStart('Sail', spatial)),
  };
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
    const refresh = () => fetchWeather(controller.signal).then(setWeather).catch(error => {
      if (!controller.signal.aborted) {
        setWeather(null);
        console.warn('Pokhara weather is unavailable', error);
      }
    });
    refresh();
    const timer = window.setInterval(refresh, 15 * 60 * 1000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!webglAvailable) return;
    const controller = new AbortController();
    const { signal } = controller;
    loadScene().catch(error => {
      if (!signal.aborted) console.error('Tiny Pokhara 3D module could not load', error);
    });
    let worker;
    let pending = [];
    let nextProgress;
    let frame = 0;

    function flush() {
      frame = 0;
      if (pending.length) {
        const batch = pending;
        pending = [];
        for (const chunk of batch) {
          world.current.loaded.add(chunk.id);
          spatial.addChunk(chunk);
        }
        setChunks(previous => [...previous, ...batch]);
      }
      if (nextProgress) setProgress(nextProgress);
    }

    const fail = (message, cause) => {
      console.error(message, cause);
      setError(message);
    };
    const vectorError = 'Streets and buildings could not load. Check your connection and retry.';
    try {
      worker = new Worker(new URL('./geo/vector.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.chunk) pending.push(data.chunk);
        if (data.progress) nextProgress = data.progress;
        if (data.error) fail(vectorError, data.error);
        if (data.done || data.error) worker.terminate();
        if (!frame) frame = requestAnimationFrame(flush);
      };
      worker.onerror = event => {
        worker.terminate();
        fail(vectorError, event.message);
      };
      worker.postMessage({ loaded: [...world.current.loaded], focus: parseView(window.location.hash)?.coordinates });
    } catch (error) {
      fail(vectorError, error);
    }

    if (!world.current.terrain) {
      createTerrain(signal).then(surface => {
        if (signal.aborted) return;
        world.current.terrain = surface;
        setTerrain(surface);
      }).catch(error => {
        if (!signal.aborted) fail('Terrain could not load. Check your connection and retry.', error);
      });
    }

    return () => {
      controller.abort();
      worker?.terminate();
      cancelAnimationFrame(frame);
    };
  }, [attempt, spatial]);

  function retry() {
    setError('');
    setProgress({ complete: world.current.loaded.size, total: progress?.total ?? 0, failures: 0 });
    setAttempt(previous => previous + 1);
  }

  const status = !webglAvailable ? 'This 3D world needs WebGL 2. You can still browse landmark information below.'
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
            <Suspense fallback={<p className="notice" role="status">Loading the 3D scene…</p>}>
              <Scene terrain={terrain} chunks={chunks} reset={reset} selected={selected}
                onSelect={choosePlace} mode={mode} layers={layers} input={input}
                night={night} weather={weather} shareView={shareView} spatial={spatial} />
            </Suspense>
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
      <Explorer places={places} detail={detail} onSelect={choosePlace} onClose={() => setDetail(null)}
        mode={mode} setMode={changeMode} input={input} reset={resetCamera} layers={layers} setLayers={setLayers}
        weather={weather} night={night} setNight={() => setLightOverride(!night)} traversalReady={traversalReady} sceneAvailable={Boolean(terrain)} shareView={shareView} />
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
