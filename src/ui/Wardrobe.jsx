import { useEffect,useRef,useState } from 'react';
import { Canvas,useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { Actors } from '../world/Actors.jsx';
import { choices,colors,loadCharacter,notes } from '../simulation/wardrobe.js';

const labels={hairstyle:'कपाल',outfit:'पहिरन',headwear:'टोपी',footwear:'जुत्ता',accessory:'साथमा',
  skin:'छालाको रङ',hair:'कपालको रङ',fabric:'कपडाको रङ'};
const views={Full:{eye:[0,1,3.65],aim:[0,.89,0]},Face:{eye:[0,1.62,.95],aim:[0,1.6,0]}};

// Ease between the full-length fitting and a close portrait of the face and topi.
function Framing({view}){
  const aim=useRef(new Vector3(...views.Full.aim)),goal=new Vector3();
  useFrame(({camera},dt)=>{
    const k=1-Math.exp(-Math.min(dt,.1)*7);
    camera.position.lerp(goal.set(...views[view].eye),k);
    aim.current.lerp(goal.set(...views[view].aim),k);
    camera.lookAt(aim.current);
  });
  return null;
}

export default function Wardrobe({profile,save,editing}){
  const dialog=useRef(null);
  const [look,setLook]=useState(()=>profile??loadCharacter());
  const [angle,rotate]=useState(-.34);
  const [view,setView]=useState('Full');
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    window.dispatchEvent(new window.Event('city-pause'));
    return ()=>node.close();
  },[]);
  const change=(key,value)=>setLook(prev=>{
    const next={...prev,[key]:value};
    // Daura suruwal is incomplete without a topi.
    if(key==='outfit' && value==='Daura suruwal' && prev.headwear==='None') next.headwear='Dhaka topi';
    return next;
  });
  const actor={profile:look,seed:87291,role:'player',kind:'Walk',outfit:look.outfit,x:0,y:0,z:0,
    heading:angle,phase:0,stride:0,breath:0};
  const shown=[look.outfit,look.headwear,look.accessory].filter(item=>notes[item]);
  return <dialog ref={dialog} className="wardrobe" aria-labelledby="wardrobe-title"
    onCancel={e=>{e.preventDefault();if(editing) save(profile);}}>
    <header><small>TINY POKHARA · सानो पोखरा</small><h1 id="wardrobe-title">Choose your character
      <span lang="ne">आफ्नो पात्र छान्नुहोस्</span></h1></header>
    <div className="wardrobe-body">
      <div className="fitting">
        <Canvas dpr={[1,1.5]} camera={{position:views.Full.eye,fov:32,near:.05}}>
          <Framing view={view}/>
          <hemisphereLight args={['#fff1df','#8a6a58',1.25]}/>
          <directionalLight position={[2.6,5,4]} intensity={2.4} color="#fff3e2"/>
          <directionalLight position={[-3,2.2,-2.5]} intensity={1.5} color="#ffc9a0"/>
          <directionalLight position={[-2,1.6,3]} intensity={.55} color="#b9cdf5"/>
          <Actors actors={[actor]} update={(a,dt)=>{a.breath+=dt*2;}}/>
        </Canvas>
        <div className="fitting-view" role="group" aria-label="Preview framing">
          {Object.keys(views).map(name=><button key={name} type="button" aria-pressed={view===name}
            onClick={()=>setView(name)}>{name==='Full'?'Full · पूरा':'Face · अनुहार'}</button>)}
        </div>
        <input aria-label="Rotate preview" type="range" min="-3.15" max="3.15" step=".01" value={angle} onChange={e=>rotate(+e.target.value)}/>
      </div>
      <div className="wardrobe-options">
        <div className="time-options">{choices.type.map(type=><button key={type} aria-pressed={look.type===type}
          onClick={()=>type!==look.type && setLook({...look,type,hairstyle:type==='Girl'?'Braid':'Short'})}>
          {type} <span lang="ne">{type==='Girl'?'केटी':'केटा'}</span></button>)}</div>
        {Object.entries(choices).slice(1).map(([key,items])=><label key={key}>
          <span>{key}<small lang="ne">{labels[key]}</small></span>
          <select value={look[key]} onChange={e=>change(key,e.target.value)}>{items.map(v=>
            <option key={v} value={v}>{notes[v]?v+' · '+notes[v][0]:v}</option>)}</select>
        </label>)}
        {Object.entries(colors).map(([key,items])=><fieldset key={key}><legend>{key} <small lang="ne">{labels[key]}</small></legend>
          {items.map((color,i)=><button key={color} aria-label={key+' '+(i+1)} aria-pressed={look[key]===color}
            style={{background:color}} onClick={()=>change(key,color)}/>)}
        </fieldset>)}
      </div>
    </div>
    {shown.length>0 && <aside className="culture" aria-label="About this dress">
      {shown.map(item=><p key={item}><strong>{item} <span lang="ne">{notes[item][0]}</span></strong> {notes[item][1]}</p>)}
    </aside>}
    <button className="enter" onClick={()=>save(look)}>{editing?'Save character':'Enter Pokhara'}{' '}
      <span lang="ne">{editing?'सुरक्षित गर्नुहोस्':'पोखरा पस्नुहोस्'}</span></button>
  </dialog>;
}
