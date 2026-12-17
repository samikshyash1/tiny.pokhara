import { useEffect,useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { frontage, roofType, styleFor } from './architecture.js';
import { Instances } from './Instances.jsx';
import { containsPoint } from '../geo/spatial.js';

export function Sign({label,position,angle,width}) {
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
    <planeGeometry args={[width,.64]}/><meshBasicMaterial map={map}/>
  </mesh>;
}

export function Facades({chunks,focus,terrain,spatial,night,shadows}) {
  const {boxes,tanks,glass,signs}=useMemo(()=>{
    const boxes=[],tanks=[],glass=[],signs=[];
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
      const floors=Math.max(1,Math.round(b.height/3.2));
      const step=b.height/floors;
      if (retail) {
        box(0,1.15,.045,width,2.28,.08,'#24434a');
        for(let i=-2;i<=2;i++) box(i*width/4,1.18,.11,.09,2.36,.15,'#ddd7c3');
        box(0,2.44,.35,width+.2,.16,.85,style.trim);
        box(0,2.24,.74,width+.2,.28,.06,style.trim);
        const label=style.shop?.[2] || b.name;
        if (label && distance<95) signs.push({label,angle,width,position:at(0,2.78,.14),distance});
      } else {
        box(0,1.08,.05,1.15,2.16,.12,style.trim);
        box(.39,1,.13,.08,.22,.1,'#e3bd5f');
      }
      for(let floor=1;floor<floors && floor<12;floor++){
        const base=step*floor;
        box(0,base,.05,length,.13,.18,style.trim);
        if (night && (floor+hash)%3) box(0,base+step*.52,.11,1.25,1.05,.05,'#ffcd79',glass);
        if (['Lodging','Residential','Unclassified'].includes(style.family) && (hash+floor)%3) {
          const span=width*(hash%2?.65:.94);
          box(0,base,.44,span,.17,1,'#e7ddc8');
          for(const h of [.48,.96]) box(0,base+h,.91,span,.06,.055,style.trim);
          for(let i=0;i<=6;i++) box(span*(i/6-.5),base+.5,.91,.045,.96,.045,style.trim);
        }
      }
      if(roofType(b,hash)==='flat' && b.height>4) {
        box(0,b.height+.26,0,length,.52,.15,style.trim);
        const [tx,,tz]=at(0,0,-2);
        if(hash%3 && [-.7,.7].every(u=>[-.7,.7].every(v=>containsPoint(b.rings,tx+u,tz+v)))) {
          tanks.push([tx,y+b.height+.72,tz,1.2,1.44,1.2,0,'#25343e']);
          tanks.push([tx,y+b.height+1.47,tz,.78,.09,.78,0,'#172231']);
        }
      }
    }
    return {boxes,tanks,glass,signs:signs.sort((a,b)=>a.distance-b.distance).slice(0,12)};
  },[chunks,focus,terrain,spatial,night]);
  return <>
    <Instances rows={boxes} shadows={shadows}/><Instances rows={tanks} shape="cylinder"/>
    <Instances rows={glass} glow/>
    {signs.map((sign,i)=><Sign key={i} {...sign}/>)}
  </>;
}
