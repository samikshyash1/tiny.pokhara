import { landmarkPlaces } from './places.js';
import { project } from './projection.js';
import { search } from './route.js';

// Where the microbus lets riders off for each landmark. Each stop is a node of the
// snapshot's drivable graph (4dca7cd49243-1) on a public road that the Lakeside
// network reaches in both directions. Tal Barahi stands on an island, so riders get
// off at the Barahi boat ghat on the Lakeside shore; Phewa Lake shares that ghat.
const stops = {
  'way/591829986': [5649616172, [83.996649, 28.235955], 'Road below Manipal Teaching Hospital', 'मणिपाल अस्पताल नजिक'],
  'way/503311491': [267557019, [83.965719, 28.203788], '3rd Street, Basundhara Park', 'बसुन्धरा पार्क'],
  lakeside: [7984180199, [83.957195, 28.211258], 'Lakeside Road', 'लेकसाइड सडक'],
  'node/267557051': [267557051, [83.957445, 28.20829], 'Barahi Path junction', 'बराही पथ चोक'],
  hallan: [568516289, [83.95715, 28.2142], 'Camping Chok Road', 'हल्लन चोक'],
  damside: [5672546998, [83.969458, 28.198382], 'Dam Side Marg', 'डामसाइड मार्ग'],
  phewa: [2470816426, [83.95603, 28.208008], 'Barahi boat ghat, Lakeside', 'बराही घाट'],
  talBarahi: [2470816426, [83.95603, 28.208008], 'Barahi boat ghat, Lakeside', 'बराही घाट'],
  pagoda: [1322154098, [83.944264, 28.20045], 'Peace Pagoda Road', 'शान्ति स्तूप सडक'],
  bindhyabasini: [11869115842, [83.984246, 28.238046], 'Lane below Bindhyabasini Temple', 'विन्ध्यवासिनी मन्दिर'],
  pumdikot: [8835146099, [83.931746, 28.198623], 'Pumdikot hill road', 'पुम्दीकोट'],
  matepani: [5639568840, [84.006983, 28.216419], 'Way to Matepani Monastery', 'मातेपानी गुम्बा'],
  sarangkot: [3485963590, [83.947267, 28.247272], 'Sarangkot ridge road', 'सराङकोट'],
  begnas: [4780520761, [84.102195, 28.179949], 'Begnas lakeshore road', 'बेगनास ताल'],
  davisFalls: [3534447074, [83.959734, 28.190326], 'Lane by Davis Falls', 'पाताले छाँगो'],
  gupteshwor: [11497680758, [83.958089, 28.189697], 'Siddhartha Highway, Chhorepatan', 'छोरेपाटन'],
  mahendra: [9433493872, [83.979227, 28.271635], 'Madan Ashrit Marg, Batulechaur', 'बाटुलेचौर'],
  setiGorge: [267660715, [83.989043, 28.245375], 'K.I. Singh Bridge, Bhimkali Patan Marg', 'केआई सिंह पुल'],
  mountainMuseum: [4194852838, [83.9806, 28.188713], 'Lane by the Mountain Museum', 'पर्वतीय संग्रहालय'],
  domesticAirport: [3485057301, [83.980496, 28.201458], 'Lane by the domestic airport', 'आन्तरिक विमानस्थल'],
  airport: [10606436658, [84.014241, 28.182375], 'Airport road', 'विमानस्थल सडक'],
};
const notes = {
  talBarahi: 'Island temple: take a rowing boat from the ghat.',
  phewa: 'Boats leave from the ghat.',
  begnas: 'About 20 km from Lakeside.',
};

// Every landmark the microbus can take a rider to, with its drop-off.
// `walk` is the straight-line distance in metres from the drop-off to the landmark.
export function rideTargets() {
  return landmarkPlaces.map(place => {
    const stop = stops[place.id];
    if (!stop) return { id: place.id, name: place.name, nepali: place.nepali, reachable: false };
    const [node, coordinates, name, nepali] = stop;
    const [x, z] = project(coordinates), [u, v] = project(place.coordinates);
    return { id: place.id, name: place.name, nepali: place.nepali, reachable: true,
      stop: { node, name, nepali, coordinates }, walk: Math.round(Math.hypot(u - x, v - z)), note: notes[place.id] };
  });
}

export function rideTarget(place) {
  const id = typeof place === 'string' ? place : place?.id;
  return rideTargets().find(target => target.id === id && target.reachable) ?? null;
}

const publicRoads = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential',
  'living_street', 'road', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link']);
const onPublicRoad = (node, tags) => node.edges.some(edge => publicRoads.has(tags.get(edge.way)?.highway));

// Drivable path for the microbus from a road near `from` (or from node `fromNode`) to
// node `toNode` (or the public road nearest `to`). `graph` comes from buildGraph(...,'Car')
// and `tags` maps way ids to their tags. Returns steps [[node, x, z, way], ...] where
// `way` is the way travelled to reach that node, plus the tags of those ways.
export function busPath(graph, tags, { from, fromNode, to, toNode }) {
  const nearby = (point, limit, count) => {
    const list = [];
    for (const node of graph.nodes.values()) {
      const d = Math.hypot(node.x - point[0], node.z - point[1]);
      if (d < limit && node.edges.length && onPublicRoad(node, tags)) list.push([d, node]);
    }
    return list.sort((a, b) => a[0] - b[0]).slice(0, count);
  };
  const end = graph.nodes.get(toNode) ?? (to && nearby(to, 400, 1)[0]?.[1]);
  if (!end) return null;
  const starts = graph.nodes.has(fromNode) ? [[0, graph.nodes.get(fromNode)]] : from ? nearby(from, 250, 8) : [];
  for (const [gap, start] of starts) {
    if (start === end) continue;
    const last = search(graph, start, end);
    if (!last) continue;
    const steps = [];
    for (let p = last; p; p = p.previous) steps.push([p.node.id, p.node.x, p.node.z, p.way || null]);
    steps.reverse();
    const ways = {};
    for (const [, , , way] of steps) if (way && !ways[way]) {
      const t = tags.get(way) ?? {};
      ways[way] = { highway: t.highway, lanes: t.lanes, width: t.width, oneway: t.oneway, bridge: t.bridge, name: t.name };
    }
    return { steps, ways, distance: Math.round(last.cost), startGap: Math.round(gap) };
  }
  return null;
}
