import { openingFocus } from './config.js';

const tourism = 'https://tourism.pokharamun.gov.np/packages/cluster';
const lakes = 'https://ntb.gov.np/phewa-%26-cluster-of-9-lakes';

export const landmarks = [
  ['lakeside', 'Lakeside Road', 'Waterfront', openingFocus, 'Baidam runs along the eastern shore of Phewa Lake.', lakes],
  ['phewa', 'Phewa Lake', 'Lake', [83.9387, 28.213], 'Pokhara’s best-known lake, with the island shrine of Tal Barahi near Lakeside.', lakes],
  ['talBarahi', 'Tal Barahi Temple', 'Temple', [83.9536, 28.2075], 'A two-storey shrine dedicated to Ajima, reached by boat from Lakeside.', 'https://ntb.gov.np/en/taal-barahi--kaski', 11],
  ['pagoda', 'World Peace Pagoda', 'Buddhist stupa', [83.94487, 28.20115], 'The white stupa above the lake has four Buddha images facing the cardinal directions.', 'https://ntb.gov.np/world-peace-pagoda', 21],
  ['bindhyabasini', 'Bindhyabasini Temple', 'Temple', [83.9842, 28.2378], 'A white hilltop shrine above Pokhara’s Old Bazaar.', tourism, 11],
  ['pumdikot', 'Pumdikot Shiva Statue', 'Monument', [83.929879, 28.199638], 'A 51-foot seated Shiva figure rises above a white domed pedestal.', tourism, 22],
  ['matepani', 'Matepani Gumba', 'Monastery', [84.007262, 28.216579], 'A Buddhist monastery on a hill in eastern Pokhara.', tourism, 24],
  ['sarangkot', 'Sarangkot Viewpoint', 'Viewpoint', [83.9485, 28.2478], 'A ridge above the valley known for sunrise views of the Annapurna range.', 'https://ntb.gov.np/en/sarangkot'],
  ['begnas', 'Begnas Lake', 'Lake', [84.1024, 28.1765], 'A freshwater lake east of central Pokhara, within the Pokhara lake cluster.', lakes],
  ['davisFalls', 'Davis Falls', 'Waterfall', [83.959239, 28.190081], 'Phewa Lake’s outflow plunges into a rocky channel at Patale Chhango. The marker identifies the falls at surface level.', 'https://www.wikidata.org/wiki/Q37724'],
  ['gupteshwor', 'Gupteshwor Mahadev Cave', 'Cave', [83.957847, 28.189552], 'A cave shrine across the road from Davis Falls. The marker is at the surface; the underground passages are below the terrain mesh.', 'https://gupteshworcave.com.np/'],
  ['mahendra', 'Mahendra Cave', 'Cave', [83.979361, 28.272111], 'A limestone cave in Batulechaur. The marker identifies the vicinity of the entrance.', 'https://tuhat.helsinki.fi/ws/files/96550092/Bats_batsofNepalFieldguide_Acharyaetal.2010.pdf'],
  ['setiGorge', 'Seti River Gorge', 'Gorge', [83.98902, 28.24544], 'The marker is at K.I. Singh Bridge, one of the city’s viewpoints over the narrow Seti gorge.', 'https://trade.ntb.gov.np/wp-content/uploads/2023/04/paradise-pokhara-booklet-2020.pdf#page=19'],
  ['mountainMuseum', 'International Mountain Museum', 'Museum', [83.98106, 28.18931], 'The museum in Ratopairo documents Himalayan mountaineering and mountain communities.', 'https://trade.ntb.gov.np/tourist-destination/pokhara'],
  ['airport', 'Pokhara International Airport', 'Airport', [84.014894, 28.183803], 'Pokhara’s international aerodrome. The marker indicates the published airport reference point.', 'https://e-aip.caanepal.gov.np/_uploads/_pdf/37c05275a077384366cf94dba88b4f79.pdf'],
];
export const landmarkPlaces = landmarks.map(([id, name, category, coordinates, description, source, radius]) =>
  ({ id, name, category, coordinates, description, source, radius }));
