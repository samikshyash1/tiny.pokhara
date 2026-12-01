const overview = { center: [83.9505, 28.2136], zoom: 13.7, pitch: 59, bearing: -24 };
const places = {
  lakeside: {
    camera: { center: [83.9588, 28.2117], zoom: 17.2, bearing: -32 },
    name: 'Lakeside',
    category: 'Phewa Lake · Waterfront',
    description: 'Also known as Baidam, Lakeside runs along Phewa Lake’s eastern shore. Cafés, guesthouses and boat launches line the waterfront. On a clear, still day, look for Machhapuchhre reflected in the lake.',
    source: 'https://ntb.gov.np/phewa-%26-cluster-of-9-lakes',
  },
  talBarahi: {
    camera: { center: [83.9536, 28.2075], zoom: 18.5, bearing: 42 },
    name: 'Tal Barahi Temple',
    footprintRadius: 9,
    category: 'Phewa Lake · Hindu temple',
    description: 'A two-storey pagoda sits on a small island in Phewa Lake. The shrine is dedicated to the boar form of the goddess Ajima. Visitors reach the island by boat from Lakeside.',
    source: 'https://ntb.gov.np/en/taal-barahi--kaski',
  },
  pagoda: {
    camera: { center: [83.94487, 28.20115], zoom: 17.6, bearing: 23 },
    name: 'World Peace Pagoda',
    footprintRadius: 23,
    category: 'South of Phewa Lake · Buddhist stupa',
    description: 'This white stupa stands on a hill above the lake’s southern shore. Four Buddha images face the cardinal directions. The hilltop looks out over Phewa Lake and the Annapurna range.',
    source: 'https://ntb.gov.np/world-peace-pagoda',
  },
  bindhyabasini: {
    camera: { center: [83.9842, 28.2378], zoom: 18.1, bearing: 28 },
    name: 'Bindhyabasini Temple',
    footprintRadius: 11,
    category: 'Old Pokhara · Hindu temple',
    description: 'A white, domed shrine crowns a hill above Pokhara’s old bazaar. The municipal tourism guide attributes the temple’s establishment to Siddhi Narayan Shah, the last king of Kaski.',
    source: 'https://tourism.pokharamun.gov.np/packages/cluster?category=temples',
    sourceName: 'Pokhara Tourism',
  },
  pumdikot: {
    camera: { center: [83.929879, 28.199638], zoom: 17.5, bearing: 34 },
    name: 'Pumdikot Shiva Statue',
    footprintRadius: 21,
    category: 'Pumdikot · Hindu monument',
    description: 'A 51-foot seated Mahadev figure rises above a white domed pedestal. The hilltop complex looks out over Pokhara Valley and the Annapurna range.',
    source: 'https://tourism.pokharamun.gov.np/packages/cluster?category=temples',
    sourceName: 'Pokhara Tourism',
  },
  matepani: {
    camera: { center: [84.007262, 28.216579], zoom: 17.5, bearing: 24 },
    name: 'Matepani Gumba',
    footprintRadius: 25,
    category: 'Matepani · Buddhist monastery',
    description: 'A hillside monastery in eastern Pokhara, Matepani Gumba is a place to learn about Buddhist practice. The main hall has a painted facade and a gilded roofline.',
    source: 'https://tourism.pokharamun.gov.np/packages/cluster',
    sourceName: 'Pokhara Tourism',
  },
  sarangkot: {
    camera: { center: [83.9485, 28.2478], zoom: 15.1, bearing: 155 },
    name: 'Sarangkot',
    category: 'Above Pokhara · Hilltop viewpoint',
    description: 'Sarangkot overlooks Pokhara Valley and Phewa Lake. At sunrise on a clear day, the first light reaches the Annapurna peaks while the valley below is still in shadow.',
    source: 'https://ntb.gov.np/en/sarangkot',
  },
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
  const updateMarkers = () => {
    for (const marker of document.querySelectorAll('[data-place-marker]')) {
      marker.classList.toggle('landmark-pin',
        map.getZoom() >= 16.8 && Boolean(places[marker.dataset.placeMarker].footprintRadius));
    }
  };
  map.on('zoom', updateMarkers);

  const loadingTimer = setTimeout(() => {
    showStatus('The map is taking longer to load. Check your connection and reload if needed.');
  }, 14000);

  function flyTo(camera) {
    map.flyTo({ pitch: overview.pitch, ...camera, animate: !reduceMotion.matches });
  }

  const details = document.querySelector('#place-details');
  const title = document.querySelector('#place-title');
  const category = document.querySelector('#place-category');
  const description = document.querySelector('#place-description');
  const source = document.querySelector('#place-source');
  const placeControls = new Map();
  let activePlace;
  let opener;

  function closeDetails() {
    if (!activePlace) return;
    for (const control of placeControls.get(activePlace)) {
      control.setAttribute('aria-expanded', 'false');
    }
    activePlace = undefined;
    details.hidden = true;
  }

  function selectPlace(key, control) {
    closeDetails();
    const place = places[key];
    activePlace = key;
    opener = control;
    title.textContent = place.name;
    category.textContent = place.category;
    description.textContent = place.description;
    source.href = place.source;
    source.textContent = place.sourceName ?? 'Nepal Tourism Board';
    details.hidden = false;
    for (const trigger of placeControls.get(key)) {
      trigger.setAttribute('aria-expanded', 'true');
    }
    title.focus({ preventScroll: true });
    flyTo(place.camera);
  }

  function dismissDetails() {
    closeDetails();
    opener?.focus();
  }

  document.querySelector('#close-place').addEventListener('click', dismissDetails);
  details.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismissDetails();
  });

  function setTerrain(enabled) {
    map.setTerrain(enabled ? { source: terrainSource, exaggeration: 1.15 } : null);
    terrain.setAttribute('aria-pressed', String(enabled));
  }

  map.once('load', () => {
    clearTimeout(loadingTimer);
    showStatus('');

    const layers = map.getStyle().layers;
    const building = layers.find(layer => layer.type === 'fill' && layer['source-layer'] === 'building');
    const extrusion = layers.find(layer => layer.type === 'fill-extrusion' && layer['source-layer'] === 'building');
    const buildingLayer = extrusion ?? building;
    if (buildingLayer) {
      // Reserve only the structures replaced by a detailed landmark model.
      const masks = Object.values(places).filter(place => place.footprintRadius).map(place => {
        const [lng, lat] = place.camera.center;
        const dy = place.footprintRadius / 111320;
        const dx = dy / Math.cos(lat * Math.PI / 180);
        return ['within', { type: 'Polygon', coordinates: [[
          [lng - dx, lat - dy], [lng + dx, lat - dy], [lng + dx, lat + dy],
          [lng - dx, lat + dy], [lng - dx, lat - dy],
        ]] }];
      });
      const height = ['max', ['+', ['coalesce', ['get', 'render_min_height'], 0], 2.8],
        ['coalesce', ['get', 'render_height'], 7]];
      const elevation = ['coalesce', ['get', 'render_min_height'], 0];
      const wallStyle = {
        'fill-extrusion-color': ['interpolate', ['linear'], height,
          4, '#b89b83', 8, '#d6bc9e', 15, '#e1d5b8', 26, '#b9c2b7'],
        'fill-extrusion-height': height,
        'fill-extrusion-base': elevation,
        'fill-extrusion-vertical-gradient': true,
      };
      const firstLabel = layers.find(layer => layer.type === 'symbol')?.id;
      if (extrusion) map.setLayoutProperty(extrusion.id, 'visibility', 'none');
      const source = { source: buildingLayer.source, 'source-layer': 'building' };
      map.addLayer({
        id: 'pokhara-buildings',
        type: 'fill-extrusion',
        ...source,
        minzoom: 14.5,
        paint: wallStyle,
      }, firstLabel);
      map.addLayer({
        id: 'pokhara-roofs',
        type: 'fill-extrusion',
        ...source,
        minzoom: 16,
        paint: {
          'fill-extrusion-color': ['interpolate', ['linear'], height,
            4, '#9a5947', 9, '#b78061', 16, '#728787', 26, '#889291'],
          'fill-extrusion-base': height,
          'fill-extrusion-height': ['+', height, 0.32],
        },
      }, firstLabel);
      import('./landmarks.mjs').then(({ addLandmarks }) => {
        addLandmarks(map, places, firstLabel);
        for (const id of ['pokhara-buildings', 'pokhara-roofs']) {
          map.setFilter(id, ['!', ['any', ...masks]]);
        }
      }).catch(error => console.warn('Landmark models could not load:', error));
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
      const key = button.dataset.place;
      const place = places[key];
      button.disabled = false;
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'landmark';
      marker.textContent = button.textContent;
      marker.dataset.placeMarker = key;
      const controls = [button, marker];
      placeControls.set(key, controls);
      for (const control of controls) {
        control.setAttribute('aria-controls', 'place-details');
        control.setAttribute('aria-expanded', 'false');
        control.addEventListener('click', () => selectPlace(key, control));
      }
      new maplibregl.Marker({ element: marker, anchor: 'bottom' })
        .setLngLat(place.camera.center)
        .addTo(map);
    }

    updateMarkers();

    document.querySelector('#reset').disabled = false;
    document.querySelector('#reset').addEventListener('click', () => {
      closeDetails();
      flyTo(overview);
    });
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
