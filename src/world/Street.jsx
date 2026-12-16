import { useMemo } from 'react';
import { roadWidth,roadSurface } from '../geo/features.js';
import { Instances } from './Instances.jsx';

export function Street({chunks,focus,terrain,night,wet}) {
  const {solid,light,wire,trees,lamps}=useMemo(()=>{
    const solid=[],light=[],wire=[],trees=[],lamps=[];
    const near=(x,z)=>Math.hypot(x-focus[0],z-focus[1])<210;
    for (const chunk of chunks) {
      for(const {points:[[x,z],[u,v]]} of chunk.wires??[]) {
        if(!near(x,z)) continue;
        const length=Math.hypot(u-x,v-z),yaw=Math.atan2(u-x,v-z);
        const y=terrain.heightAt(x,z),end=terrain.heightAt(u,v);
        const slope=end-y;
        for (let i=0;i<6;i++) {
          const t=(i+.5)/6;
          const drop=s=>s*s-s;
          const dy=slope/6+drop((i+1)/6)-drop(i/6);
          wire.push([x+(u-x)*t,y+7+slope*t+drop(t),z+(v-z)*t,.024,.024,Math.hypot(length/6,dy),yaw,'#242625',-Math.atan2(dy,length/6)]);
        }
      }
      for (const road of chunk.roads) {
        const [[x,z],[u,v]]=road.points;
        if (!near(x,z) && !near(u,v)) continue;
        const dx=u-x,dz=v-z,length=Math.hypot(dx,dz),width=roadWidth(road);
        if(length<.1) continue;
        const yaw=Math.atan2(dx,dz);
        const line=(t,lateral,w,h,d,tint,raise=0)=>{
          const a=x+dx*t+dz/length*lateral,b=z+dz*t-dx/length*lateral;
          const y=roadSurface(terrain,road,t,a,b);
          const slope=(terrain.heightAt(u,v)-terrain.heightAt(x,z))/length;
          solid.push([a,y+h/2+.02+raise,b,w,h,d,yaw,tint,road.bridge?0:-Math.atan(slope)]);
        };
        const tags=road.tags??{};
        if(width>=6 && !['yes','1'].includes(tags.oneway)) {
          const count=Math.ceil(length/6);
          for(let i=0;i<count;i++) line((i+.5)/count,0,.11,.016,length/count*.46,'#eee2b8');
        }
        for(const [side,offset] of [['left',1],['right',-1]]) {
          if(!['both','yes',side].includes(tags.sidewalk)) continue;
          const count=Math.ceil(length/5);
          for(let i=0;i<count;i++) {
            line((i+.5)/count,offset*(width/2+.68),1.36,.13,length/count,'#beb4a5');
            line((i+.5)/count,offset*width/2,.16,.18,length/count,'#dcd1bf');
          }
        }
      }
      for (const [,kind,x,z] of chunk.fixtures??[]) {
        if (!near(x,z)) continue;
        const y=terrain.heightAt(x,z);
        const box=(h,w,height,d,tint,dx=0,dz=0,list=solid)=>list.push([x+dx,y+h,z+dz,w,height,d,0,tint]);
        if (kind==='crossing') {
          const road=chunk.roads.find(r=>r.points.some(([u,v])=>u===x && v===z) && r.kind!=='path');
          if(!road) continue;
          const [[a,b],[c,d]]=road.points;
          const yaw=Math.atan2(c-a,d-b);
          for(let i=-roadWidth(road)/2+.4;i<roadWidth(road)/2;i+=.68) {
            const px=x+i*Math.cos(yaw),pz=z-i*Math.sin(yaw);
            solid.push([px,terrain.heightAt(px,pz)+.13,pz,.35,.02,2.7,yaw,'#ede7cf']);
          }
        } else if(kind==='tree') {
          box(1.7,.28,3.4,.28,'#594237');
          trees.push([x,y+4,z,3.9,4.5,3.7,0,'#507b42']);
        } else if(kind==='pole') {
          box(3.6,.17,7.2,.17,'#746e64');
          box(7,1.55,.11,.1,'#3c3938');
        } else if(kind==='street_lamp') {
          box(2.8,.12,5.6,.12,'#323b3d');
          box(5.6,1.4,.1,.1,'#323b3d',.65);
          box(5.5,.62,.16,.35,night?'#ffe29d':'#aaa6a0',1.25,0,night?light:solid);
          lamps.push([x+1.25,y+5.4,z]);
        } else if(kind==='bus_stop' || kind==='stop') {
          box(1.35,.08,2.7,.08,'#484845');
          box(2.45,.7,.55,.09,kind==='stop'?'#b12c27':'#235691');
        } else if(kind==='bench' || kind==='waste_basket') {
          const bench=kind==='bench';
          box(bench?.42:.48,bench?1.55:.5,bench?.16:.95,.5,bench?'#80492a':'#23735d');
          if(bench) for(const dx of [-.58,.58]) box(.19,.1,.38,.35,'#383835',dx);
        }
      }
    }
    lamps.sort(([x,,z],[u,,v])=>Math.hypot(x-focus[0],z-focus[1])-Math.hypot(u-focus[0],v-focus[1]));
    return {solid,light,trees,wire,lamps};
  },[chunks,focus,terrain,night]);
  return <>
    <Instances rows={solid}/><Instances rows={trees} shape="round"/>
    <Instances rows={wire}/><Instances rows={light} glow/>
    {night && lamps.slice(0,3).map((p,i)=><pointLight key={i} position={p} color="#ffca75" intensity={wet?65:45} distance={19}/>)}
  </>;
}
