import {useMemo,useLayoutEffect,useRef} from 'react';
import {carryTraffic,population,stepActor} from '../simulation/mobility.js';
import {Actors} from './Actors.jsx';

export function CityLife({patios,landmarks,signals,obstacles,chunks,focus,terrain,spatial,player,night,shadows}) {
  const scene=useMemo(()=>({...population(chunks,focus,terrain,spatial,landmarks,patios),signals}),[chunks,focus,terrain,spatial,signals,landmarks,patios]);
  const previous=useRef([]);
  useLayoutEffect(()=>{
    carryTraffic(previous.current,scene);
    previous.current=scene.actors;
    obstacles.current=scene.actors;
    return ()=>{obstacles.current=[];};
  },[scene,obstacles]);
  return <Actors actors={scene.actors} night={night} shadows={shadows}
    update={(actor,dt)=>stepActor(actor,dt,scene,terrain,spatial,player.current)}/>;
}
