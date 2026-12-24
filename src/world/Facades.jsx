import { useEffect,useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { frontage, roofType, styleFor } from './architecture.js';
import { Instances } from './Instances.jsx';
import { containsPoint } from '../geo/spatial.js';
import { bunting } from './dressing.js';

// Lakeside boards usually pair the English name with a Nepali trade line.
const trades=[[/tea/,'चिया पसल'],[/cafe|coffee/,'क्याफे'],[/restaurant|fast_food|bakery/,'भोजनालय'],
  [/gift|art|craft|souvenir|antiques/,'हस्तकला पसल'],[/clothes|outdoor|boutique|fabric/,'कपडा पसल'],
  [/convenience|grocer|beverages|market|department/,'किराना पसल'],[/hairdresser|beauty/,'सैलुन'],
  [/travel_agency/,'भ्रमण तथा पदयात्रा'],[/hotel|guest_house|hostel/,'होटल']];
export const tradeLine=(category,label)=>/[\u0900-\u097f]/.test(label)?undefined:trades.find(([test])=>test.test(category))?.[1];

export function Sign({label,position,angle,width,height=.64}) {
  const map=useMemo(()=>{
    const canvas=document.createElement('canvas');
    canvas.width=512; canvas.height=80;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#153e41'; ctx.fillRect(0,0,512,80);
    ctx.fillStyle='#ffd592'; ctx.fillRect(0,74,512,6);
    ctx.fillStyle='#fff6e5'; ctx.textAlign='center'; ctx.font='bold 40px system-ui';
    ctx.fillText(label,256,51,492);
    const texture=new CanvasTexture(canvas);
    texture.colorSpace=SRGBColorSpace;
    return texture;
  },[label]);
  useEffect(()=>()=>map.dispose(),[map]);
  return <mesh position={position} rotation={[0,angle,0]}>
    <planeGeometry args={[width,height]}/><meshBasicMaterial map={map}/>
  </mesh>;
}

export function Facades({chunks,focus,terrain,spatial,night,shadows}) {
  const {boxes,tanks,glass,signs,blooms,flags}=useMemo(()=>{
    const boxes=[],tanks=[],glass=[],signs=[],blooms=[],flags=[];
    for (const chunk of chunks) for (const b of chunk.buildings) {
      const [px,pz]=b.rings[0][0];
      const distance=Math.hypot(px-focus[0],pz-focus[1]);
      if (distance>180 || b.minHeight || b.height<2.8) continue;
      const style=styleFor(b);
      if (['Utility','Religious'].includes(style.family)) continue;
      const front=frontage(b,spatial);
      if (!front) continue;
      const {x,z,length,angle}=front;
      const y=Math.max(...b.rings[0].map(p=>terrain.heightAt(...p)));
      const nx=Math.sin(angle),nz=Math.cos(angle);
      const at=(u,v,d)=>[x+nz*u+nx*d,y+v,z-nx*u+nz*d];
      const box=(u,v,d,w,h,depth,c,list=boxes)=>list.push([...at(u,v,d),w,h,depth,angle,c]);
      const hash=(Math.imul(Math.round(px),73856093)^Math.imul(Math.round(pz),19349663))>>>0;
      const retail=style.shop || ['Retail','Lodging','Office','Medical'].includes(style.family);
      const width=Math.min(length-.4,8);
      const floors=Math.max(1,Number(b.tags?.['building:levels'])||Math.round(b.height/3.2));
      const close=distance<82 && width>4;
      const timber=Math.hypot(px+135,pz+2660)<540;
      if(close){
        box(-width*.47,b.height*.5,.13,.08,b.height,.09,'#bfbbb0');
        box(0,2.93,.13,width,.034,.03,'#353338');
        if(!retail && width>6 && floors>1 && hash%7===0){
          const clear=[-2,0,2].every(i=>{
            const [a,,c]=at(i,0,1);
            return !spatial.nearestRoad(a,c,6,true) && !spatial.blocksBuilding(a,c,.65,2);
          });
          if(clear) for(let i=0;i<16;i++) box((i-7.5)*.27,b.height/floors*(i+1)/16,.77,.29,.16,1.1,'#beb9b1');
        }
      }
      const step=b.height/floors;
      if (retail) {
        box(0,1.15,.045,width,2.28,.08,'#24434a');
        for(let i=-2;i<=2;i++) box(i*width/4,1.18,.11,.09,2.36,.15,'#ddd7c3');
        box(0,2.44,.35,width+.2,.16,.85,style.trim);
        box(0,2.24,.74,width+.2,.28,.06,style.trim);
        const category=style.shop?.[1] || b.tags?.shop || b.tags?.amenity || '';
        const food=/cafe|restaurant|tea_shop|fast_food/.test(category);
        const grocery=/grocery|convenience|greengrocer|market/.test(category);
        const label=style.shop?.[2] || b.name || (food?'चिया घर':grocery?'किराना पसल':'');
        if(close && /gift|art|craft|souvenir|clothes|outdoor|boutique|fabric|antiques/.test(category)){
          // Pashmina shawls clipped under the awning and thangka panels on the piers.
          for(let i=0;i<Math.floor(width/.7);i++){
            const u=-width/2+.45+i*.7;
            box(u,1.62,.62,.52,1.1,.03,['#c2266b','#e8892b','#1f9aa0','#a51c30','#6b3fa0','#d8b02a','#2f7d4f'][(hash+i)%7]);
          }
          for(const u of [-width/4,width/4]){
            box(u,1.55,.2,.62,.82,.04,'#6e2619');
            box(u,1.55,.225,.5,.68,.02,'#c99a3e');
            box(u,1.6,.24,.24,.3,.01,'#2e4f86');
          }
        }
        if(b.id==='way/591829986'){
          box(0,3.55,1.9,9,.4,4,style.trim);
          for(const side of [-4,4]) box(side,1.8,3.4,.36,3.6,.36,'#ede6d6');
          signs.push({label:'Manipal Teaching Hospital',angle,width:8,position:at(0,3.73,3.94),distance:0});
          for(let i=-5;i<=5;i++) if(Math.abs(i*3)<length/2) box(i*3,b.height/2,.18,.25,b.height,.32,style.trim);
        } else if(width>4 && distance<110){
          const u=width*.31;
          const [a,,c]=at(u,0,1);
          if((food || grocery) && !spatial.nearestRoad(a,c,3.5,true) && !spatial.blocksBuilding(a,c,.53,2)){
            box(u,.48,1,1.26,.92,.68,'#996539');
            if(food) for(const side of [-1,1]) box(u+side*.96,.25,1,.45,.5,.45,style.trim);
            else for(let i=-2;i<=2;i++) box(u+i*.22,1,1,.2,.21,.48,i%2?'#e47039':'#96b746');
          } else if(hash%3===0) for(let i=0;i<12;i++) box(-u,.12+i*.184,.18,width*.32,.17,.05,'#687b80');
        }
        const sub=label && tradeLine(category+' '+(b.tags?.tourism??''),label);
        if (label && distance<95) signs.push({label,angle,width,position:at(0,2.78,.14),distance});
        // The Nepali trade line is painted on the awning fascia below the name board.
        if (sub && distance<70){
          const board=Math.min(width*.5,1.6);
          signs.push({label:sub,angle,width:board,height:board/6.4,position:at(0,2.24,.785),distance:distance+.1});
        }
      } else {
        box(0,1.08,.05,1.15,2.16,.12,style.trim);
        box(.39,1,.13,.08,.22,.1,'#e3bd5f');
      }
      for(let floor=1;floor<floors && floor<12;floor++){
        const base=step*floor;
        box(0,base,.05,length,.13,.18,style.trim);
        if(distance<110 && length>5){
          for(const side of [-1,1]){
            const u=side*width*(.24+.025*(hash%4)),v=base+step*.53;
            const w=style.family==='Lodging'?1.79:1+(hash%4)*.14;
            box(u,v,.08,w,1.25,.09,hash%2?'#416174':'#638899');
            if(close){
              box(u,v+.68,.21,w+.24,.09,.49,timber?'#703923':style.trim);
              if((hash+floor)%2) box(u+w*.33,v,.14,w*.28,1.19,.035,'#f4debc');
              if(timber || floor===1) for(let j=-2;j<=2;j++) box(u+j*w/5,v,.18,.034,1.27,.06,timber?'#5b3021':'#424b4d');
              if(side===1 && (style.family==='Lodging'||hash%6===1)){
                box(u,base+.51,.3,.68,.4,.44,'#ebe8dc');
                box(u,base+.51,.53,.49,.25,.03,'#848a88');
              }
            }
          }
        }
        if (night && (floor+hash)%3) box(0,base+step*.52,.11,1.25,1.05,.05,'#ffcd79',glass);
        if (['Lodging','Residential','Unclassified'].includes(style.family) && (hash+floor)%3) {
          const span=width*(hash%2?.65:.94);
          box(0,base,.44,span,.17,1,'#e7ddc8');
          if(close && (floor+hash)%2){
            box(span*.34,base+.25,.69,.4,.37,.37,'#b15e3e');
            box(span*.34,base+.58,.69,.49,.39,.42,'#558441');
            for(let k=0;k<4;k++) blooms.push([...at(span*.34+(k-1.5)*.12,base+.8,.69+(k%2-.5)*.14),.14,.12,.14,angle,k%2?'#f6b21b':'#f28c1c']);
            if(!retail && floor===1){
              box(0,base+1.86,.72,span,.018,.02,'#514c48');
              ['#f0d59a','#6196bc','#ec8e8b'].forEach((c,i)=>box((i-1)*.54,base+1.53,.72,.46,.66,.035,c));
            }
          }
          for(const h of [.48,.96]) box(0,base+h,.91,span,.06,.055,style.trim);
          if(close && (hash>>>3)%4===floor%4 && span>2.5) bunting(flags,at(-span/2,base+step-.3,.9),at(span/2,base+step-.3,.9),.3);
          for(let i=0;i<=6;i++) box(span*(i/6-.5),base+.5,.91,.045,.96,.045,style.trim);
        }
      }
      if(roofType(b,hash)==='flat' && b.height>4) {
        box(0,b.height+.26,0,length,.52,.15,style.trim);
        const [tx,,tz]=at(0,0,-2);
        if(close && width>5){
          const inside=(u,d)=>{const [a,,c]=at(u,0,d);return containsPoint(b.rings,a,c);};
          if(hash%2 && [1,2.7].every(u=>[-1,-2.6].every(d=>inside(u,d)))){
            boxes.push([...at(1.85,b.height+.52,-1.8),1.64,.1,1.46,angle,'#254568',-.31]);
            for(const u of [1.1,2.6]) box(u,b.height+.25,-1.9,.08,.5,.08,'#545c63');
          }
          if(hash%5===2 && inside(-1.6,-1.4)){
            box(-1.6,b.height+.49,-1.4,.06,.99,.06,'#65696d');
            tanks.push([...at(-1.6,b.height+.95,-1.4),.83,.12,.83,angle,'#f4f0e6',.94]);
          }
        }
        if(hash%3 && [-.7,.7].every(u=>[-.7,.7].every(v=>containsPoint(b.rings,tx+u,tz+v)))) {
          tanks.push([tx,y+b.height+.72,tz,1.2,1.44,1.2,0,'#25343e']);
          tanks.push([tx,y+b.height+1.47,tz,.78,.09,.78,0,'#172231']);
        }
      }
    }
    return {boxes,tanks,glass,blooms,flags,signs:signs.sort((a,b)=>a.distance-b.distance).slice(0,16)};
  },[chunks,focus,terrain,spatial,night]);
  return <>
    <Instances rows={boxes} shadows={shadows}/><Instances rows={tanks} shape="cylinder"/>
    <Instances rows={glass} glow/>
    <Instances rows={blooms} shape="round"/><Instances rows={flags}/>
    {signs.map((sign,i)=><Sign key={i} {...sign}/>)}
  </>;
}
