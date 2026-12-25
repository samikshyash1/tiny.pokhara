import { useEffect,useRef,useState } from 'react';
import { tripTimes } from '../weather.js';
import { destinations } from './destinations.js';

const glyph={Temple:'🛕','Buddhist stupa':'☸',Waterfall:'💦',Cave:'⛰',Museum:'🏔',Gorge:'🌉',Viewpoint:'🌄',
  Monument:'🔱',Monastery:'☸',Neighborhood:'🏘',Park:'🌳',Lake:'🛶'};

// Title screen after Yatra's: one traveller, a destination and the light, then into Pokhara.
export default function Start({ready,start,choices=destinations}){
  const dialog=useRef(null);
  const [goal,setGoal]=useState('');
  const [time,setTime]=useState('Now');
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    window.dispatchEvent(new window.Event('city-pause'));
    return ()=>node.close();
  },[]);
  const place=choices.find(item=>item.id===goal);
  return <dialog ref={dialog} className="start-screen" aria-labelledby="start-title" onCancel={e=>e.preventDefault()}>
    <header className="mark">
      <h1 id="start-title">Pokhara <span lang="ne">पोखरा</span></h1>
      <p>Walk the lakeside, hop on a microbus, hear the city.</p>
    </header>
    <section className="deck">
      <fieldset className="where">
        <legend>Where to? <span lang="ne">कहाँ जाने?</span></legend>
        <div className="places">
          <button type="button" aria-pressed={!goal} onClick={()=>setGoal('')}>
            <span className="icon" aria-hidden="true">🚶‍♀️</span><b>Just walk</b><small>Lakeside · <span lang="ne">लेकसाइड</span></small></button>
          {choices.map(item=><button key={item.id} type="button" aria-pressed={goal===item.id} onClick={()=>setGoal(item.id)}>
            {item.image ? <img src={item.image.url} alt="" loading="lazy"/> : <span className="icon" aria-hidden="true">{glyph[item.category]??'📍'}</span>}
            <b>{item.name}</b><small lang="ne">{item.nepali}</small></button>)}
        </div>
      </fieldset>
      <fieldset className="when">
        <legend>Time of day <span lang="ne">समय</span></legend>
        <div className="segmented">{tripTimes.map(([name,ne])=>
          <button key={name} type="button" aria-pressed={time===name} title={ne} onClick={()=>setTime(name)}>{name}</button>)}</div>
      </fieldset>
      <button type="button" className="go" disabled={!ready} onClick={()=>start({place,time})}>
        {!ready?'Loading Pokhara…':place?<>Ride the microbus to {place.name}</>:'Go to Pokhara'}
        {ready && <span lang="ne">{place?'माइक्रो चढ्नुहोस्':'पोखरा जाऔं'}</span>} {ready && <span aria-hidden="true">→</span>}</button>
      <p className="keys"><span><b>W A S D</b> walk</span><span><b>Shift</b> run</span><span><b>B</b> microbus</span>
        <span><b>F</b> board / stop</span><span><b>P</b> pay fare</span><span><b>N</b> namaste</span><span><b>T</b> buy chiya</span><span><b>C</b> photo</span><span><b>V</b> view</span><span><b>Esc</b> menu</span></p>
    </section>
  </dialog>;
}
