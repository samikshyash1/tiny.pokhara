import { openingFocus } from './config.js';

const tourism = 'https://tourism.pokharamun.gov.np/packages/cluster';
const lakes = 'https://ntb.gov.np/phewa-%26-cluster-of-9-lakes';

export const landmarks = [
  ['way/591829986','Manipal Teaching Hospital','Hospital',[83.99738590717956,28.2359914],'Mapped main building. Entrance and architectural details are illustrative.','https://www.openstreetmap.org/way/591829986'],
  ['way/503311491','Basundhara Park','Park',[83.96495441557364,28.2030436],'Mapped park and paths with illustrative planting and seating.','https://www.openstreetmap.org/way/503311491'],
  ['lakeside', 'Lakeside Road', 'Waterfront', openingFocus, 'Baidam runs along the eastern shore of Phewa Lake.', lakes],
  ['node/267557051', 'Barahi Path × Lakeside Marg', 'Junction', [83.9574446,28.2082895], 'Mapped intersection of Barahi Path and Lakeside Marg. The local chowk name is unconfirmed.', 'https://www.openstreetmap.org/node/267557051'],
  ['hallan', 'Hallan Chowk Camping Ground', 'Park', [83.95725, 28.21491], 'The mapped camping ground near Hallan Chowk in Lakeside.', 'https://www.openstreetmap.org/way/403057266'],
  ['damside', 'Damside', 'Neighborhood', [83.96944, 28.19861], 'The Damside neighborhood near the southeastern end of Phewa Lake.', 'https://openjicareport.jica.go.jp/pdf/12264529_02.pdf#page=150'],
  ['phewa', 'Phewa Lake', 'Lake', [83.9387, 28.213], 'Pokhara’s best-known lake, with the island shrine of Tal Barahi near Lakeside.', lakes],
  ['talBarahi', 'Tal Barahi Temple', 'Temple', [83.9536, 28.2075], 'A tiered pagoda shrine dedicated to Ajima, reached by boat from Lakeside. The photo shows the temple before reconstruction.', 'https://ntb.gov.np/en/taal-barahi--kaski', 11],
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
  ['domesticAirport', 'Pokhara Domestic Airport', 'Airport', [83.9812, 28.20062], 'The domestic aerodrome at the older Pokhara airport site.', 'https://e-aip.caanepal.gov.np/_uploads/_pdf/049215eb30ce9620f880d6d113a0449c.pdf#page=10'],
  ['airport', 'Pokhara International Airport', 'Airport', [84.014894, 28.183803], 'Pokhara’s international aerodrome. The marker indicates the published airport reference point.', 'https://e-aip.caanepal.gov.np/_uploads/_pdf/37c05275a077384366cf94dba88b4f79.pdf'],
];
const aliases = {
  'way/591829986':['मणिपाल शिक्षण अस्पताल'],
  damside: ['Dam Side', 'डामसाइड'],
  'way/503311491':['बासुनधारा पार्क'],
  hallan: ['Hallan Chok', 'Camping Chowk'],
  phewa: ['Fewa Lake', 'Phewa Tal', 'फेवा ताल'],
  talBarahi: ['Taal Barahi', 'तालबाराही'],
  pagoda: ['Shanti Stupa', 'शान्ति स्तूप'],
  davisFalls: ['Devis Falls', 'Devi’s Falls', 'Patale Chhango', 'पाताले छाँगो'],
  airport: ['Pokhara Airport', 'PIA', 'VNPR'],
  domesticAirport: ['Pokhara Airport', 'VNPK'],
  sarangkot: ['Sarankot', 'सराङकोट'],
};

const nepali = {
  'way/591829986': 'मणिपाल शिक्षण अस्पताल', 'way/503311491': 'बसुन्धरा पार्क', lakeside: 'लेकसाइड सडक',
  'node/267557051': 'बराही पथ चोक', hallan: 'हल्लन चोक', damside: 'डामसाइड', phewa: 'फेवा ताल',
  talBarahi: 'ताल बाराही मन्दिर', pagoda: 'विश्व शान्ति स्तूप', bindhyabasini: 'विन्ध्यवासिनी मन्दिर',
  pumdikot: 'पुम्दीकोट शिव मूर्ति', matepani: 'मातेपानी गुम्बा', sarangkot: 'सराङकोट', begnas: 'बेगनास ताल',
  davisFalls: 'पाताले छाँगो', gupteshwor: 'गुप्तेश्वर महादेव गुफा', mahendra: 'महेन्द्र गुफा',
  setiGorge: 'सेती खोँच', mountainMuseum: 'अन्तर्राष्ट्रिय पर्वतीय संग्रहालय',
  domesticAirport: 'पोखरा आन्तरिक विमानस्थल', airport: 'पोखरा अन्तर्राष्ट्रिय विमानस्थल',
};

const photos = {
  talBarahi: ['a/a0/Barahi_mandir_Pokhara.jpg/250px-Barahi_mandir_Pokhara.jpg', 'Barahi_mandir_Pokhara.jpg', 'Bibek Raj Pandeya'],
  pagoda: ['2/25/World_peace_pagoda_pokhara.jpg/330px-World_peace_pagoda_pokhara.jpg', 'World_peace_pagoda_pokhara.jpg', 'Maxcady007'],
  bindhyabasini: ['7/75/Bindhyabasini_Pokhara.jpg/330px-Bindhyabasini_Pokhara.jpg', 'Bindhyabasini_Pokhara.jpg', 'Elina Parajuli'],
};

export const landmarkPlaces = landmarks.map(([id, name, category, coordinates, description, source, radius]) => {
  const photo = photos[id];
  return { id, name, nepali: nepali[id], category, coordinates, description, source, radius, aliases: aliases[id],
    image: photo && { url: `https://upload.wikimedia.org/wikipedia/commons/thumb/${photo[0]}`,
      source: `https://commons.wikimedia.org/wiki/File:${photo[1]}`, author: photo[2] } };
});
