import { outfits } from './people.js';

export const choices={
  type:['Boy','Girl'], hairstyle:['Short','Side part','Bun','Ponytail','Bob','Braid','Long'],
  outfit:outfits,headwear:['None','Dhaka topi','Bhadgaule topi','Cap'],footwear:['Sneakers','Boots','Casual shoes'],
  accessory:['None','Backpack','Glasses','Pote','Pashmina shawl','Doko basket'],
};
export const colors={
  skin:['#885338','#a36542','#c88b63','#db9f73','#ecba94'],
  hair:['#20191b','#392727','#58342b','#7f5142','#393536'],
  fabric:['#196a79','#b94e49','#f0ba49','#eee5d2','#456e50','#72519d','#263651','#c66a8c','#b3123a','#d8581c'],
};
export const traditional=['Daura suruwal','Kurta suruwal','Saree','Gunyu cholo','Gurung dress'];
export const initial={type:'Boy',skin:colors.skin[2],hair:colors.hair[0],hairstyle:'Short',outfit:'Daura suruwal',
  headwear:'Dhaka topi',footwear:'Casual shoes',fabric:'#eee5d2',accessory:'None'};
// Switching type starts from the traditional dress: daura suruwal and dhaka topi, or gunyu cholo with a pote.
export const traditionalLook={
  Boy:{hairstyle:'Short',outfit:'Daura suruwal',headwear:'Dhaka topi',accessory:'None',fabric:'#eee5d2',footwear:'Casual shoes'},
  Girl:{hairstyle:'Braid',outfit:'Gunyu cholo',headwear:'None',accessory:'Pote',fabric:'#b3123a',footwear:'Casual shoes'},
};

// Nepali name, English note and, for Nepali dress, a Nepali note for each choice.
export const notes={
  'T-shirt':['टि-सर्ट','Everyday wear on Lakeside, usually with a light jacket for cool mornings.'],
  'Shirt & jeans':['सर्ट र जिन्स','The usual look for office workers, shopkeepers and students across Pokhara.'],
  'Kurta suruwal':['कुर्ता सुरुवाल','A long tunic over loose trousers that narrow at the ankle, with a dupatta scarf over the shoulders. The most common daily dress for Nepali women.','दैनिक जीवन र विशेष अवसर दुवैमा लगाइने सजिलो र लोकप्रिय पोसाक।'],
  'Daura suruwal':['दौरा सुरुवाल','The national dress for men. The daura is a closed, knee-length shirt fastened with eight ties. It is worn with fitted suruwal trousers, a dark istakot waistcoat and a dhaka topi.','नेपाली पुरुषको राष्ट्रिय पोसाक, जुन इस्टकोट र ढाका टोपीसँग लगाइन्छ।'],
  'Jacket':['ज्याकेट','A light jacket for breezy evenings beside Phewa Lake.'],
  'Saree':['सारी','Six yards of fabric pleated at the waist. The pallu end crosses the chest and falls over the left shoulder. It is worn with a fitted blouse, a green pote necklace and a red tika for weddings and festivals.','चाडपर्व र विशेष अवसरमा नेपाली महिलाले लगाउने सुन्दर पोसाक।'],
  'Hoodie':['हुडी','Popular with students in the winter months.'],
  'Gunyu cholo':['गुन्यू चोलो','The traditional women\'s dress. The cholo is a wrap blouse tied at the side, worn over a long gunyu skirt and wound with a patuka sash at the waist. Girls first wear it at the gunyu cholo ceremony.','पटुकासहित लगाइने नेपाली महिलाको परम्परागत पोसाक।'],
  'Gurung dress':['गुरुङ पोसाक','Pokhara is home to many Gurung families. Men wear a white bhangra crossed over the chest with a kachhad wrap. Women wear a velvet cholo, a lungi skirt and a ghalek tied across the back.','भाङ्ग्रा, कछाड र घलेकसहितको गुरुङ समुदायको पहिचान।'],
  'Trekking':['ट्रेकिङ','For setting out from Pokhara towards the Annapurna trails.'],
  'Winter coat':['बाक्लो कोट','A padded coat for chilly winter mornings and the walk up Sarangkot.'],
  'College':['कलेज पोसाक','A crisp shirt and tie, like the uniforms worn at Pokhara\'s campuses.'],
  'Travel':['यात्री','A traveller\'s look with a cross-body bag.'],
  'Dhaka topi':['ढाका टोपी','A brimless cap woven from patterned dhaka cloth, often from Palpa. Its sloping crown is said to echo the Himalaya. It is part of the national dress.','पाल्पाली ढाकाबाट बनेको, नेपाली पहिचान बोकेको टोपी।'],
  'Bhadgaule topi':['भादगाउँले टोपी','A plain black topi from Bhaktapur, worn for formal occasions.','भक्तपुरको कालो टोपी, औपचारिक अवसरमा लगाइन्छ।'],
  'Pote':['पोते','Strands of tiny glass beads. Married Hindu women wear green or red pote.','विवाहित महिलाले लगाउने हरियो वा रातो पोते।'],
  'Pashmina shawl':['पस्मिना','A fine, warm cashmere shawl, sold in shops all along Lakeside.','लेकसाइडका पसलमा पाइने नरम र न्यानो पस्मिना।'],
  'Doko basket':['डोको','A woven bamboo basket carried on the back. A namlo strap rests across the forehead to take the weight.','बाँसको डोको, जसलाई नाम्लोले निधारमा अड्याएर बोकिन्छ।'],
};

const key='tiny-pokhara.character.v1';
const renamed={outfit:{'Cholo & skirt':'Gunyu cholo'}};

// Ignore retired options individually so a wardrobe update keeps the rest of the look.
function supported(value){
  const result={...initial};
  const look={...value};
  if(look.accessory==='Cap' && !look.headwear) Object.assign(look,{accessory:'None',headwear:'Cap'});
  for(const [field,names] of Object.entries(renamed)) if(names[look[field]]) look[field]=names[look[field]];
  for(const [field,options] of Object.entries({...choices,...colors})){
    if(options.includes(look[field])) result[field]=look[field];
  }
  return result;
}

export function loadCharacter(){
  try {
    return supported(JSON.parse(window.localStorage.getItem(key)));
  } catch {
    return {...initial};
  }
}

export function rememberCharacter(profile){
  try {
    window.localStorage.setItem(key,JSON.stringify(supported(profile)));
  } catch {
    // Private browsing and storage quotas must never prevent entry.
  }
}
