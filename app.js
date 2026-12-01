const overview = { center: [83.9505, 28.2136], zoom: 13.7, pitch: 59, bearing: -24 };
const places = {
  lakeside: { center: [83.9588, 28.2117], zoom: 16.1, bearing: -32 },
  talBarahi: { center: [83.9478, 28.2095], zoom: 16.2, bearing: 42, label: 'Tal Barahi' },
  pagoda: { center: [83.9459, 28.2013], zoom: 15.8, bearing: 23, label: 'Peace Pagoda' },
  sarangkot: { center: [83.9485, 28.2478], zoom: 15.1, bearing: 155, label: 'Sarangkot' },
};

const terrainSource = 'pokhara-elevation';
const status = document.querySelector('#status');
const terrain = document.querySelector('#terrain');
const share = document.querySelector('#share');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let statusTimer;

function showStatus(message, temporary = false) {
  clearTimeout(statusTimer);
  status.textContent = message;
  status.hidden = !message;
  if (temporary) statusTimer = setTimeout(() => showStatus(''), 2800);
}

function startMap() {
  const map = new maplibregl.Map({
    container: 'map',
    style: 'https://tiles.openfreemap.org/styles/liberty',
    hash: 'view',
    minZoom: 10,
    maxZoom: 19,
    maxPitch: 78,
    ...overview,
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  const loadingTimer = setTimeout(() => {
    showStatus('The map is taking longer to load. Check your connection and reload if needed.');
  }, 14000);

  function flyTo(camera) {
    map.flyTo({ pitch: overview.pitch, ...camera, animate: !reduceMotion.matches });
  }

  function setTerrain(enabled) {
    map.setTerrain(enabled ? { source: terrainSource, exaggeration: 1.15 } : null);
    terrain.setAttribute('aria-pressed', String(enabled));
  }

  map.once('load', () => {
    clearTimeout(loadingTimer);
    showStatus('');

    const layers = map.getStyle().layers;
    const building = layers.find(layer => layer.type === 'fill' && layer['source-layer'] === 'building');
    const extrusion = layers.some(layer => layer.type === 'fill-extrusion' && layer['source-layer'] === 'building');
    if (building && !extrusion) {
      map.addLayer({
        id: 'pokhara-buildings',
        type: 'fill-extrusion',
        source: building.source,
        'source-layer': 'building',
        minzoom: 14.5,
        paint: {
          'fill-extrusion-color': '#d4b592',
          'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 7],
          'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
          'fill-extrusion-opacity': 0.94,
        },
      }, layers.find(layer => layer.type === 'symbol')?.id);
    }

    map.addSource(terrainSource, {
      type: 'raster-dem',
      url: 'https://tiles.mapterhorn.com/tilejson.json',
      encoding: 'terrarium',
      tileSize: 512,
      attribution: '<a href="https://mapterhorn.com/attribution/">© Mapterhorn</a>',
    });
    setTerrain(true);

    for (const button of document.querySelectorAll('[data-place]')) {
      const place = places[button.dataset.place];
      button.addEventListener('click', () => flyTo(place));
      button.disabled = false;

      if (place.label) {
        const marker = document.createElement('button');
        marker.type = 'button';
        marker.className = 'landmark';
        marker.textContent = place.label;
        marker.addEventListener('click', () => flyTo(place));
        new maplibregl.Marker({ element: marker, anchor: 'bottom' })
          .setLngLat(place.center)
          .addTo(map);
      }
    }

    document.querySelector('#reset').disabled = false;
    document.querySelector('#reset').addEventListener('click', () => flyTo(overview));
    terrain.disabled = false;
    terrain.addEventListener('click', () => setTerrain(!map.getTerrain()));
    share.disabled = false;
    share.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        showStatus('View link copied.', true);
      } catch {
        showStatus('Copy the view link from your address bar.', true);
      }
    });
  });
}

try {
  startMap();
} catch {
  showStatus('The map could not start. Check your connection and use a browser with WebGL support.');
}
