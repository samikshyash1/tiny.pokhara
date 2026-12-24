import { frontage,styleFor } from '../world/architecture.js';
import { roadWidth } from '../geo/features.js';

const shawls=['#c2266b','#e8892b','#1f9aa0','#a51c30','#6b3fa0','#d8b02a','#2f7d4f'];
const plastic=['#c8352e','#2f63a8','#ecebe4','#d9a326'];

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
    const crafts=/gift|art|craft|souvenir|clothes|outdoor|boutique|fabric|antiques/.test(category);
    const produce=/grocer|convenience|beverages|market|supermarket|department/.test(category);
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
        const chair=plastic[(seed>>>dir+2)%plastic.length];
        for(const a of [-.18,.18]) for(const b of [-.18,.18]) piece(.86*dir+a,.22,b,.04,.44,.04,chair);
        piece(.86*dir,.47,0,.46,.05,.46,chair);
        piece(1.08*dir,.75,0,.05,.5,.44,chair);
        piece(dir*.31,.895,0,.109,.14,.109,'#fff5cc');
      }
      if(/tea/.test(category)){
        piece(-.12,.94,.12,.2,.2,.2,'#a7acae',plants);
        piece(-.12,1.06,.12,.07,.06,.07,'#3d3f40',plants);
        for(let i=0;i<4;i++) piece(.16+i*.1,.89,-.12,.06,.11,.06,'#e9d9a8');
      }
      person('tea',-.86,0,angle+Math.PI/2);
      piece(1.54,.61,-.8,.51,1.22,.08,'#66422d');
      piece(1.54,.7,-.751,.44,.86,.031,'#284341');
      for(let i=0;i<5;i++) piece(1.54,.95-i*.116,-.73,.26+i%2*.09,.018,.013,'#f6eacd');
      for(let i=-2;i<3;i++) piece(i*.49,2.19,-.58,.086,.12,.086,'#ffdf90',lights);
    }else if(store){
      piece(0,.46,-.32,1.16,.92,.56,'#865c3c');
      if(crafts){
        // Singing bowls, a framed thangka and a rail of pashmina shawls.
        for(let i=0;i<4;i++) piece(i*.27-.4,.97,-.3+(i%2)*.12,.24-(i%3)*.04,.11,.24-(i%3)*.04,i%2?'#b8913f':'#9c7a34',plants);
        piece(.36,1.24,-.52,.5,.66,.05,'#6e2619');
        piece(.36,1.24,-.49,.4,.54,.02,'#c99a3e');
        piece(.36,1.27,-.475,.2,.24,.01,'#2e4f86');
        for(const u of [-1.05,1.05]) piece(u,1.05,-.85,.05,2.1,.05,'#5a4634');
        piece(0,2.08,-.85,2.16,.04,.04,'#5a4634');
        for(let i=0;i<6;i++) piece(i*.34-.85,1.42,-.85+(i%2)*.03,.3,1.3,.025,shawls[(seed+i)%shawls.length]);
      }else if(produce){
        // Wicker baskets of oranges, apples, bananas and greens.
        const fruit=['#f08a24','#c8302c','#e8cf3a','#5b9132'];
        for(let i=0;i<4;i++){
          piece(i*.29-.43,.99,-.32,.26,.14,.4,'#a9824e');
          for(let j=0;j<5;j++) piece(i*.29-.43+(j%2-.5)*.1,1.08+(j>3?.05:0),-.32+(j-2)*.075,
            i===2?.17:.1,i===2?.06:.1,.1,fruit[i],plants);
        }
        for(const u of [-.85,.85]) piece(u,.17,.05,.42,.34,.3,'#2f6fae');
      }else for(let i=0;i<6;i++) piece(i*.17-.42,1,-.32,.158,.21,.35,i%2?'#cf5134':'#79a750');
      person('shopping',0,.5,angle+Math.PI);
      person('vendor',.89,-.36,angle);
    }else if(style.family==='Lodging'){
      person('photo',0,.22,angle);
      for(const u of [-1.5,1.5]){
        piece(u,.21,-.9,.36,.42,.36,'#a4573a');
        piece(u,.52,-.9,.4,.32,.4,'#4e7a36',plants);
        for(let k=0;k<3;k++) piece(u+(k-1)*.12,.66,-.9+(k%2)*.08,.14,.13,.14,k%2?'#f6b21b':'#f28c1c',plants);
      }
    }else if(style.family==='Residential' || style.family==='Unclassified'){
      if(front.length>=8 && seed%2===0){
        for(const offset of [-1.08,1.08]) piece(offset,.035,0,.083,.032,2.25,'#eee7cc');
        piece(0,.035,-1.09,2.22,.031,.08,'#eee7cc');
      }else{
        // Sayapatri (marigolds) in terracotta pots.
        for(let i=-2;i<=2;i++){
          piece(i*.36,.17,-.3,.28,.34,.28,i%2?'#9c4f34':'#b0603f');
          piece(i*.36,.46,-.3,.34,.3,.34,'#4f7d38',plants);
          for(let k=0;k<3;k++) piece(i*.36+(k-1)*.09,.6,-.3+(k%2)*.07,.12,.11,.12,(i+k)%3?'#f28c1c':'#f6b21b',plants);
        }
        for(const u of [1.36,2.67]) piece(u,.68,0,.19,1.36,.21,'#d7b792');
        for(let i=0;i<8;i++) piece(1.49+i*.15,.58,0,.046,1.16,.06,'#324649');
      }
    }
  }
  return {boxes,parasols,plants,lights,people};
}
