import { segment } from './people.js';
import { microbus } from './microbus.js';
const paints=['#d3d7d5','#346183','#bd4438','#34413d','#e3b746','#376967'];

export function vehicle(emit,actor,night) {
  // Bounce the sprung body only. Keep the tyres in contact with the road.
  const draw=(shape,x,y,...args)=>emit(shape,x,y+(actor.bob??0),...args);
  const {kind,seed,phase}=actor;
  const paint=paints[seed%paints.length],steel='#889191',rubber='#242726',glass='#324d5b';
  const box=(...args)=>draw('box',...args);
  const tyre=(x,z,r,w)=>{
    const yaw=z>0?-(actor.steering??0)*.44:0;
    emit('wheel',x,r,z,2*r,w,2*r,rubber,phase,Math.PI/2,yaw);
    emit('wheel',x,r,z,1.25*r,w+.012,1.25*r,steel,phase,Math.PI/2,yaw);
    for(let i=0;i<3;i++) emit('box',x,r,z,w+.022,.039,r*1.11,'#374246',phase+i*Math.PI/3,0,yaw);
  };
  const lamp=(x,y,z,w,color)=>draw(night?'lit':'box',x,y,z,w,.14,.075,color);
  if(kind==='Bus' || kind==='Delivery'){
    const bus=kind==='Bus',length=bus?8:4.9,end=length/2;
    box(0,.845,0,2.21,1.07,length,paint);
    if(!bus) box(0,1.896,-.75,2.19,1.26,length-1.5,'#d8dad3');
    else {
      draw('glass',0,1.935,-end,2.05,1.11,.035,'#adc4c6');
      for(const side of [-1,1]) for(let i=0;i<6;i++){
        box(side*.68,1.415,end-.86-i*1.25,.52,.76,.21,'#345568');
      }
    }
    box(0,2.61,0,2.24,.16,length,'#e4e4d8');
    draw('glass',0,1.934,end,2.09,1.15,.04,'#a0c6df');
    box(0,.91,end+.05,1.32,.34,.06,rubber);
    box(0,1.92,end,.072,1.2,.072,paint);
    box(0,.54,end,2.22,.22,.09,steel);
    for(const side of [-1,1]){
      for(const z of [-end*.64,end*.64]) tyre(side*1.01,z,.42,.26);
      for(let i=0;i<(bus?6:1);i++){
        draw('glass',side*1.08,1.927,end-.7-i*1.32,.05,1.16,1.255,'#adc4c6');
        box(side*1.08,1.93,end-.065-i*1.32,.075,1.21,.113,paint);
      }
      box(side*1.08,1.93,-end+.06,.075,1.21,.113,paint);
      box(side*1.19,2.08,end-.29,.23,.38,.17,rubber);
      box(side*1.114,1.048,end-1.56,.035,1.76,.065,steel);
      box(side*1.11,1.17,0,.06,.18,length,'#f8cb4f');
      lamp(side*.84,.8,end,.37,'#ffeeac');
      lamp(side*.84,.8,-end,.37,'#ff4131');
    }
    if(!bus) for(const x of [-.5,.5]) box(x,1.53,-end,.95,1.8,.07,steel);
    return;
  }
  if(kind==='Microbus') return microbus(draw,actor,night,tyre,lamp);
  if(kind==='Car' || kind==='Taxi'){
    if(kind==='Taxi') box(0,1.59,0,.57,.22,.29,'#ffd037');
    box(0,.61,0,1.77,.62,4.1,paint);
    for(const s of [-1,1]){
      draw('glass',s*.779,1.15,-.24,.026,.51,2.18,'#a7c6d4');
      draw('glass',0,1.15,-.24+s*1.12,1.56,.57,.026,'#afcddd',-s*.35);
      for(const z of [.37,-.74]){
        box(s*.412,1.064,z,.56,.485,.162,'#363b40',-.11);
        box(s*.893,.81,z,.196,.043,.028,steel);
      }
      box(s*.891,.62,-.27,.021,.49,.023,rubber);
    }
    box(0,1.008,.72,1.38,.171,.263,rubber);
    if(kind==='Taxi') for(let i=-3;i<=3;i++) for(const s of [-1,1]) box(.896*s,.64,i*.329,.02,.13,.167,'#ffcf48');
    box(0,1.431,-.24,1.65,.11,2.45,paint);
    box(0,.52,2.05,1.15,.22,.05,rubber);
    box(0,.35,-2.05,1.78,.14,.09,rubber);
    box(0,.579,-2.066,.421,.148,.04,'#b42427');
    box(0,.843,-2.063,.761,.037,.05,steel);
    box(0,1.064,-1.477,1.264,.032,.06,rubber);
    box(0,1.457,-1.51,1.67,.057,.21,paint);
    for(const side of [-1,1]) box(side*.666,1.511,-.28,.044,.055,1.85,steel);
    for(const s of [-1,1]){
      for(const z of [-1.34,-.28,.85]) box(s*.78,1.15,z,.08,.55,.09,paint);
      for(const z of [-1.29,1.29]) tyre(s*.835,z,.33,.23);
      box(s*.912,1.04,.75,.24,.135,.24,paint);
      lamp(s*.63,.763,2.055,.405,'#fff5bf');
      lamp(s*.67,.763,-2.055,.356,'#ff4326');
    }
    return;
  }
  const lean=Math.min(.14,Math.abs(actor.speed??0)*.008);
  const jacket=actor.profile?.fabric??paints[(seed+2)%6];
  const scooter=kind==='Scooter',r=scooter?.237:.305;
  for(const s of [-1,1]) tyre(0,s*.674,r,.145);
  box(0,.34,-.03,.37,.132,1.41,rubber);
  draw('round',0,.59,-.37,.503,.444,.922,paint);
  box(0,.787,-.257,.416,.12,.762,rubber);
  if(scooter) box(0,.69,.48,.443,.704,.169,paint,-.18);
  else draw('round',0,.76,.209,.465,.467,.625,paint);
  box(0,.72,.596,.094,.895,.116,steel,-.237);
  box(0,1.126,.467,.794,.074,.08,steel);
  lamp(0,1.028,.631,.247,'#fff5bf');
  lamp(0,.668,-.81,.231,'#ff3016');
  const pitch=(scooter?.085:.239)+lean;
  const shoulder=-.163+.48*Math.sin(pitch);
  draw('torso',0,1.157,-.163+.251*Math.sin(pitch),.436,.585,.287,jacket,pitch);
  draw('round',0,.889,-.166,.389,.248,.278,glass);
  draw('round',0,1.455,shoulder,.124,.178,.14,actor.profile?.skin??'#ad7450');
  box(.191,.53,-.39,.115,.125,.715,steel);
  box(0,.661,-.791,.231,.145,.031,'#a2302a');
  draw('round',0,1.59,shoulder+.047,.278,.306,.31,rubber);
  draw('round',0,1.609,shoulder+.158,.265,.137,.15,steel);
  for(const side of [-1,1]) {
    const kneeZ=scooter?.267:.248;
    const ankleZ=scooter?.246:.051;
    segment(draw,'thigh',.159*side,.89,-.165,.25*side,.712,kneeZ,.178,.19,glass,.097);
    segment(draw,'calf',.25*side,.712,kneeZ,.226*side,.374,ankleZ,.143,.153,glass,.09);
    draw('shoe',.226*side,.345,ankleZ+.05,.136,.131,.262,rubber);
    const elbowZ=shoulder+.226;
    segment(draw,'arm',.193*side,1.363,shoulder,.267*side,1.169,elbowZ,.133,.142,jacket,.114);
    segment(draw,'arm',.267*side,1.169,elbowZ,.257*side,1.126,.459,.109,.111,jacket,.082);
    box(.368*side,1.214,.527,.021,.216,.032,rubber,0,-side*.43);
    draw('round',.415*side,1.329,.527,.149,.105,.056,steel);
    draw('round',.257*side,1.126,.459,.099,.109,.135,rubber);
  }
}
