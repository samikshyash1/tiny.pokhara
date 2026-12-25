import { playerLook } from './simulation/wardrobe.js';
import { activeTiles, loadRecord, snapshot } from './geo/dataset.js';
import { openingFocus } from './geo/config.js';
import { unproject,project } from './geo/projection.js';
import { Component, lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createTerrain } from './geo/terrain.js';
import { createSpatialIndex } from './geo/spatial.js';
import { walkStart } from './geo/traversal.js';
import { parseView } from './geo/view.js';
import { Explorer } from './ui/Explorer.jsx';
import { fetchWeather, presets, isNight, liveRain, tripTimes, pokharaHour } from './weather.js';
import { catchBus } from './world/usePassenger.js';
import { landmarkPlaces } from './geo/places.js';
import { showerPlan } from './simulation/sky.js';
import './style.css';

const loadScene = () => import('./world/Scene.jsx');
const Scene = lazy(loadScene);
const Start=lazy(()=>import('./ui/Start.jsx'));
// One traveller for now: a woman in Nepali cultural dress.
const traveller=playerLook;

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
  const [terrainError, setTerrainError] = useState('');
  const [vectorError, setVectorError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [reset, setReset] = useState(0);
  const router=useRef(null);
  const routeId=useRef(0);
  const routeOrigin=useRef(project(openingFocus));
  const [route,setRoute]=useState(null);
  const [detail, setDetail] = useState(null);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState(()=>parseView(window.location.hash)?'Explore':'Walk');
  const [weather, setWeather] = useState(null);
  const [layers, setLayers] = useState({ buildings: true, roads: true, water: true, vegetation: true, landmarks: true, shadows: false, life:true, rain:false, showers:true, cycle:false, activity: false });
  const obstacles = useRef([]);
  const listener = useRef(null);
  const player = useRef(null);
  const [profile,setProfile]=useState(null);
  // The destination picked on the start screen; the guide chip points to it while walking.
  const [goal,setGoal]=useState(null);
  const [guide,setGuide]=useState(null);
  const [ride,reportRide]=useState(null);
  const [running,setRunning] = useState(false);
  const input = useRef(new Set());
  const shareView = useRef(null);
  const cameraCommand = useRef(null);
  const [spatial] = useState(createSpatialIndex);
  const world = useRef({ terrain: null, loaded: new Map() });
  const [catalog, setCatalog] = useState(null);
  const [version, setVersion] = useState(null);
  const [catalogError, setCatalogError] = useState(false);
  const requestArea = useRef(null);
  const center = useRef(parseView(window.location.hash)?.coordinates ?? openingFocus);
  const reportFocus = useCallback(point => {
    center.current = unproject(...point);
    requestArea.current?.();
  }, []);
  useEffect(()=>{
    world.current.overview=mode==='Explore';
    requestArea.current?.();
  },[mode]);
  const fallbackPlaces = useMemo(() => chunks.flatMap(chunk => chunk.places), [chunks]);
  const places = catalog ?? fallbackPlaces;
  const opening = walkStart(spatial);
  const walkReady = spatial.covered(opening.x, opening.z);
  // Pokhara showers arrive with little warning: cycle drizzle, downpour and easing off.
  const entered=Boolean(profile);
  const [shower,setShower]=useState(0);
  const [forecast,setForecast]=useState('');
  useEffect(()=>{
    if(!layers.showers || !entered){ setShower(0); return; }
    let timer,first=true;
    const run=(plan,i)=>{
      if(i>=plan.length){ first=false; return run(showerPlan(),0); }
      setShower(plan[i].level);
      if(i===1) setForecast('A sudden shower is rolling in · पानी पर्न थाल्यो');
      timer=window.setTimeout(()=>run(plan,i+1),plan[i].seconds*1000);
    };
    run(showerPlan(Math.random,first),0);
    return ()=>window.clearTimeout(timer);
  },[layers.showers,entered]);
  useEffect(()=>{
    if(!forecast) return;
    const timer=window.setTimeout(()=>setForecast(''),6000);
    return ()=>window.clearTimeout(timer);
  },[forecast]);
  // Real rain in Pokhara right now (Open-Meteo) also rains in the city.
  const real=weather?liveRain(weather.weather_code):0;
  const rain=layers.rain?1:Math.max(real,layers.showers?shower:0);
  // Name the street underfoot for the location chip while walking or riding.
  const [here,setHere]=useState('');
  const [visited,setVisited]=useState(()=>{ try{ return JSON.parse(window.localStorage.getItem('tiny-pokhara-visited')??'[]'); }catch{ return []; } });
  const visit=useCallback(id=>setVisited(list=>{
    if(list.includes(id)) return list;
    const next=[...list,id];
    try{ window.localStorage.setItem('tiny-pokhara-visited',JSON.stringify(next)); }catch{ /* storage can be unavailable */ }
    return next;
  }),[]);
  useEffect(()=>{
    if(mode==='Explore'){ setHere(''); return; }
    const timer=window.setInterval(()=>{
      const p=player.current;
      const road=p && spatial.nearestRoad(p.x,p.z,45,true,'Walk')?.road;
      setHere(road?.name ?? '');
      if(p && goal){
        const [x,z]=project(goal.coordinates);
        const distance=Math.hypot(x-p.x,z-p.z);
        if(distance<Math.max(60,(goal.radius??0)*2.5)){ setGuide({...goal,arrived:true}); }
        else {
          const turn=Math.atan2(x-p.x,z-p.z)-p.heading;
          setGuide({...goal,distance,turn:Math.atan2(Math.sin(turn),Math.cos(turn))});
        }
      } else setGuide(null);
      if(p) for(const place of landmarkPlaces){
        const [x,z]=project(place.coordinates);
        if(Math.hypot(p.x-x,p.z-z)<Math.max(70,(place.radius??0)*3)) visit(place.id);
      }
    },1500);
    return ()=>window.clearInterval(timer);
  },[mode,spatial,visit,goal]);
  const [hour,setHour]=useState(presets.Sunrise);
  useEffect(()=>{
    if(!layers.cycle) return;
    const tick=window.setInterval(()=>setHour(h=>(h+.1)%24),1000);
    return ()=>window.clearInterval(tick);
  },[layers.cycle]);
  function chooseTime(value) {
    setLayers(previous => ({ ...previous, cycle: false }));
    setHour(value);
  }

  const choosePlace = useCallback((place, focus = true) => {
    routeOrigin.current=player.current?[player.current.x,player.current.z]:project(center.current);
    routeId.current++;
    setRoute(null);
    setDetail(place);
    if (focus) {
      player.current=null;
      setMode('Explore');
      setSelected({ ...place });
    }
  }, []);
  const changeMode = useCallback(value => {
    input.current.clear();
    if (value === 'Explore') player.current=null;
    if (value !== 'Explore') shareView.current?.();
    setMode(value);
    routeId.current++;
    setRoute(null);
    setSelected(null);
    setDetail(null);
  }, []);
  useEffect(()=>()=>{ router.current?.terminate(); router.current=null; },[version]);
  function directions() {
    if(!version||!detail) return;
    const worker=router.current??=new Worker(new URL('./geo/route.worker.js',import.meta.url),{type:'module'});
    setRoute({message:'Finding a route…'});
    worker.onmessage=({data})=>{
      if(data.id===routeId.current) setRoute(data.result??{message:data.error?'Network data unavailable.':'No connected mapped route nearby.'});
    };
    worker.onerror=()=>setRoute({message:'Routing unavailable.'});
    worker.postMessage({id:++routeId.current,from:routeOrigin.current,to:project(detail.coordinates),version});
  }
  function resetCamera() {
    routeId.current++;
    setRoute(null);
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
    const controller = new AbortController();
    const { signal } = controller;
    let generation = 0;
    let signature;
    const legacy = new URLSearchParams(window.location.search).has('legacy');
    const manifest = legacy ? Promise.resolve(null) : snapshot(signal).catch(() => null);
    manifest.then(async data => {
      if (signal.aborted || !data) return;
      setVersion(data.version);
      try {
        const result = await loadRecord(data.version,'places',signal);
        if (!signal.aborted) { setCatalog(result); setCatalogError(false); }
      } catch {
        if (!signal.aborted) setCatalogError(true);
      }
    });
    if (!webglAvailable) return () => controller.abort();
    loadScene().catch(error => {
      if (!signal.aborted) console.error('Tiny Pokhara 3D module could not load', error);
    });
    let worker;
    const pending = [];
    let nextProgress;
    let frame = 0;

    function flush() {
      frame = 0;
      if (pending.length) {
        const batch = pending.splice(0, 2);
        for (const chunk of batch) {
          world.current.loaded.set(chunk.id,chunk);
          spatial.addChunk(chunk);
        }
        setChunks(previous => [...previous, ...batch]);
      }
      if (pending.length) frame = requestAnimationFrame(flush);
      else if (nextProgress) setProgress(nextProgress);
    }

    const failVector = cause => {
      console.error('Streets and buildings could not load.', cause);
      setVectorError('Streets and buildings could not load. Check your connection and retry.');
    };
    try {
      worker = new Worker(new URL('./geo/vector.worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.generation !== generation) return;
        if (data.chunk) pending.push(data.chunk);
        if (data.progress) nextProgress = data.progress;
        if (data.error) failVector(data.error);
        if (data.error) worker.terminate();
        if (!frame) frame = requestAnimationFrame(flush);
      };
      worker.onerror = event => {
        worker.terminate();
        failVector(event.message);
      };
      manifest.then(data => {
        if (signal.aborted) return;
        const cache = world.current.loaded;
        if (world.current.version !== data?.version) {
          for (const chunk of cache.values()) spatial.removeChunk(chunk);
          cache.clear();
          setChunks([]);
          setCatalog(null);
          setVersion(data?.version ?? null);
          world.current.version = data?.version;
        }
        const update = () => {
          const tiles = activeTiles(center.current,world.current.overview);
          const ids = new Set(tiles.map(t => t.id));
          const key = [...ids].sort().join();
          if (key === signature) return;
          signature = key;
          pending.length = 0;
          nextProgress = null;
          if (data) {
            for (const [id,chunk] of cache) if (!ids.has(id)) {
              spatial.removeChunk(chunk);
              cache.delete(id);
            }
            setChunks([...cache.values()]);
          }
          worker.postMessage({generation:++generation,loaded:[...cache.keys()],focus:center.current,tiles,version:data?.version});
        };
        if (data) requestArea.current = update;
        update();
      });
    } catch (error) {
      failVector(error);
    }

    if (!world.current.terrain) {
      createTerrain(signal,true).then(surface => {
        if (signal.aborted) return;
        world.current.terrain = surface;
        setTerrain(surface);
      }).catch(error => {
        if (signal.aborted) return;
        console.error('Terrain could not load.', error);
        setTerrainError('Terrain could not load. Check your connection and retry.');
      });
    }

    return () => {
      controller.abort();
      requestArea.current = null;
      worker?.terminate();
      cancelAnimationFrame(frame);
    };
  }, [attempt, spatial]);

  function retry() {
    setTerrainError('');
    setVectorError('');
    setProgress(null);
    setAttempt(previous => previous + 1);
  }

  const loadingChunks = webglAvailable && !vectorError && (!progress || progress.complete < progress.total);
  const placesLoading = !catalog && (version ? !catalogError : loadingChunks);
  const placesIncomplete = !catalog && (!webglAvailable || Boolean(vectorError) || progress?.failures > 0 || catalogError);
  const tileFailures = progress?.failures ?? 0;
  const retryAvailable = Boolean(terrainError || vectorError) || catalogError || (!loadingChunks && tileFailures > 0);
  const status = !webglAvailable ? 'This 3D world needs WebGL 2. You can still browse landmark information below.'
    : terrainError || vectorError || (!terrain ? 'Loading elevation…'
      : catalogError ? 'Place index unavailable.' : loadingChunks
        ? `Loading streets and buildings${progress ? ` · ${progress.complete}/${progress.total}` : '…'}`
        : tileFailures ? `${tileFailures} geographic tiles are still unavailable.` : '');

  return (
    <main className="relative isolate h-dvh overflow-hidden" data-mode={mode}>
      {webglAvailable && !profile && <Suspense fallback={<p className="notice">Preparing Pokhara…</p>}>
        <Start ready={Boolean(terrain)} start={({place,time})=>{
          window.dispatchEvent(new window.Event('city-sound'));
          const preset=tripTimes.find(([name])=>name===time)?.[2];
          chooseTime(preset ?? pokharaHour());
          changeMode('Walk');
          setGoal(place??null);
          if(place) catchBus(place);
          setProfile(traveller);}}/>
      </Suspense>}
      {terrain && profile && (
        <RenderBoundary>
          <div className="absolute inset-0" role="region" aria-label="Interactive 3D miniature of Pokhara">
            <Suspense fallback={<p className="notice" role="status">Loading the 3D scene…</p>}>
              <Scene rain={rain} reportRide={reportRide} profile={profile} listener={listener} running={running} hour={hour} route={route} obstacles={obstacles} player={player} terrain={terrain} chunks={chunks} reset={reset} selected={selected}
                onSelect={choosePlace} mode={mode} layers={layers} input={input}
                reportFocus={reportFocus} night={isNight(hour)} shareView={shareView} cameraCommand={cameraCommand} spatial={spatial} />
            </Suspense>
          </div>
        </RenderBoundary>
      )}
      {forecast && profile && <p className="forecast" role="status">{forecast}</p>}
      {status && (
        <div className={terrain ? 'tile-status' : 'notice'} role="status">
          <p>{status}</p>
          {retryAvailable && <button type="button" onClick={retry}>Retry</button>}
        </div>
      )}
      <Explorer here={here} guide={guide} setGoal={setGoal} rain={rain} visited={visited} visit={visit} ride={ride} listener={listener} obstacles={obstacles} running={running} setRunning={setRunning} route={route} directions={version?directions:null} places={places} placesLoading={placesLoading} placesIncomplete={placesIncomplete} detail={detail} onSelect={choosePlace} onClose={() => { routeId.current++;setRoute(null);setDetail(null); setSelected(null); }}
        mode={mode} setMode={changeMode} input={input} reset={resetCamera} layers={layers} setLayers={setLayers}
        weather={weather} hour={hour} chooseTime={chooseTime} walkReady={walkReady} sceneAvailable={Boolean(terrain)} shareView={shareView} cameraCommand={cameraCommand} />
      <Credits local={Boolean(version)} />
    </main>
  );
}

createRoot(document.querySelector('#root')).render(<App />);

function Credits({local}){
  const [expanded,setExpanded]=useState(false);
  const [initial,setInitial]=useState(true);
  useEffect(()=>{
    const timer=window.setTimeout(()=>setInitial(false),8000);
    return ()=>window.clearTimeout(timer);
  },[]);
  return <aside className="credits">
    {initial && !expanded && <a className="credit-start" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>}
    {expanded && <div id="map-credits">
      <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a>
      {local?<><a href="https://download.geofabrik.de/asia/nepal.html">Geofabrik</a><a href="/city/manifest.json">City dataset</a></>:
        <><a href="https://openfreemap.org/">OpenFreeMap</a><a href="https://openmaptiles.org/">© OpenMapTiles</a></>}
      <a href="https://mapterhorn.com/attribution/">Mapterhorn elevation sources</a>
      <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Tilezen fallback</a>
      <a href="https://open-meteo.com/">Weather by Open-Meteo</a>
      <a href="https://commons.wikimedia.org/wiki/File:Colours_on_Phewa_Lake.jpg">“Colours on Phewa Lake” · Arna Bhattacharya, CC BY-SA 4.0</a>
      <a href="https://huggingface.co/rhasspy/piper-voices">Nepali voices · Piper, OpenSLR 43, CC BY-SA 4.0</a>
      <a href="https://freesound.org/s/385127/">Street ambience · YleArkisto, CC BY 4.0</a>
      <a href="https://freesound.org/s/176025/">Bazaar ambience · LukeIRL, CC BY 4.0</a>
      <a href="/audio/README.md">Music and other sounds · Freesound, CC0</a>
    </div>}
    <button type="button" aria-label="Map information and credits" aria-expanded={expanded}
      onClick={()=>{setInitial(false);setExpanded(v=>!v);}}>ⓘ</button>
  </aside>;
}
