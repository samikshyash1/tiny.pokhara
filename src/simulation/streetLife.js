import { frontage,styleFor } from '../world/architecture.js';
import { roadWidth } from '../geo/features.js';

// Furniture and customers use one coordinate system and one clearance test.
export function streetLife(chunks,focus,terrain,spatial){
  const people=[],boxes=[],parasols=[],plants=[],lights=[];
  const clear=(x,z,r)=>{
    const road=spatial.nearestRoad(x,z,14,true);
    return (!road || road.distance>roadWidth(road.road)/2+r+.46)
      && !spatial.waterAt(x,z) && !spatial.blocksBuilding(x,z,r,2.5);
  };
  for(const chunk of chunks) for(const building of chunk.buildings){
    const [x,z]=building.rings[0][0];
    if(building.minHeight || Math.hypot(x-focus[0],z-focus[1])>122) continue;
    const style=styleFor(building);
    const category=style.shop?.[1]??building.tags?.amenity??building.tags?.shop??'';
    const cafe=/restaurant|cafe|fast_food|tea|bakery/.test(category);
    const store=/shop|market|grocer|convenience/.test(category);
    const seed=(Math.imul(Math.floor(x*10),173)^Math.floor(z*100))>>>0;
    if(!cafe && !store && style.family!=='Lodging' && seed%6) continue;
    const front=frontage(building,spatial);
    if(!front || front.length<4.3) continue;
    const angle=front.angle,cos=Math.cos(angle),sin=Math.sin(angle);
    const at=(u,d)=>[front.x+u*cos+d*sin,front.z-u*sin+d*cos];
    const [a,b]=at(-1.14,1.35);
    if(!clear(a,b,1.13) || people.some(p=>Math.hypot(p.x-a,p.z-b)<2.6)) continue;
    const y=terrain.heightAt(a,b);
    const piece=(u,h,d,w,height,depth,color,rows=boxes)=>{
      const [px,pz]=at(u-1.14,d+1.35);
      rows.push([px,y+h,pz,w,height,depth,angle,color]);
    };
    const person=(role,u,d,heading)=>{
      const [px,pz]=at(u-1.14,d+1.35);
      if(people.length>=12 || !clear(px,pz,.34)) return;
      people.push({x:px,z:pz,y:role==='tea'?y:terrain.heightAt(px,pz),heading,role,seed,phase:seed%5,
        stride:0,speed:0,scale:1,kind:'Walk',outfit:role==='tourist'?'Travel':role==='tea'?'Shirt & jeans':'T-shirt'});
    };
    if(cafe){
      piece(0,.78,0,.86,.09,.7,'#a25832');
      piece(0,1.26,0,.055,2.52,.055,'#654b35');
      piece(0,2.51,0,2.13,.49,2.13,seed%2?'#d74c39':'#e5a540',parasols);
      for(const dir of [-1,1]){
        piece(.86*dir,.25,0,.1,.5,.1,'#394947');
        piece(.86*dir,.47,0,.47,.12,.49,'#c08953');
        piece(1.08*dir,.73,0,.08,.48,.5,'#a9693b');
        piece(dir*.31,.895,0,.109,.14,.109,'#fff5cc');
      }
      person('tea',-.86,0,angle+Math.PI/2);
      piece(1.54,.61,-.8,.51,1.22,.08,'#66422d');
      piece(1.54,.7,-.751,.44,.86,.031,'#284341');
      for(let i=0;i<5;i++) piece(1.54,.95-i*.116,-.73,.26+i%2*.09,.018,.013,'#f6eacd');
      for(let i=-2;i<3;i++) piece(i*.49,2.19,-.58,.086,.12,.086,'#ffdf90',lights);
    }else if(store){
      piece(0,.46,-.32,1.16,.92,.56,'#865c3c');
      for(let i=0;i<6;i++) piece(i*.17-.42,1,-.32,.158,.21,.35,i%2?'#cf5134':'#79a750');
      person('shopping',0,.5,angle+Math.PI);
      person('vendor',.89,-.36,angle);
    }else if(style.family==='Lodging'){
      person('photo',0,.22,angle);
    }else if(style.family==='Residential' || style.family==='Unclassified'){
      if(front.length>=8 && seed%2===0){
        for(const offset of [-1.08,1.08]) piece(offset,.035,0,.083,.032,2.25,'#eee7cc');
        piece(0,.035,-1.09,2.22,.031,.08,'#eee7cc');
      }else{
        for(let i=-2;i<=2;i++){
          piece(i*.36,.26,-.3,.4,.55,.58,'#4d813b',plants);
          piece(i*.36,.56,-.3,.14,.16,.16,i%2?'#ef758a':'#ffbe3b',plants);
        }
        for(const u of [1.36,2.67]) piece(u,.68,0,.19,1.36,.21,'#d7b792');
        for(let i=0;i<8;i++) piece(1.49+i*.15,.58,0,.046,1.16,.06,'#324649');
      }
    }
  }
  return {boxes,parasols,plants,lights,people};
}
