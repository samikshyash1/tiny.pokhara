import { useEffect,useMemo } from 'react';
import { park,gates,garden } from '../geo/grounds.js';
import { surfaceGeometry } from './chunkGeometry.js';
import { Instances } from './Instances.jsx';
import { Sign } from './Facades.jsx';

export function Grounds({terrain,spatial,chunks,focus}){
  const nearby=Math.hypot(focus[0]+2020,focus[1]-780)<1400;
  const grass=useMemo(()=>nearby?surfaceGeometry([{rings:park}],terrain,{lift:.044,spacing:6}):null,[terrain,nearby]);
  useEffect(()=>()=>grass?.dispose(),[grass]);
  const {boxes,foliage,signs}=useMemo(()=>{
    const boxes=[],foliage=[],signs=[];
    if(nearby && chunks.length){
      const {plants,benches}=garden(spatial);
      for(const {x,z,tree} of plants){
        const y=terrain.heightAt(x,z);
        if(tree){
          boxes.push([x,y+1.9,z,.31,3.8,.31,0,'#674736']);
          foliage.push([x,y+4,z,4,4.6,4,0,x%2<-1?'#367248':'#5f903e']);
        }else{
          foliage.push([x,y+.28,z,1.4,.69,1.4,0,'#43743c']);
          for(let i=0;i<6;i++) foliage.push([x+.4*Math.sin(i),y+.55,z+.4*Math.cos(i),.21,.23,.21,0,i%2?'#f99642':'#ea4163']);
        }
      }
      for(const {x,z,heading} of benches){
        const y=terrain.heightAt(x,z);
        boxes.push([x,y+.47,z,1.7,.14,.54,heading,'#955432'],
          [x-.24*Math.sin(heading),y+.76,z-.24*Math.cos(heading),1.7,.45,.09,heading,'#87442b']);
        for(const s of [-.63,.63]) boxes.push([x+s*Math.cos(heading),y+.23,z-s*Math.sin(heading),.09,.46,.41,heading,'#343839']);
      }
    }
    for(const {point:[x,z],road,label,span} of gates){
      if(Math.hypot(focus[0]-x,focus[1]-z)>950) continue;
      const edge=chunks.flatMap(c=>c.roads.filter(r=>r.id===road)).find(r=>r.points.some(([a,b])=>a===x && b===z));
      if(!edge) continue;
      const [[a,b],[u,v]]=edge.points,angle=Math.atan2(u-a,v-b);
      const y=terrain.heightAt(x,z)+(span>5?5:3.5);
      for(const side of [-1,1]){
        const px=x+side*span*.5*Math.cos(angle),pz=z-side*span*.5*Math.sin(angle);
        const height=y-terrain.heightAt(px,pz);
        boxes.push([px,y-height/2,pz,.33,height,.33,angle,'#b86c48']);
        signs.push({label,width:span,angle:side===1?angle:angle+Math.PI,position:[x+side*.19*Math.sin(angle),y,z+side*.19*Math.cos(angle)]});
      }
      boxes.push([x,y,z,span+.5,.76,.35,angle,'#245450']);
    }
    return {boxes,foliage,signs};
  },[chunks,nearby,terrain,spatial,focus]);
  return <>
    {grass && <mesh geometry={grass}><meshStandardMaterial color="#78a750"/></mesh>}
    <Instances rows={boxes}/><Instances rows={foliage} shape="round"/>
    {signs.map((sign,i)=><Sign key={i} {...sign}/>)}
  </>;
}
