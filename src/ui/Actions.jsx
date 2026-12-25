import { useEffect,useRef,useState } from 'react';
import { destinations } from './destinations.js';
import { project } from '../geo/projection.js';

// Small everyday moments, each on one key: pay the khalasi, greet people, buy a snack, take a photo.
const FARE=30;
const snacks={tea:[['☕','Chiya','चिया',20,'tea']],vendor:[['🥟','Momo','मोमो',150,'snack'],['🌽','Makai','मकै',50,'corn'],
  ['☕','Chiya','चिया',20,'tea']]};
const keys={KeyP:'fare',KeyN:'greet',KeyT:'buy',KeyC:'photo'};
const rupees=n=>'रु '+n.toLocaleString('en-IN');

function load(key,fallback){
  try{ return JSON.parse(window.localStorage.getItem(key)??'null')??fallback; }catch{ return fallback; }
}
function keep(key,value){
  try{ window.localStorage.setItem(key,JSON.stringify(value)); }catch{ /* storage can be unavailable */ }
}

function nearest(actors,ear,range,test){
  let best=null,distance=range;
  for(const actor of actors){
    if(actor.hidden || actor.kind!=='Walk' || actor.role==='player' || !test(actor)) continue;
    const d=Math.hypot(actor.x-ear.x,actor.z-ear.z);
    if(d<distance){ best=actor; distance=d; }
  }
  return best;
}

export function Actions({ride,listener,actors,say,visit}){
  const [wallet,setWallet]=useState(()=>load('tiny-pokhara-wallet',1000));
  const [photos,setPhotos]=useState(()=>load('tiny-pokhara-photos',[]));
  const [near,setNear]=useState({});
  const [fare,setFare]=useState('none');
  const [popup,setPopup]=useState(null);
  const [flash,setFlash]=useState(0);
  const context=useRef({});
  useEffect(()=>keep('tiny-pokhara-wallet',wallet),[wallet]);
  useEffect(()=>keep('tiny-pokhara-photos',photos),[photos]);
  useEffect(()=>{
    if(!popup) return;
    const timer=window.setTimeout(()=>setPopup(null),popup.time??3600);
    return ()=>window.clearTimeout(timer);
  },[popup]);

  // The khalasi comes round for the fare a little after the microbus pulls away, and asks again if ignored.
  const riding=Boolean(ride?.inside) && /Request stop|Stopping/.test(ride?.action??'');
  const aboard=Boolean(ride?.inside);
  const busy=Boolean(ride?.locked) && !aboard;
  useEffect(()=>{ if(!aboard) setFare('none'); },[aboard]);
  useEffect(()=>{
    if(!riding || fare==='paid') return;
    const timer=window.setTimeout(()=>{
      setFare('asked');
      say('conductor:fare',{cabin:true});
    },fare==='asked'?18000:7000);
    return ()=>window.clearTimeout(timer);
  },[riding,fare,say]);

  // What is within reach of the traveller, refreshed a few times a second.
  useEffect(()=>{
    const timer=window.setInterval(()=>{
      const ear=listener.current;
      if(!ear || aboard || busy){ setNear(n=>n.person||n.vendor||n.place?{}:n); return; }
      const person=nearest(actors.current??[],ear,4.5,a=>!['vendor','tea'].includes(a.role));
      const vendor=nearest(actors.current??[],ear,5,a=>a.role==='vendor'||a.role==='tea');
      const place=destinations.find(p=>{
        const [x,z]=project(p.coordinates);
        return Math.hypot(x-ear.x,z-ear.z)<Math.max(60,(p.radius??0)*2.5);
      });
      context.current={person,vendor,place};
      setNear(n=>n.person===person && n.vendor===vendor && n.place===place ? n : {person,vendor,place});
    },350);
    return ()=>window.clearInterval(timer);
  },[listener,actors,aboard,busy]);

  function act(kind){
    const {person,vendor,place}=context.current;
    if(kind==='fare' && aboard && fare!=='paid'){
      const paid=FARE>=50?100:50;
      if(wallet<FARE) return setPopup({kind:'note',text:'Not enough money · पैसा पुगेन'});
      say('player:fare',{cabin:true});
      window.setTimeout(()=>say('conductor:change',{cabin:true}),1300);
      setWallet(w=>w-FARE);
      setFare('paid');
      setPopup({kind:'fare',paid,change:paid-FARE,time:4200});
    } else if(kind==='greet' && person){
      say('player:greet',{at:person});
      window.setTimeout(()=>say('greet',{at:person}),900);
      setPopup({kind:'greet',time:2400});
    } else if(kind==='buy' && vendor){
      const list=snacks[vendor.role==='tea'?'tea':'vendor'];
      const [icon,name,nepali,price,cue]=list[(vendor.seed??0)%list.length];
      if(wallet<price) return setPopup({kind:'note',text:'Not enough money · पैसा पुगेन'});
      say('player:'+cue,{at:vendor});
      window.setTimeout(()=>say('vendor:'+cue,{at:vendor}),1100);
      setWallet(w=>w-price);
      setPopup({kind:'buy',icon,name,nepali,price,time:3800});
    } else if(kind==='photo' && place){
      setFlash(f=>f+1);
      visit?.(place.id);
      const shot={id:place.id,name:place.name,nepali:place.nepali,at:Date.now()};
      setPhotos(list=>[...list.slice(-23),shot]);
      setPopup({kind:'photo',...shot,image:place.image?.url,time:4200});
    }
  }
  const actRef=useRef(act);
  actRef.current=act;
  useEffect(()=>{
    const down=e=>{
      const kind=keys[e.code];
      if(!kind || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select') ||
        document.querySelector('dialog[open]')) return;
      actRef.current(kind);
    };
    window.addEventListener('keydown',down);
    return ()=>window.removeEventListener('keydown',down);
  },[]);

  const prompts=[
    aboard && fare!=='paid' && ['fare','P',fare==='asked'?'Pay the fare':'Pay fare',rupees(FARE)],
    !aboard && near.person && ['greet','N','Namaste','नमस्ते'],
    !aboard && near.vendor && ['buy','T',near.vendor.role==='tea'?'Buy chiya':'Buy a snack','किन्नुहोस्'],
    !aboard && near.place && ['photo','C','Take a photo',near.place.name],
  ].filter(Boolean);
  return <>
    <span className="wallet" title="Money in your purse">👛 {rupees(wallet)}{photos.length>0 && <> · 📷 {photos.length}</>}</span>
    {fare==='asked' && aboard && <p className="speech" role="status"><b>Khalasi</b> भाडा दिनुस् है! <small>Fare please</small></p>}
    {prompts.length>0 && <div className="prompts" aria-label="Actions">{prompts.map(([kind,key,label,note])=>
      <button key={kind} type="button" onClick={e=>{e.currentTarget.blur();act(kind);}}><kbd>{key}</kbd> {label} <small>{note}</small></button>)}</div>}
    {popup && <div className={'popup '+popup.kind} role="status" key={popup.kind+(popup.at??'')+popup.price}>
      {popup.kind==='fare' && <><div className="notes"><span className="note">{rupees(popup.paid)}</span><span className="coin">{rupees(popup.change)}</span></div>
        <b>Fare paid · भाडा तिर्नुभयो</b><small>{rupees(popup.paid)} given, {rupees(popup.change)} change back</small></>}
      {popup.kind==='greet' && <><span className="big" aria-hidden="true">🙏</span><b>नमस्ते!</b><small>Namaste</small></>}
      {popup.kind==='buy' && <><span className="big steam" aria-hidden="true">{popup.icon}</span><b>{popup.name} · <span lang="ne">{popup.nepali}</span></b><small>{rupees(popup.price)}</small></>}
      {popup.kind==='photo' && <figure className="polaroid">{popup.image ? <img src={popup.image} alt=""/> : <span className="big" aria-hidden="true">🏞</span>}
        <figcaption><b>{popup.name}</b> <span lang="ne">{popup.nepali}</span></figcaption></figure>}
      {popup.kind==='note' && <b>{popup.text}</b>}
    </div>}
    {flash>0 && <i className="flash" key={flash} aria-hidden="true"/>}
  </>;
}
