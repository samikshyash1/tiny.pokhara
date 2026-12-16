import {landmarkPlaces} from './places.js';

const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,' ').trim()
  .replace(/\bchok\b/g,'chowk');
const compact=value=>value.replaceAll(' ','');
const index=new WeakMap();

function entry(place) {
  if(index.has(place)) return index.get(place);
  const terms=[place.name,...(place.aliases??[])].map(normalize);
  const data={terms,keys:terms.map(compact),category:normalize(place.category)};
  index.set(place,data);
  return data;
}

// One insertion, deletion, substitution or adjacent transposition.
function near(a,b){
  if(Math.abs(a.length-b.length)>1) return false;
  if(a.length>b.length) return near(b,a);
  let i=0;
  while(i<a.length && a[i]===b[i]) i++;
  if(a.length!==b.length) return a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1] && a[i+1]===b[i] && a.slice(i+2)===b.slice(i+2));
}

export function searchPlaces(places,query,filter){
  const q=normalize(query),key=compact(q);
  const candidates=q||filter?[...landmarkPlaces,...places]:landmarkPlaces;
  const seen=new Set(),matches=[];
  for(const place of candidates){
    if(filter && !filter.test(place.category)) continue;
    const {terms,keys,category}=entry(place);
    const junction = q==='barahi chowk' && place.id==='node/267557051';
    const score=junction?3:!q||terms.includes(q)?0:keys.includes(key)?.5:keys.some(t=>t.startsWith(key))?1:
      keys.some(t=>t.includes(key))?2:category===q?3:key.length>=4 && keys.some(t=>near(t,key))?4:Infinity;
    if(!Number.isFinite(score)) continue;
    const id=place.category==='Road'?'road:'+terms[0]:place.id??terms[0]+':'+place.coordinates.join();
    if(seen.has(id)) continue;
    seen.add(id);
    matches.push({place,score});
  }
  return matches.sort((a,b)=>a.score-b.score).slice(0,18).map(m=>m.place);
}
