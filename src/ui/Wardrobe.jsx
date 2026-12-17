import { useEffect,useRef,useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Actors } from '../world/Actors.jsx';
import { outfits } from '../simulation/people.js';

const choices={
  type:['Boy','Girl'], hairstyle:['Short','Side part','Bun','Ponytail','Bob'],
  outfit:outfits,footwear:['Sneakers','Boots','Casual shoes'],accessory:['None','Backpack','Cap','Glasses'],
};
const colors={
  skin:['#885338','#a36542','#c88b63','#db9f73','#ecba94'],
  hair:['#20191b','#392727','#58342b','#7f5142','#393536'],
  fabric:['#196a79','#b94e49','#f0ba49','#eee5d2','#456e50','#72519d','#263651','#c66a8c'],
};
export const initial={type:'Boy',skin:colors.skin[2],hair:colors.hair[0],hairstyle:'Short',outfit:outfits[0],
  footwear:'Sneakers',fabric:colors.fabric[0],accessory:'Backpack'};

export default function Wardrobe({profile=initial,save,editing}){
  const dialog=useRef(null);
  const [look,setLook]=useState(profile);
  const [angle,rotate]=useState(-.34);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    window.dispatchEvent(new window.Event('city-pause'));
    return ()=>node.close();
  },[]);
  const change=(key,value)=>setLook(prev=>({...prev,[key]:value}));
  const actor={profile:look,seed:87291,role:'player',kind:'Walk',outfit:look.outfit,x:0,y:0,z:0,
    heading:angle,phase:0,stride:0,breath:0};
  return <dialog ref={dialog} className="wardrobe" aria-labelledby="wardrobe-title"
    onCancel={e=>{e.preventDefault();if(editing) save(profile);}}>
    <header><small>TINY POKHARA · सानो पोखरा</small><h1 id="wardrobe-title">Choose your character</h1></header>
    <div className="wardrobe-body">
      <div className="fitting">
        <Canvas dpr={[1,1.5]} camera={{position:[0,1,3.65],fov:32,near:.05}} onCreated={({camera})=>camera.lookAt(0,.89,0)}>
          <ambientLight intensity={1.6}/><directionalLight position={[3,6,4]} intensity={2.3}/>
          <directionalLight position={[-3,2,-2]} intensity={1.4} color="#ffe1bc"/>
          <Actors actors={[actor]} update={(a,dt)=>{a.breath+=dt*2;}}/>
        </Canvas>
        <input aria-label="Rotate preview" type="range" min="-3.15" max="3.15" step=".01" value={angle} onChange={e=>rotate(+e.target.value)}/>
      </div>
      <div className="wardrobe-options">
        <div className="time-options">{choices.type.map(type=><button key={type} aria-pressed={look.type===type}
          onClick={()=>setLook({...look,type,hairstyle:type==='Girl'?'Ponytail':'Short'})}>{type}</button>)}</div>
        {Object.entries(choices).slice(1).map(([key,items])=><label key={key}>{key}
          <select value={look[key]} onChange={e=>change(key,e.target.value)}>{items.map(v=><option key={v}>{v}</option>)}</select>
        </label>)}
        {Object.entries(colors).map(([key,items])=><fieldset key={key}><legend>{key}</legend>
          {items.map((color,i)=><button key={color} aria-label={key+' '+(i+1)} aria-pressed={look[key]===color}
            style={{background:color}} onClick={()=>change(key,color)}/>)}
        </fieldset>)}
      </div>
    </div>
    <button className="enter" onClick={()=>save(look)}>{editing?'Save character':'Enter Pokhara'}</button>
  </dialog>;
}
