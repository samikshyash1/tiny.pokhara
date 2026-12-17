import {useMemo,useEffect} from 'react';
import {population,stepActor} from '../simulation/mobility.js';
import {Actors} from './Actors.jsx';

export function CityLife({landmarks,signals,obstacles,chunks,focus,terrain,spatial,player,night,shadows}) {
  const scene=useMemo(()=>({...population(chunks,focus,terrain,spatial,landmarks),signals}),[chunks,focus,terrain,spatial,signals,landmarks]);
  useEffect(()=>{
    obstacles.current=scene.actors;
    return ()=>{obstacles.current=[];};
  },[scene,obstacles]);
  return <Actors actors={scene.actors} night={night} shadows={shadows}
    update={(actor,dt)=>stepActor(actor,dt,scene,terrain,spatial,player.current)}/>;
}
