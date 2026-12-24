import { Color } from 'three';
import { roadWidth } from '../geo/features.js';
import { containsPoint } from '../geo/spatial.js';
import { roofType } from './architecture.js';

// Lungta order: sky, wind, fire, water, earth.
export const lungta=['#2456b8','#f3f0e6','#c92b2b','#2b8a4c','#f2c230'];
const random=(...values)=>{
  let h=2166136261;
  for(const v of values) h=Math.imul(h^Math.round(v*10),16777619);
  return ((h^h>>>15)>>>0)/4294967296;
};

// A sagging cable from a to b as thin boxes. Returns the curve for attachments.
export function cable(rows,[x,y,z],[u,w,v],sag,size,tint,parts=8){
  const length=Math.hypot(u-x,v-z),yaw=Math.atan2(u-x,v-z);
  const at=t=>[x+(u-x)*t,y+(w-y)*t-4*sag*t*(1-t),z+(v-z)*t];
  if(length<.05) return at;
  for(let i=0;i<parts;i++){
    const a=at(i/parts),b=at((i+1)/parts),step=length/parts,dy=b[1]-a[1];
    rows.push([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,size,size,Math.hypot(step,dy)+.01,yaw,tint,-Math.atan2(dy,step)]);
  }
  return at;
}

// Prayer flags hang below their cord in the repeating lungta sequence.
export function bunting(rows,a,b,sag=.5){
  const at=cable(rows,a,b,sag,.012,'#d9d2c0',10);
  const length=Math.hypot(b[0]-a[0],b[2]-a[2]),yaw=Math.atan2(b[0]-a[0],b[2]-a[2]);
  const count=Math.floor(length/.4);
  for(let i=1;i<count;i++){
    const [x,y,z]=at(i/count);
    rows.push([x,y-.17,z,.012,.3,.27,yaw,lungta[i%5],0,(random(x,z)-.5)*.5]);
  }
  return count;
}

const mains=/primary|secondary|tertiary|minor/;
const near=(focus,x,z,r)=>Math.hypot(x-focus[0],z-focus[1])<r;

// Footprints near the focus on a fine grid, so repeated probes skip the district scan.
export function footprints(chunks,focus,radius){
  const cells=new Map(),list=[],key=(i,j)=>i*65536+j;
  for(const chunk of chunks) for(const building of chunk.buildings){
    const ring=building.rings[0];
    if(!near(focus,ring[0][0],ring[0][1],radius)) continue;
    let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
    for(const [x,z] of ring){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minZ=Math.min(minZ,z);maxZ=Math.max(maxZ,z);}
    const entry={building,minX,minZ,maxX,maxZ};
    list.push(building);
    for(let i=Math.floor(minX/8);i<=Math.floor(maxX/8);i++) for(let j=Math.floor(minZ/8);j<=Math.floor(maxZ/8);j++){
      const k=key(i,j);
      if(!cells.has(k)) cells.set(k,[]);
      cells.get(k).push(entry);
    }
  }
  const at=(x,z)=>cells.get(key(Math.floor(x/8),Math.floor(z/8)))?.find(e=>x>=e.minX && x<=e.maxX && z>=e.minZ && z<=e.maxZ
    && containsPoint(e.building.rings,x,z))?.building;
  return {at,list};
}

// Concrete poles, bundled cables, transformers, street-spanning flags and dusty verges near the focus.
export function dressing(chunks,focus,terrain,spatial){
  const solid=[],cables=[],drums=[],coils=[],flags=[];
  const off=(x,z)=>{
    const road=spatial.nearestRoad(x,z,20,true);
    return !road || road.distance>roadWidth(road.road)/2+.35;
  };
  const built=footprints(chunks,focus,215),poles=[],seen=new Set();
  const segments=[];
  for(const chunk of chunks) for(const road of chunk.roads){
    const [[x,z],[u,v]]=road.points;
    if(road.bridge || !(near(focus,x,z,200) || near(focus,u,v,200))) continue;
    const key=road.id+":"+x+":"+z;
    if(seen.has(key)) continue;
    seen.add(key);
    segments.push(road);
  }
  for(const road of segments){
    if(!mains.test(road.kind)) continue;
    const [[x,z],[u,v]]=road.points,length=Math.hypot(u-x,v-z);
    if(length<12) continue;
    const width=roadWidth(road),dx=(u-x)/length,dz=(v-z)/length;
    const way=Number(String(road.id).replace(/\D/g,''))||0;
    const side=way%2?1:-1;
    const offset=width/2+(/both|yes|left|right/.test(road.tags?.sidewalk??'')?1.55:1);
    const n=Math.max(1,Math.round(length/31));
    for(let i=0;i<n;i++){
      const t=(i+.5)/n,px=x+(u-x)*t+dz*offset*side,pz=z+(v-z)*t-dx*offset*side;
      if(!near(focus,px,pz,190) || spatial.waterAt(px,pz) || spatial.blocksBuilding(px,pz,2.4,3) || !off(px,pz)
        || poles.some(p=>Math.hypot(p.x-px,p.z-pz)<9)) continue;
      poles.push({x:px,z:pz,y:terrain.heightAt(px,pz),dx,dz,side,way,road,seed:random(px,pz)});
    }
  }
  for(const pole of poles){
    const {x,z,y,dx,dz,side,seed}=pole;
    const across=(a,h,along=0)=>[x+dz*side*a+dx*along,y+h,z-dx*side*a+dz*along];
    const yaw=Math.atan2(dx,dz);
    solid.push([x,y+4.6,z,.24,9.2,.17,yaw,'#a39e95'],[x,y+.3,z,.36,.6,.3,yaw,'#8c877e']);
    solid.push([...across(0,8.75),1.6,.09,.09,yaw,'#4c4a47'],[...across(0,7.55),.95,.08,.08,yaw,'#4c4a47']);
    for(const a of [-.68,-.22,.68]) drums.push([...across(a,8.88),.08,.17,.08,0,'#ded9cf']);
    pole.across=across;
    pole.top=a=>across(a,8.95);
    pole.low=a=>across(a,7.62);
    // Telecom bundles are strapped below the power lines on the road side.
    pole.bundle=(a,h)=>across(-.16-a*.07,h);
    for(let i=0;i<4;i++) solid.push([...across(-.13,5.2+i*.22),.3,.05,.22,yaw,'#202221']);
    if(seed<.45) coils.push([...across(-.3,5.05),.5,.4,.9,yaw+Math.PI/2,'#1e201f',0,.12]);
    if(seed>.8){
      drums.push([...across(.42,6.4),.66,1.05,.66,0,'#7f8984'],[...across(.42,7.03),.7,.08,.7,0,'#69716e']);
      for(const a of [.27,.42,.57]) drums.push([...across(a,7.15),.06,.2,.06,0,'#cfc8bc']);
      solid.push([...across(.12,5.95),.36,.07,.6,yaw,'#4a4b48']);
      cable(cables,across(.42,6.9),across(0,8.75),.02,.02,'#2a2a2a',2);
    }
    if(seed>.3 && seed<.42) solid.push([...across(.2,1.7),.34,.48,.2,yaw,'#d7d1c2'],[...across(.31,1.75),.03,.18,.14,yaw,'#33372f']);
  }
  for(const pole of poles){
    let best,score=58;
    for(const other of poles){
      if(other===pole || other.way!==pole.way || other.side!==pole.side) continue;
      const ex=other.x-pole.x,ez=other.z-pole.z,d=Math.hypot(ex,ez);
      if(ex*pole.dx+ez*pole.dz<=d*.6 || d>=score) continue;
      best=other; score=d;
    }
    if(!best) continue;
    const s=pole.seed;
    for(const a of [-.68,-.22,.68]) cable(cables,pole.top(a),best.top(a),.38,.022,'#252625');
    for(const a of [-.4,.4]) cable(cables,pole.low(a),best.low(a),.55,.024,'#232423');
    for(let i=0;i<5;i++){
      const thick=i<2?.05:.025;
      cable(cables,pole.bundle(i,5.55+i*.17),best.bundle(i,5.6+i*.15),.75+i*.21+s*.3,thick,i%3?'#1b1c1c':'#2b2d2c');
    }
  }
  // Service drops reach the nearest facade across or behind the pole.
  for(const pole of poles){
    let drops=pole.seed<.7?1+Math.floor(pole.seed*4):0;
    for(const dir of [-1,1]) for(let d=1.5;d<24 && drops>0;d+=.75){
      const px=pole.x+pole.dz*pole.side*dir*d,pz=pole.z-pole.dx*pole.side*dir*d;
      const building=built.at(px,pz);
      if(!building) continue;
      if(building.height>3.6){
        const y=terrain.heightAt(px,pz)+Math.min(building.height-.6,5.4);
        for(let i=0;i<drops;i++){
          const shift=(i-1)*.9;
          cable(cables,pole.bundle(i,5.7),[px+pole.dx*shift,y-i*.3,pz+pole.dz*shift],.22+i*.12,.018,'#1f2020',5);
        }
      }
      drops=0;
    }
    // Some poles also carry a string of lungta over the road to the facing facade.
    if(pole.seed<.2 || pole.seed>.62) continue;
    for(let d=4;d<26;d+=.6){
      const px=pole.x-pole.dz*pole.side*d,pz=pole.z+pole.dx*pole.side*d,building=built.at(px,pz);
      if(!building) continue;
      if(building.height>5.4) bunting(flags,pole.across(-.1,7.3),[px,terrain.heightAt(px,pz)+Math.min(building.height-.5,8.6),pz],.6+d*.03);
      break;
    }
  }
  // Strings of lungta across the street between facing buildings.
  const strings=[];
  for(const road of segments){
    if(!mains.test(road.kind) && road.kind!=='service') continue;
    const [[x,z],[u,v]]=road.points,length=Math.hypot(u-x,v-z);
    const dx=(u-x)/length,dz=(v-z)/length,width=roadWidth(road);
    for(let s=8;s<length-4;s+=17){
      const cx=x+dx*s,cz=z+dz*s;
      if(!near(focus,cx,cz,135) || random(cx,cz,3)>.65 || strings.some(([a,b])=>Math.hypot(a-cx,b-cz)<15)) continue;
      const ends=[-1,1].map(side=>{
        for(let d=width/2+.6;d<width/2+13;d+=.5){
          const px=cx+dz*side*d,pz=cz-dx*side*d,building=built.at(px,pz);
          if(building) return building.height>5.4 && !building.minHeight && {x:cx+dz*side*(d-.15),z:cz-dx*side*(d-.15),building};
        }
      });
      if(!ends.every(Boolean)) continue;
      const h=Math.min(ends[0].building.height,ends[1].building.height,11)-.5;
      const tilt=(random(cz,cx)-.5)*5;
      const [a,b]=ends.map(({x:px,z:pz},i)=>[px+dx*tilt*(i?1:-1),terrain.heightAt(px,pz)+h,pz+dz*tilt*(i?1:-1)]);
      bunting(flags,a,b,.45+Math.hypot(b[0]-a[0],b[2]-a[2])*.035);
      strings.push([cx,cz]);
      if(strings.length>=14) break;
    }
  }
  // Rooftop masts with strings fanned to the parapet corners.
  let masts=0;
  for(const building of built.list){
    const ring=building.rings[0],[px,pz]=ring[0];
    if(masts>=16 || !near(focus,px,pz,120) || building.minHeight || building.height<5.5 || ring.length<4) continue;
    const hash=(Math.imul(Math.round(px),73856093)^Math.imul(Math.round(pz),19349663))>>>0;
    if(hash%5!==3 || roofType(building,hash)!=='flat') continue;
    const open=ring.at(-1)[0]===px && ring.at(-1)[1]===pz?ring.slice(0,-1):ring;
    const corners=[0,1,2,3].map(k=>open[Math.floor(k*open.length/4)]);
    const mx=corners.reduce((s,p)=>s+p[0],0)/4,mz=corners.reduce((s,p)=>s+p[1],0)/4;
    if(!containsPoint(building.rings,mx,mz)) continue;
    const roof=Math.max(...ring.map(p=>terrain.heightAt(...p)))+building.height;
    solid.push([mx,roof+1.6,mz,.07,3.2,.07,0,'#b2915c']);
    let strung=0;
    for(const [cx,cz] of corners){
      const d=Math.hypot(cx-mx,cz-mz);
      if(d>14 || d<2) continue;
      bunting(flags,[mx,roof+3.1,mz],[cx+(mx-cx)*.3/d,roof+.55,cz+(mz-cz)*.3/d],.25);
      strung++;
    }
    if(strung) masts++;
  }
  // Raised brick surrounds at mapped street trees.
  for(const chunk of chunks) for(const [,kind,x,z] of chunk.fixtures??[]){
    if(kind!=='tree' || !near(focus,x,z,160) || !off(x,z)) continue;
    const y=terrain.heightAt(x,z);
    drums.push([x,y+.22,z,1.9,.44,1.9,0,'#9a5a43'],[x,y+.45,z,2.05,.06,2.05,0,'#b9ab95'],[x,y+.47,z,1.6,.04,1.6,0,'#6f5a45']);
  }
  return {solid,cables,drums,coils,flags,verge:verges(segments,focus,terrain,spatial,built.at)};
}

// Worn earth, dust and patchy grass between the carriageway and the facades.
const dust=['#a99e89','#9c8b72','#918a7d','#7f8858'].map(hex=>new Color(hex).toArray());
export function verges(segments,focus,terrain,spatial,buildingAt=spatial.buildingAt){
  const positions=[],colors=[];
  // Lake and footprint tests are memoised on coarse grids; neighbouring verges share cells.
  const memo=(test,size,cache=new Map())=>(x,z)=>{
    const key=Math.round(x/size)*65536+Math.round(z/size);
    if(!cache.has(key)) cache.set(key,Boolean(test(x,z)));
    return cache.get(key);
  };
  const water=memo(spatial.waterAt,5);
  const tone=(x,z,edge)=>{
    const n=.5+.25*Math.sin(x*.21+Math.cos(z*.17)*2)+.25*Math.sin(z*.29-x*.07);
    const grain=random(Math.round(x*.8),Math.round(z*.8))*.12-.06;
    const grass=Math.max(0,Math.min(1,(n-.55)*3))*(.35+.65*edge);
    const base=dust[n<.35?1:n<.5?0:2];
    return base.map((c,i)=>(c*(1-grass)+dust[3][i]*grass)*(1+grain));
  };
  for(const road of segments){
    const [[x,z],[u,v]]=road.points,length=Math.hypot(u-x,v-z);
    if(length<.5 || !(near(focus,x,z,170) || near(focus,u,v,170))) continue;
    const dx=(u-x)/length,dz=(v-z)/length,width=roadWidth(road);
    const reach=road.kind==='path'||road.kind==='track'?.8:/primary|secondary/.test(road.kind)?9:/tertiary|minor/.test(road.kind)?6:2.4;
    const steps=Math.max(1,Math.ceil(length/2.2));
    for(const side of [-1,1]){
      const rows=[];
      for(let i=0;i<=steps;i++){
        const t=i/steps,cx=x+(u-x)*t,cz=z+(v-z)*t;
        let outer=reach*(.75+.25*random(cx,cz,side));
        if(reach>1) for(let d=.9;d<reach+.5;d+=.9){
          if(buildingAt(cx+dz*side*(width/2+d),cz-dx*side*(width/2+d))){outer=d+.4;break;}
        }
        rows.push([0,.45,1].map(f=>{
          const d=width/2-.1+outer*f,px=cx+dz*side*d,pz=cz-dx*side*d;
          return {p:[px,terrain.heightAt(px,pz)+.065,pz],c:tone(px,pz,f),water:f===1 && water(px,pz)};
        }));
      }
      for(let i=0;i<steps;i++) for(let j=0;j<2;j++){
        const quad=[rows[i][j],rows[i][j+1],rows[i+1][j],rows[i+1][j],rows[i][j+1],rows[i+1][j+1]];
        if(quad.some(q=>q.water)) continue;
        for(const q of quad){positions.push(...q.p); colors.push(...q.c);}
      }
    }
  }
  return {positions,colors};
}
