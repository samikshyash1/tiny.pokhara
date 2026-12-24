import { useEffect,useRef,useState } from 'react';
import { Canvas,useFrame } from '@react-three/fiber';
import { Vector3 } from 'three';
import { Actors } from '../world/Actors.jsx';
import { choices,colors,loadCharacter,notes,traditional,traditionalLook } from '../simulation/wardrobe.js';
import { portraits } from './portraits.js';
import { tripTimes } from '../weather.js';

const everyday=choices.outfit.filter(item=>!traditional.includes(item));
const guide=[...traditional,'Dhaka topi','Bhadgaule topi','Pote','Pashmina shawl','Doko basket'];
const far={eye:[0,1.05,4.6],aim:[0,.9,0]},near={eye:[0,1.63,1.05],aim:[0,1.58,0]};
const keys={hairstyle:'कपाल',outfit:'पहिरन',headwear:'टोपी',footwear:'जुत्ता',accessory:'साथमा',
  skin:'छालाको रङ',hair:'कपालको रङ',fabric:'कपडाको रङ'};
const dressed=(look,outfit)=>({...look,outfit,accessory:'None',
  headwear:outfit==='Daura suruwal'||(outfit==='Gurung dress' && look.type==='Boy')?'Dhaka topi':'None'});

// Ease between the full-length fitting and a close portrait as the wheel zooms.
function Framing({zoom}){
  const aim=useRef(new Vector3(...far.aim)),goal=useRef(new Vector3()),eye=useRef(new Vector3());
  useFrame(({camera},dt)=>{
    const k=1-Math.exp(-Math.min(dt,.1)*7),z=zoom.current;
    eye.current.set(...far.eye).lerp(goal.current.set(...near.eye),z);
    camera.position.lerp(eye.current,k);
    aim.current.lerp(goal.current.set(...far.aim).lerp(eye.current.set(...near.aim),z),k);
    camera.lookAt(aim.current);
  });
  return null;
}

// Render option cards from the player's own look, one per animation frame.
function useThumbnails(look){
  const [thumbs,setThumbs]=useState({});
  const studio=useRef(null),failed=useRef(false),latest=useRef(look);
  latest.current=look;
  const base=[look.type,look.skin,look.hair,look.hairstyle,look.fabric,look.footwear].join();
  const full=base+look.outfit+look.headwear+look.accessory;
  useEffect(()=>()=>studio.current?.dispose(),[]);
  const run=(jobs)=>{
    let frame=0,index=0;
    const step=()=>{
      if(failed.current || index>=jobs.length) return;
      try{
        studio.current??=portraits();
        const [key,profile,shot,heading]=jobs[index++];
        const url=studio.current.shot(profile,shot,heading);
        setThumbs(previous=>({...previous,[key]:url}));
        frame=window.requestAnimationFrame(step);
      }catch(error){
        failed.current=true;
        console.warn('Wardrobe previews unavailable',error);
      }
    };
    frame=window.requestAnimationFrame(step);
    return ()=>window.cancelAnimationFrame(frame);
  };
  useEffect(()=>{
    const look=latest.current;
    return run([
      ...choices.outfit.map(item=>['outfit:'+item,dressed(look,item),'body']),
      ...choices.headwear.map(item=>['headwear:'+item,{...look,headwear:item,accessory:'None'},'bust']),
      ...choices.accessory.map(item=>['accessory:'+item,{...look,accessory:item},
        ['Backpack','Doko basket'].includes(item)?'body':'bust',['Backpack','Doko basket'].includes(item)?2.55:-.32]),
    ]);
  },[base]);
  useEffect(()=>run([['face',latest.current,'face',-.18]]),[full]);
  return thumbs;
}

function Card({label,image,pressed,onClick,wide}){
  return <button type="button" className={'card'+(wide?' wide':'')} aria-pressed={pressed} onClick={onClick}>
    <span className="thumb">{image && <img src={image} alt=""/>}</span>
    <span>{label}{notes[label] && <small lang="ne">{notes[label][0]}</small>}</span>
  </button>;
}

function Swatches({name,value,change}){
  return <fieldset className="swatches"><legend>{name} <small lang="ne">{keys[name]}</small></legend>
    {colors[name].map((color,i)=><button key={color} type="button" aria-label={name+' '+(i+1)} aria-pressed={value===color}
      style={{background:color}} onClick={()=>change(name,color)}/>)}
  </fieldset>;
}

export default function Wardrobe({profile,save,editing}){
  const dialog=useRef(null);
  const [look,setLook]=useState(()=>profile??loadCharacter());
  // How the trip starts, after Yatra's title screen: on foot or on the microbus, and the light.
  const [go,setGo]=useState('Walk');
  const [time,setTime]=useState('Now');
  const [angle,rotate]=useState(-.34);
  const [tab,setTab]=useState('Outfit');
  const [group,setGroup]=useState(()=>traditional.includes(look.outfit)?'Traditional':'Everyday');
  const zoom=useRef(0),drag=useRef(null);
  const thumbs=useThumbnails(look);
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
    // Topi are men's caps; women's dress drops them.
    if(key==='outfit' && ['Saree','Gunyu cholo','Kurta suruwal'].includes(value) && prev.headwear.endsWith('topi')) next.headwear='None';
    return next;
  });
  function randomize(){
    const pick=list=>list[Math.floor(Math.random()*list.length)];
    const girl=look.type==='Girl';
    const outfit=pick(girl?['Saree','Kurta suruwal','Gunyu cholo','Gurung dress','T-shirt','Jacket','Hoodie','College']:
      ['Daura suruwal','Gurung dress','T-shirt','Shirt & jeans','Jacket','Hoodie','Trekking','Winter coat']);
    setLook({...look,outfit,skin:pick(colors.skin),hair:pick(colors.hair),fabric:pick(colors.fabric),
      hairstyle:pick(girl?['Braid','Long','Bun','Ponytail','Bob']:['Short','Side part']),
      headwear:outfit==='Daura suruwal'||(!girl && outfit==='Gurung dress')?'Dhaka topi':pick(['None','None','Cap']),
      accessory:pick(girl && traditional.includes(outfit)?['Pote','Pashmina shawl','None']:['None','Backpack','Glasses'])});
    setGroup(traditional.includes(outfit)?'Traditional':'Everyday');
  }
  const showTab=name=>{
    setTab(name);
    zoom.current=name==='Face'?1:0;
  };
  const actor={profile:look,seed:87291,role:'player',kind:'Walk',outfit:look.outfit,x:0,y:0,z:0,
    heading:angle,phase:0,stride:0,breath:0,umbrella:false};
  const selected=new Set([look.outfit,look.headwear,look.accessory]);
  const guideImage=item=>thumbs[(choices.outfit.includes(item)?'outfit:':choices.headwear.includes(item)?'headwear:':'accessory:')+item];
  return <dialog ref={dialog} className="wardrobe" aria-labelledby="wardrobe-title"
    onCancel={e=>{e.preventDefault();if(editing) save(profile);}}>
    <div className="stage" onWheel={e=>{zoom.current=Math.max(0,Math.min(1,zoom.current+Math.sign(e.deltaY)*-.2));}}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);drag.current=e.clientX;}}
      onPointerMove={e=>{if(drag.current===null) return;rotate(a=>a+(e.clientX-drag.current)*.012);drag.current=e.clientX;}}
      onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
      <Canvas dpr={[1,1.75]} camera={{position:far.eye,fov:30,near:.05}} gl={{alpha:true}}>
        <Framing zoom={zoom}/>
        <hemisphereLight args={['#ffeedd','#6d5648',1.3]}/>
        <directionalLight position={[2.6,5,4]} intensity={2.5} color="#fff1de"/>
        <directionalLight position={[-3,2.2,-2.5]} intensity={1.7} color="#ffc595"/>
        <directionalLight position={[-2,1.6,3]} intensity={.6} color="#b9cdf5"/>
        <Actors actors={[actor]} update={(a,dt)=>{a.breath+=dt*2;}}/>
      </Canvas>
    </div>
    <header className="brand glass"><svg viewBox="0 0 40 24" aria-hidden="true"><path d="M1 22 L12 8 L17 14 L24 3 L39 22 Z M22 6 L24 3 L26 6 L24 8 Z"/></svg>
      <span>Tiny Pokhara · <span lang="ne">सानो पोखरा</span></span></header>
    <nav className="character-tabs glass" aria-label="Character">
      {['Outfit','Accessories','Face'].map(name=><button key={name} type="button" aria-pressed={tab===name}
        onClick={()=>showTab(name)}>{name}</button>)}
      <button type="button" onClick={randomize}>Randomize</button>
    </nav>
    <figure className="face-view glass">
      <figcaption>Face view · <span lang="ne">अनुहार</span></figcaption>
      {thumbs.face ? <img src={thumbs.face} alt="Close view of your character's face"/> : <span className="thumb"/>}
    </figure>
    <section className="closet glass">
      <h1 id="wardrobe-title">Choose your character <span lang="ne">आफ्नो पात्र छान्नुहोस्</span></h1>
      <div className="segmented" role="group" aria-label="Character type">{choices.type.map(type=>
        <button key={type} type="button" aria-pressed={look.type===type}
          onClick={()=>{ if(type===look.type) return; setLook({...look,type,...traditionalLook[type]}); setGroup('Traditional'); }}>
          {type} <span lang="ne">{type==='Girl'?'केटी':'केटा'}</span></button>)}</div>
      {tab==='Outfit' && <>
        <div className="segmented" role="group" aria-label="Wardrobe">{['Everyday','Traditional'].map(name=>
          <button key={name} type="button" aria-pressed={group===name} onClick={()=>setGroup(name)}>
            {name==='Traditional'?<>Traditional <span lang="ne">नेपाली</span></>:name}</button>)}</div>
        <div className="cards">{(group==='Everyday'?everyday:traditional).map(item=>
          <Card key={item} label={item} image={thumbs['outfit:'+item]} pressed={look.outfit===item} onClick={()=>change('outfit',item)}/>)}</div>
        <Swatches name="fabric" value={look.fabric} change={change}/>
      </>}
      {tab==='Accessories' && <>
        <h2>Headwear <small lang="ne">{keys.headwear}</small></h2>
        <div className="cards">{choices.headwear.map(item=><Card key={item} label={item} image={thumbs['headwear:'+item]}
          pressed={look.headwear===item} onClick={()=>change('headwear',item)}/>)}</div>
        <h2>Accessory <small lang="ne">{keys.accessory}</small></h2>
        <div className="cards">{choices.accessory.map(item=><Card key={item} label={item} image={thumbs['accessory:'+item]}
          pressed={look.accessory===item} onClick={()=>change('accessory',item)}/>)}</div>
        <h2>Footwear <small lang="ne">{keys.footwear}</small></h2>
        <div className="chips">{choices.footwear.map(item=><button key={item} type="button" aria-pressed={look.footwear===item}
          onClick={()=>change('footwear',item)}>{item}</button>)}</div>
      </>}
      {tab==='Face' && <>
        <h2>Hairstyle <small lang="ne">{keys.hairstyle}</small></h2>
        <div className="chips">{choices.hairstyle.map(item=><button key={item} type="button" aria-pressed={look.hairstyle===item}
          onClick={()=>change('hairstyle',item)}>{item}</button>)}</div>
        <Swatches name="skin" value={look.skin} change={change}/>
        <Swatches name="hair" value={look.hair} change={change}/>
      </>}
    </section>
    <aside className="guide glass" aria-label="Nepali dress guide">
      <h2>Nepali dress guide <span lang="ne">नेपाली पोसाक</span></h2>
      {guide.map(item=><article key={item} className={selected.has(item)?'current':''}>
        <span className="thumb">{guideImage(item) && <img src={guideImage(item)} alt=""/>}</span>
        <div><h3>{item} <span lang="ne">{notes[item][0]}</span></h3><p>{notes[item][1]}</p>
          {notes[item][2] && <p lang="ne">{notes[item][2]}</p>}</div>
      </article>)}
    </aside>
    <footer className="hints glass">
      <span><kbd>Drag</kbd> Rotate</span><span><kbd>Scroll</kbd> Zoom</span>
      <span className="later"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Walk</span>
      <span className="later"><kbd>Shift</kbd> Run</span><span className="later"><kbd>B</kbd> Catch the microbus</span>
      <input aria-label="Rotate preview" type="range" min="-3.15" max="3.15" step=".01"
        value={Math.atan2(Math.sin(angle),Math.cos(angle))} onChange={e=>rotate(+e.target.value)}/>
    </footer>
    <div className="start">
      {!editing && <div className="trip glass">
        <fieldset><legend>How do you want to go? <span lang="ne">कसरी जाने?</span></legend>
          <div className="segmented">{[['Walk','हिँडेर','🚶'],['Microbus','माइक्रोमा','🚐']].map(([name,ne,glyph])=>
            <button key={name} type="button" aria-pressed={go===name} onClick={()=>setGo(name)}>
              <span aria-hidden="true">{glyph}</span> {name} <span lang="ne">{ne}</span></button>)}</div></fieldset>
        <fieldset><legend>Time of day <span lang="ne">समय</span></legend>
          <div className="segmented">{tripTimes.map(([name,ne])=>
            <button key={name} type="button" aria-pressed={time===name} title={ne} onClick={()=>setTime(name)}>{name}</button>)}</div></fieldset>
      </div>}
      <button type="button" className="enter" onClick={()=>save(look,editing?null:{go,time})}>
        {editing?'Save character':go==='Microbus'?'Catch the microbus':'Start walking'}{' '}
        <span lang="ne">{editing?'सुरक्षित गर्नुहोस्':go==='Microbus'?'माइक्रो चढ्नुहोस्':'हिँड्न सुरु गर्नुहोस्'}</span> <span aria-hidden="true">→</span></button>
    </div>
  </dialog>;
}
