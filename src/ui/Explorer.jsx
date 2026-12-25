import { defaults,mixer } from '../simulation/audio.js';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Actions } from './Actions.jsx';
import { searchPlaces } from '../geo/search.js';
import { condition, presets, icon, nepali } from '../weather.js';
import { saveSong, loadSong } from './song.js';
import { landmarkPlaces } from '../geo/places.js';
import { catchBus, fastForward } from '../world/usePassenger.js';
import { rideTarget } from '../geo/rides.js';

const distance=m=>m<1000?Math.round(m/10)*10+' m':(m/1000).toFixed(1)+' km';

const modes = ['Walk', 'Bus'];
const categories = {
  Banks:/bank|atm/i,
  Streets:/road|street/i,
  Chowks:/square|junction|roundabout/i,
  Neighborhoods:/neighbou?rhood|suburb|locality|village/i,
  Markets:/market/i,
  Cafes:/cafe/i,
  Colleges:/college|university/i,
  Restaurants: /restaurant|cafe|fast.food|food_court/i,
  Hotels: /hotel|lodging|guest_house|hostel/i,
  Temples: /temple|shrine|worship|religion|stupa|monastery/i,
  Schools: /school|college|university/i,
  Hospitals: /hospital|clinic|health/i,
  Attractions: /attraction|viewpoint|monument|airport|lake|waterfront|cave|waterfall|gorge|dock|museum/i,
  Parks: /park|garden|playground/i,
  Shopping: /shop|mall|supermarket|marketplace|grocery/i,
};

const clock=()=>new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Kathmandu',hour:'numeric',minute:'2-digit'}).format(new Date());
const timeOf=value=>value?.slice(11,16)??'–';

// Live Pokhara clock and weather, like a phone's lock screen.
function WeatherChip({ weather }) {
  const [now,setNow]=useState(clock);
  useEffect(()=>{ const t=window.setInterval(()=>setNow(clock()),15000); return ()=>window.clearInterval(t); },[]);
  return <details className="weather-chip">
    <summary title="Pokhara right now">
      <span aria-hidden="true">{weather?icon(weather.weather_code,weather.is_day!==0):'◷'}</span>{now}
      {weather && <b>{Math.round(weather.temperature_2m)}°</b>}
    </summary>
    <div className="option-panel">
      <strong>Pokhara now · पोखरा अहिले</strong>
      {weather ? <dl>
        <dt>Sky</dt><dd>{condition(weather.weather_code)} · {nepali[condition(weather.weather_code)]}</dd>
        <dt>Feels like</dt><dd>{Math.round(weather.apparent_temperature??weather.temperature_2m)}°C</dd>
        {Number.isFinite(weather.high) && <><dt>Today</dt><dd>{Math.round(weather.low)}° – {Math.round(weather.high)}°C</dd></>}
        <dt>Humidity</dt><dd>{weather.relative_humidity_2m??'–'}%</dd>
        <dt>Wind</dt><dd>{Math.round(weather.wind_speed_10m??0)} km/h</dd>
        <dt>Rain</dt><dd>{weather.precipitation??0} mm</dd>
        <dt>Sunrise · Sunset</dt><dd>{timeOf(weather.sunrise)} · {timeOf(weather.sunset)}</dd>
      </dl> : <p>Live weather is unavailable right now.</p>}
      <small>When it rains in Pokhara, it rains here too. <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></small>
    </div>
  </details>;
}

const placeKey = place => place.id ?? `${place.name}:${place.coordinates.map(value => value.toFixed(4)).join(',')}`;

function Search({ places, placesLoading, placesIncomplete, onSelect, visited, startTour }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState(false);
  const panel = useRef(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event) {
      if (!panel.current?.contains(event.target)) setOpen(false);
    }
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [open]);
  const results = useMemo(() => {
    return open ? searchPlaces(places, query, categories[category]) : [];
  }, [places, query, category, open]);

  function choose(place) {
    onSelect(place);
    document.activeElement?.blur();
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="place-search" ref={panel}>
      <form onSubmit={event => { event.preventDefault(); if (results[0]) choose(results[0]); }}>
        <input type="search" aria-label="Search places" placeholder="Search Pokhara" value={query}
          onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true); }}
          onKeyDown={event => { if(event.key==='Escape'){ event.stopPropagation(); setOpen(false); event.currentTarget.blur(); } }} />
        <select aria-label="Place category" value={category}
          onChange={event => { setCategory(event.target.value); setOpen(true); }}>
          <option value="">All places</option>
          {Object.keys(categories).map(name => <option key={name}>{name}</option>)}
        </select>
      </form>

      {open && (
        <div className="results">
          <button type="button" onClick={() => setOpen(false)}>Close results</button>
          {!query && !category && <>
            <small className="results-heading">Landmarks · {visited.length}/{landmarkPlaces.length} visited</small>
            <button type="button" className="feature" onClick={()=>{ setOpen(false); document.activeElement?.blur(); startTour(); }}>
              <span aria-hidden="true">▷</span>Take the tour<small>{landmarkPlaces.length} stops · about 3 min</small></button>
            <button type="button" className="feature" onClick={()=>choose(landmarkPlaces[Math.floor(Math.random()*landmarkPlaces.length)])}>
              <span aria-hidden="true">✦</span>Surprise me<small>Go to a random landmark</small></button>
          </>}
          {results.map(place => <button type="button" key={place.id ?? `${place.name}:${place.coordinates.join(',')}`} onClick={() => choose(place)}>
            {visited.includes(place.id) && <span className="seen" title="Visited">✓</span>}{place.name}
            <small>{place.nepali?place.nepali+' · ':''}{place.category.replaceAll('_', ' ')}{place.address?' · '+place.address:''}</small>
          </button>)}
          {!results.length && <p role="status">{placesLoading ? 'Still loading mapped places…'
            : placesIncomplete ? 'No matches in the available places.' : 'No matching places.'}</p>}
        </div>
      )}
    </div>
  );
}

export function Explorer({ here, guide, setGoal=()=>{}, rain, visited, visit, ride, listener, obstacles, running, setRunning, route,directions,places, placesLoading, placesIncomplete, detail, onSelect, onClose, mode, setMode, input, reset, layers, setLayers, weather, hour, chooseTime, walkReady=true, sceneAvailable, shareView, cameraCommand }) {
  useEffect(()=>{
    function dismiss(event) {
      if(event.key!=='Escape') return;
      if(document.querySelector('.results')) {
        document.querySelector('.results button')?.click();
      } else if(document.querySelector('details[open]:not(.credits)')) {
        document.querySelectorAll('details[open]:not(.credits)').forEach(panel=>panel.open=false);
      } else if(detail) onClose();
      document.querySelector('canvas[tabindex]')?.focus();
    }
    window.addEventListener('keydown',dismiss);
    return ()=>window.removeEventListener('keydown',dismiss);
  },[detail,onClose]);
  // Guided tour: visit each landmark in turn; stops on any click in the city or Esc.
  const [tour,setTour]=useState(-1);
  useEffect(()=>{
    if(tour<0) return;
    const place=landmarkPlaces[tour];
    visit(place.id);
    onSelect(place);
    const next=window.setTimeout(()=>setTour(tour+1<landmarkPlaces.length?tour+1:-1),9000);
    const stop=event=>{ if(event.type!=='keydown'||event.key==='Escape') setTour(-1); };
    window.addEventListener('keydown',stop);
    const canvas=document.querySelector('canvas');
    canvas?.addEventListener('pointerdown',stop);
    return ()=>{ window.clearTimeout(next); window.removeEventListener('keydown',stop); canvas?.removeEventListener('pointerdown',stop); };
  },[tour]);
  const [controlMessage, setControlMessage] = useState('');
  const [sharedUrl, setSharedUrl] = useState('');
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem('tiny-pokhara-favorites') ?? '[]');
      return Array.isArray(saved) ? saved.filter(place => place?.name && Array.isArray(place.coordinates)) : [];
    } catch { return []; }
  });
  const [sound, setSound] = useState(false);
  const audio = useRef(null);
  const say=useCallback((key,options)=>audio.current?.mix.cue?.(key,options)??false,[]);
  const [levels,setLevels]=useState(defaults);
  const [muted,setMuted]=useState(false);
  const [song,setSong]=useState('');
  function pickSong(event){
    const file=event.target.files?.[0];
    if(!file) return;
    setSong(file.name);
    audio.current?.mix.song(URL.createObjectURL(file));
    saveSong(file).catch(error=>console.warn('Song could not be kept on this device',error));
  }
  const onboard=mode==='Walk' && Boolean(ride?.inside);
  useEffect(()=>{
    const apply=()=>audio.current?.mix.set(sound && !document.hidden,
      {...levels,Microbus:muted?0:levels.Microbus},onboard);
    const bus=e=>{
      if(e.code!=='KeyB' || e.repeat || e.metaKey || e.ctrlKey || e.target.closest?.('input,textarea,select') ||
        document.querySelector('dialog[open]') || ride?.locked) return;
      catchBus(); setMode('Walk');
    };
    apply();
    document.addEventListener('visibilitychange',apply);
    window.addEventListener('keydown',bus);
    return ()=>{
      document.removeEventListener('visibilitychange',apply);
      window.removeEventListener('keydown',bus);
    };
  },[onboard,sound,muted,levels,mode,ride?.locked,setMode]);
  // Free the cursor when a ride action appears so the button can be clicked.
  const rideAction=ride?.enabled?ride.action:'';
  useEffect(()=>{
    if(rideAction && document.pointerLockElement) document.exitPointerLock();
  },[rideAction]);
  const favorite = detail && favorites.some(place => placeKey(place) === placeKey(detail));

  useEffect(() => {
    try { window.localStorage.setItem('tiny-pokhara-favorites', JSON.stringify(favorites)); } catch { /* Private storage can be unavailable. */ }
  }, [favorites]);
  useEffect(() => () => { audio.current?.mix.close().catch(() => {}); }, []);

  function closeOtherOptions(event) {
    if (!event.currentTarget.open) {
      if(event.currentTarget.contains(document.activeElement)) document.activeElement.blur();
      return;
    }
    window.dispatchEvent(new window.Event('city-pause'));
    for (const sibling of event.currentTarget.parentElement.querySelectorAll('details[open]')) {
      if (sibling !== event.currentTarget) sibling.open = false;
    }
  }

  function toggleFavorite() {
    setFavorites(previous => favorite ? previous.filter(place => placeKey(place) !== placeKey(detail)) : [...previous, detail]);
  }

  // Entering Pokhara is a user gesture, so the street can be heard straight away.
  const soundOn=useRef(sound);
  soundOn.current=sound;
  useEffect(()=>{
    const start=()=>{ if(!soundOn.current) toggleSound(); };
    window.addEventListener('city-sound',start);
    return ()=>window.removeEventListener('city-sound',start);
  });
  async function toggleSound() {
    try {
      if (!audio.current) {
        const context = new window.AudioContext();
        audio.current = {context,mix:mixer(context,listener,obstacles)};
        loadSong().then(file=>{ if(file){ audio.current?.mix.song(URL.createObjectURL(file)); setSong(file.name??'Your song'); } });
      }
      if (!sound) await audio.current.context.resume();
      setSound(!sound);
    } catch {
      setControlMessage('Sound is unavailable in this browser.');
    }
  }

  async function copyView() {
    shareView.current?.();
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setSharedUrl('');
      setControlMessage('View link copied.');
    } catch {
      setSharedUrl(url);
      setControlMessage('Select the link to copy it.');
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setControlMessage('');
    } catch (error) {
      console.warn('Fullscreen unavailable', error);
      setControlMessage('Fullscreen is unavailable in this browser.');
    }
  }

  function hold(code) {
    const release = () => input.current.delete(code);
    return {
      onPointerDown: event => {
        event.currentTarget.setPointerCapture(event.pointerId);
        input.current.add(code);
      },
      onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release,
    };
  }

  return (
    <>
      {!ride?.locked && <Search places={places} placesLoading={placesLoading} placesIncomplete={placesIncomplete}
        onSelect={place=>{ setTour(-1); if(place.nepali) visit(place.id); onSelect(place); }} visited={visited} startTour={()=>setTour(0)} />}
      {tour>=0 && <button type="button" className="tour" onClick={()=>setTour(-1)}>
        Tour {tour+1}/{landmarkPlaces.length} · {landmarkPlaces[tour].name} <span aria-hidden="true">■</span> Stop</button>}
      <WeatherChip weather={weather}/>
      {detail && <aside className="place-card" aria-label={detail.name}>
        <button className="close-detail" type="button" aria-label="Close place details" onClick={onClose}>×</button>
        <small>{detail.category.replaceAll('_', ' ')}</small>
        <h2>{detail.name}</h2>
        {detail.width && <p>Width {detail.width} m · {detail.widthSource}</p>}
        {detail.address && <p>{detail.address}</p>}
        {detail.architecture && <p>{detail.architecture.family} · {detail.architecture.basis}. Facade details are illustrative.</p>}
        {detail.description && <p>{detail.description}</p>}
        {detail.image && <figure key={detail.image.url}>
          <img src={detail.image.url} alt={detail.name} loading="lazy"
            onError={event => { event.currentTarget.hidden = true; }} />
          <figcaption><a href={detail.image.source} target="_blank" rel="noreferrer">{detail.image.author} · CC BY-SA 4.0</a></figcaption>
        </figure>}
        <p className="coordinates">{detail.coordinates[1].toFixed(5)}° N, {detail.coordinates[0].toFixed(5)}° E</p>
        {Number.isFinite(detail.height) && <p>{detail.heightSource === 'mapped' ? 'Mapped height'
          : detail.heightSource === 'tileset' ? 'Rendered height from map tiles'
            : detail.heightSource === 'levels' ? 'Height estimated from floor count'
              : detail.heightSource === 'footprint' ? 'Height estimated from footprint' : 'Estimated height'} · {detail.height.toFixed(1)} m</p>}
        {detail.nepali && <div className="go-here">
          <button type="button" onClick={()=>{ setGoal(detail); setMode('Walk'); }}>🚶‍♀️ Walk here</button>
          <button type="button" onClick={()=>{ setGoal(detail); catchBus(detail); setMode('Walk'); }}>🚐 Ride the microbus</button>
        </div>}
        {directions && <div className="directions">
          <small>Route from previous position</small>
          <div><button type="button" onClick={()=>directions()}>Walk route</button></div>
          {route && <p role="status">{route.message??(route.distance+' m · about '+route.minutes+' min. Road network only. Start and end gaps '+route.startGap+' m / '+route.endGap+' m.')}</p>}
        </div>}
        <button type="button" className="save-place" aria-pressed={Boolean(favorite)} onClick={toggleFavorite}>
          {favorite ? '★ Saved' : '☆ Save place'}
        </button>
        {detail.source && <a href={detail.source} target="_blank" rel="noreferrer">Place information</a>}
        <a href={`https://www.openstreetmap.org/?mlat=${detail.coordinates[1]}&mlon=${detail.coordinates[0]}#map=18/${detail.coordinates[1]}/${detail.coordinates[0]}`}
          target="_blank" rel="noreferrer">OpenStreetMap</a>
      </aside>}
      {sceneAvailable && mode==='Walk' && <Actions ride={ride} listener={listener} actors={obstacles} say={say} visit={visit}/>}
      {guide && !ride?.locked && <p className={'guide-chip'+(guide.arrived?' arrived':'')} role="status">
        {guide.arrived ? <><b>You are at {guide.name}</b> <span lang="ne">{guide.nepali}</span></> :
          <><span className="arrow" aria-hidden="true" style={{rotate:(-guide.turn)+'rad'}}>↑</span>
            <b>{guide.name}</b> <span>{distance(guide.distance)}</span>{rideTarget(guide.id)?.note && <small>· {rideTarget(guide.id).note}</small>}</>}
        <button type="button" aria-label="Stop guiding" onClick={()=>setGoal(null)}>×</button></p>}
      {ride?.to && ride.inside && <p className="guide-chip riding" role="status">🚐 {ride.arrived?'Arrived':'To'} <b>{ride.to.name}</b>
        {!ride.arrived && Number.isFinite(ride.left) && <span>{distance(ride.left)} left</span>}
        {ride.to.stop && <small>· {ride.to.stop}</small>}
        {ride.canFast && <button type="button" className="fast" aria-pressed={Boolean(ride.fast)}
          onClick={e=>{e.currentTarget.blur();fastForward(!ride.fast);}}>{ride.fast?'▶ Normal':'⏩ Skip ahead'}</button>}</p>}
      {ride?.failed && <p className="guide-chip" role="alert">{ride.action}</p>}
      {ride && <div className="boarding">
        <button disabled={!ride.enabled} onClick={e=>{e.currentTarget.blur();window.dispatchEvent(new window.Event('shuttle'));}}>
          {ride.enabled && <kbd>F</kbd>} {ride.action}
        </button>
        {ride.inside && <small>Passenger · {sound?'Drag to look around · '+(song?'♫ '+song:'Nepali music on'):'Turn on sound for the music'}</small>}
      </div>}
      {sceneAvailable && !ride?.locked && <nav className="mode-bar" aria-label="Traversal mode">
        {modes.map(name => <button type="button" key={name} aria-pressed={mode==='Walk' && (name==='Bus')===Boolean(ride?.inside)}
          disabled={!walkReady}
          onClick={event => { if(name==='Bus') catchBus(); setMode('Walk'); event.currentTarget.blur(); }}>
          {name==='Bus'?<>Microbus <span lang="ne">माइक्रो</span></>:<>Walk <span lang="ne">हिँड्ने</span></>}</button>)}
      </nav>}
      {sceneAvailable && mode === 'Explore' && <nav className="camera-actions" aria-label="Map navigation">
        <button type="button" aria-label="Zoom in" onClick={() => cameraCommand.current?.('in')}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => cameraCommand.current?.('out')}>−</button>
        <button type="button" aria-label="Orient north" onClick={() => cameraCommand.current?.('north')}>N</button>
        <button type="button" aria-label="Reset camera" onClick={reset}>↺</button>
      </nav>}
      <div className="world-options">
        {here && <span className="here" title="Current street"><svg viewBox="0 0 16 20" aria-hidden="true"><path d="M8 19s6-6.2 6-11A6 6 0 0 0 2 8c0 4.8 6 11 6 11Z"/><circle cx="8" cy="8" r="2.2"/></svg>{here}</span>}
        {rain>0 && <span className="here" title="Shower">{rain>.6?'Heavy rain · झरी':'Light rain · सिमसिमे पानी'}</span>}
        <details className="favorites" onToggle={closeOtherOptions}>
          <summary aria-label="Saved places" title="Saved places">☆</summary>
          <div className="option-panel">
            {favorites.length ? favorites.map(place => <button type="button" key={placeKey(place)} onClick={event => {
              onSelect(place);
              event.currentTarget.closest('details').open = false;
            }}>{place.name}</button>) : <p>No saved places yet.</p>}
          </div>
        </details>
        <button className="sound" type="button" aria-pressed={sound} onClick={event=>{event.currentTarget.blur();toggleSound();}}>{sound ? 'Sound on' : 'Sound off'}</button>
        <details onToggle={closeOtherOptions}>
          <summary title="Audio settings" aria-label="Audio settings">♫</summary>
          <div className="option-panel mixer">
            <strong>{sound?'Audio levels':'Enable sound to listen'}</strong>
            {Object.entries(levels).map(([key,value])=><label key={key}>{key}
              <input aria-label={key+' volume'} type="range" min="0" max="1" step=".05" value={value}
                onChange={event=>setLevels({...levels,[key]:Number(event.target.value)})}/>
            </label>)}
            <button type="button" aria-pressed={muted} onClick={()=>setMuted(!muted)}>Mute microbus</button>
            <label className="song">Bus music <small>{song||'Pick a song from this device'}</small>
              <input type="file" accept="audio/*" onChange={pickSong}/></label>
          </div>
        </details>
        {sceneAvailable && !ride?.locked && <details onToggle={closeOtherOptions}>
          <summary>View</summary>
          <div className="option-panel">
          <strong>Walking pace</strong>
          <div className="time-options" role="group" aria-label="Walking pace">
            {['Walk','Run'].map((pace,i)=><button key={pace} aria-label={pace+' pace'}
              aria-pressed={running===Boolean(i)} onClick={()=>setRunning(Boolean(i))}>{pace}</button>)}
          </div>
          <strong>Time of day</strong>
          <div className="time-options" role="group" aria-label="Time of day">
            {Object.entries(presets).map(([name, value]) =>
              <button type="button" key={name} aria-pressed={!layers.cycle && hour === value}
                onClick={() => chooseTime(value)}>{name}</button>)}
          </div>
          <button type="button" onClick={reset}>Reset view</button>
          <button type="button" disabled={mode !== 'Explore'} onClick={copyView}>Copy view link</button>
          {sharedUrl && <input type="url" className="share-link" aria-label="View link" readOnly
            value={sharedUrl} onFocus={event => event.target.select()} />}
          {document.fullscreenEnabled && <button type="button" onClick={toggleFullscreen}>Fullscreen</button>}
          {controlMessage && <p role="status">{controlMessage}</p>}
          {Object.keys(layers).map(key => <label key={key}>
            <input type="checkbox" checked={layers[key]} onChange={event => {
              const checked = event.target.checked;
              setLayers(previous => ({ ...previous, [key]: checked }));
            }} /> {key === 'cycle' ? 'Day / night cycle' : key==='rain'?'Steady rain':key==='showers'?'Surprise showers':key==='life'?'Pedestrians and traffic':key === 'activity' ? 'Animate clouds and water' : key[0].toUpperCase() + key.slice(1)}
          </label>)}
          </div>
        </details>}
      </div>
      {mode==='Walk' && !ride?.locked && <>
        <p className="mode-hint keys"><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> {running?'Run':'Walk'}</span>
          <span><kbd>Shift</kbd> Run</span><span><kbd>V</kbd> View</span>
          <span><kbd>B</kbd> Microbus</span><span><kbd>N</kbd> Namaste</span><span><kbd>Esc</kbd> Menu</span></p>
        <div className="movement" aria-label="Touch movement controls">
          <button type="button" aria-label="Steer left" {...hold('KeyA')}>◀</button>
          <button type="button" aria-label="Move forward" {...hold('KeyW')}>▲</button>
          <button type="button" aria-label="Move back" {...hold('KeyS')}>▼</button>
          <button type="button" aria-label="Steer right" {...hold('KeyD')}>▶</button>
          <button type="button" aria-pressed={running} onClick={()=>setRunning(!running)}>Run</button>
        </div>
      </>}
    </>
  );
}
