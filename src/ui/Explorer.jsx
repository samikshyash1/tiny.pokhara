import { useMemo, useState } from 'react';
import { landmarkPlaces } from '../geo/places.js';
import { condition } from '../weather.js';

const modes = ['Explore', 'Walk', 'Drive', 'Sail', 'Fly'];
const categories = {
  Restaurants: /restaurant|cafe|fast.food|food_court/i,
  Hotels: /hotel|lodging|guest_house|hostel/i,
  Temples: /temple|shrine|worship|religion|stupa|monastery/i,
  Schools: /school|college|university/i,
  Hospitals: /hospital|clinic|health/i,
  Attractions: /attraction|viewpoint|monument|airport|lake|waterfront|cave|waterfall|gorge|dock|museum/i,
  Parks: /park|garden|playground/i,
  Shopping: /shop|mall|supermarket|marketplace|grocery/i,
};

function Search({ places, placesLoading, placesIncomplete, onSelect }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    if (!open) return [];
    const normalized = query.trim().toLowerCase();
    const candidates = normalized || category ? [...landmarkPlaces, ...places] : landmarkPlaces;
    const seen = new Set();
    const matches = [];
    for (const place of candidates) {
      const label = place.name.toLowerCase();
      const key = `${label}:${place.coordinates.map(value => value.toFixed(3)).join(',')}`;
      if (!label.includes(normalized) || category && !categories[category].test(place.category) || seen.has(key)) continue;
      seen.add(key);
      matches.push(place);
      if (matches.length === 18) break;
    }
    return matches;
  }, [places, query, category, open]);

  function choose(place) {
    onSelect(place);
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="place-search">
      <form onSubmit={event => { event.preventDefault(); if (results[0]) choose(results[0]); }}>
        <input type="search" aria-label="Search places" placeholder="Search Pokhara" value={query}
          onFocus={() => setOpen(true)} onChange={event => { setQuery(event.target.value); setOpen(true); }}
          onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }} />
        <select aria-label="Place category" value={category}
          onChange={event => { setCategory(event.target.value); setOpen(true); }}>
          <option value="">All places</option>
          {Object.keys(categories).map(name => <option key={name}>{name}</option>)}
        </select>
      </form>
      {!open && <button type="button" className="landmark-shortcut" onClick={() => {
        setCategory('');
        setOpen(true);
      }}>Browse landmarks</button>}
      {open && (
        <div className="results">
          <button type="button" onClick={() => setOpen(false)}>Close results</button>
          {results.map(place => <button type="button" key={place.id ?? `${place.name}:${place.coordinates.join(',')}`} onClick={() => choose(place)}>
            {place.name}<small>{place.category.replaceAll('_', ' ')}</small>
          </button>)}
          {!results.length && <p role="status">{placesLoading ? 'Still loading mapped places…'
            : placesIncomplete ? 'No matches in the available places.' : 'No matching places.'}</p>}
        </div>
      )}
    </div>
  );
}

export function Explorer({ places, placesLoading, placesIncomplete, detail, onSelect, onClose, mode, setMode, input, reset, layers, setLayers, weather, night, setNight, traversalReady, sceneAvailable, shareView, cameraCommand }) {
  const [controlMessage, setControlMessage] = useState('');
  const [sharedUrl, setSharedUrl] = useState('');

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
      <Search places={places} placesLoading={placesLoading} placesIncomplete={placesIncomplete} onSelect={onSelect} />
      {detail && <aside className="place-card" aria-label={detail.name}>
        <button className="close-detail" type="button" aria-label="Close place details" onClick={onClose}>×</button>
        <small>{detail.category.replaceAll('_', ' ')}</small>
        <h2>{detail.name}</h2>
        {detail.description && <p>{detail.description}</p>}
        <p>{detail.coordinates[1].toFixed(5)}° N, {detail.coordinates[0].toFixed(5)}° E</p>
        {Number.isFinite(detail.height) && <p>{detail.heightSource === 'mapped' ? 'Mapped height'
          : detail.heightSource === 'tileset' ? 'Rendered height from map tiles'
            : detail.heightSource === 'levels' ? 'Height estimated from floor count' : 'Estimated height'} · {detail.height.toFixed(1)} m</p>}
        {detail.source && <a href={detail.source} target="_blank" rel="noreferrer">Place information</a>}
        <a href={`https://www.openstreetmap.org/?mlat=${detail.coordinates[1]}&mlon=${detail.coordinates[0]}#map=18/${detail.coordinates[1]}/${detail.coordinates[0]}`}
          target="_blank" rel="noreferrer">OpenStreetMap</a>
      </aside>}
      {sceneAvailable && <nav className="mode-bar" aria-label="Traversal mode">
        {modes.map(name => <button type="button" key={name} aria-pressed={name === mode} disabled={traversalReady[name] === false}
          onClick={event => { setMode(name); event.currentTarget.blur(); }}>{name}</button>)}
      </nav>}
      {sceneAvailable && mode === 'Explore' && <nav className="camera-actions" aria-label="Map navigation">
        <button type="button" aria-label="Zoom in" onClick={() => cameraCommand.current?.('in')}>+</button>
        <button type="button" aria-label="Zoom out" onClick={() => cameraCommand.current?.('out')}>−</button>
        <button type="button" aria-label="Orient north" onClick={() => cameraCommand.current?.('north')}>N</button>
      </nav>}
      {sceneAvailable && <div className="world-options">
        {weather && <a className="weather" href="https://open-meteo.com/" title={`Open-Meteo · ${weather.time} Nepal time`}>
          {Math.round(weather.temperature_2m)}°C · {condition(weather.weather_code)}
        </a>}
        <details>
          <summary>View controls</summary>
          <button type="button" onClick={reset}>Reset view</button>
          <button type="button" aria-pressed={night} onClick={setNight}>Night</button>
          <button type="button" disabled={mode !== 'Explore'} onClick={copyView}>Copy view link</button>
          {sharedUrl && <input type="url" className="share-link" aria-label="View link" readOnly
            value={sharedUrl} onFocus={event => event.target.select()} />}
          {document.fullscreenEnabled && <button type="button" onClick={toggleFullscreen}>Fullscreen</button>}
          {controlMessage && <p role="status">{controlMessage}</p>}
          {Object.keys(layers).map(key => <label key={key}>
            <input type="checkbox" checked={layers[key]} onChange={event => {
              const checked = event.target.checked;
              setLayers(previous => ({ ...previous, [key]: checked }));
            }} /> {key === 'activity' ? 'Animate clouds and water' : key[0].toUpperCase() + key.slice(1)}
          </label>)}
        </details>
      </div>}
      {mode !== 'Explore' && <>
        <p className="mode-hint">W/S move · A/D steer{mode === 'Fly' ? ' · Q/E descend or climb' : ''}</p>
        <div className="movement" aria-label="Touch movement controls">
          <button type="button" aria-label="Steer left" {...hold('KeyA')}>◀</button>
          <button type="button" aria-label="Move forward" {...hold('KeyW')}>▲</button>
          <button type="button" aria-label="Move back" {...hold('KeyS')}>▼</button>
          <button type="button" aria-label="Steer right" {...hold('KeyD')}>▶</button>
          {mode === 'Fly' && <>
            <button type="button" {...hold('KeyQ')}>Descend</button>
            <button type="button" {...hold('KeyE')}>Climb</button>
          </>}
        </div>
      </>}
    </>
  );
}
