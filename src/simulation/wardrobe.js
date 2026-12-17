import { outfits } from './people.js';

export const choices={
  type:['Boy','Girl'], hairstyle:['Short','Side part','Bun','Ponytail','Bob'],
  outfit:outfits,footwear:['Sneakers','Boots','Casual shoes'],accessory:['None','Backpack','Cap','Glasses'],
};
export const colors={
  skin:['#885338','#a36542','#c88b63','#db9f73','#ecba94'],
  hair:['#20191b','#392727','#58342b','#7f5142','#393536'],
  fabric:['#196a79','#b94e49','#f0ba49','#eee5d2','#456e50','#72519d','#263651','#c66a8c'],
};
export const initial={type:'Boy',skin:colors.skin[2],hair:colors.hair[0],hairstyle:'Short',outfit:outfits[0],
  footwear:'Sneakers',fabric:colors.fabric[0],accessory:'Backpack'};

const key='tiny-pokhara.character.v1';

// Ignore retired options individually so a wardrobe update keeps the rest of the look.
function supported(value){
  const result={...initial};
  for(const [field,options] of Object.entries({...choices,...colors})){
    if(options.includes(value?.[field])) result[field]=value[field];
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
