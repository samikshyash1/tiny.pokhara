import { segment } from './people.js';
import { microbus,plate } from './microbus.js';
const cars=['#e9ebe8','#c9ccca','#8e9497','#b3262a','#24456f','#2f3134','#7b1f2a','#d9d2bf','#3c6e8f'];
const bikes=['#1e1f22','#b2232b','#1d4d8c','#e9e6df','#2c2d31','#8a8f93'];
const helmets=['#f1efe9','#1b1c1f','#c52e2c','#284f93','#e7b324','#30343a'];
const jackets=['#2f3238','#1f3c5a','#6b3a2c','#4b5548','#8b1e2c','#c8b79c','#2b2b2b'];
const jeans=['#2f415a','#3b3a3c','#4a3c2f','#263445'];
const skins=['#b9744f','#945535','#dd986a','#c88a5f'];

export function vehicle(emit,actor,night) {
  // Bounce the sprung body only. Keep the tyres in contact with the road.
  const draw=(shape,x,y,...args)=>emit(shape,x,y+(actor.bob??0),...args);
  const {kind,seed,phase}=actor;
  const rubber='#242726';
  const box=(...args)=>draw('box',...args);
  const tyre=(x,z,r,w,rim='#5c6366',spoke='#c3c9cb',spokes=3)=>{
    const yaw=z>0?-(actor.steering??0)*.44:0;
    emit('tyre',x,r,z,2*r,w,2*r,rubber,phase,Math.PI/2,yaw);
    emit('wheel',x,r,z,1.32*r,w*.82,1.32*r,rim,phase,Math.PI/2,yaw);
    for(let i=0;i<spokes;i++) emit('box',x,r,z,w*.86,.09*r,r*1.26,spoke,phase+i*Math.PI/spokes,0,yaw);
  };
  const lamp=(x,y,z,w,color)=>draw(night?'lit':'box',x,y,z,w,.14,.075,color);
  if(kind==='Bus') return coach(draw,actor,tyre,lamp,night);
  if(kind==='Delivery') return lorry(draw,actor,tyre,lamp,night);
  if(kind==='Microbus') return microbus(draw,actor,night,tyre,lamp);
  if(kind==='Car' || kind==='Taxi'){
    // Alto-sized taxis; private cars vary between small hatch, Swift-sized and an SUV stance.
    const taxi=kind==='Taxi',body=taxi?(seed%4?'#eeeee8':'#e6c13c'):cars[seed%cars.length];
    const [kx,ky,kz,r]=taxi?[.95,.97,.92,.3]:[[1,1,1,.31],[1.05,1.13,1.08,.34],[.95,.97,.92,.3]][(seed>>>2)%3];
    const at=(shape,x,y,z,w,h,d,...rest)=>draw(shape,x*kx,y*ky,z*kz,w*kx,h*ky,d*kz,...rest);
    const box=(...args)=>at('box',...args);
    const trim='#1c1f21',glass='#22303a',chrome='#c9cfd1';
    at('hatch',0,0,0,1,1,1,body);
    at('canopy',0,0,0,1,1,1,glass);
    at('roof',0,0,0,1,1,1,body);
    for(const s of [-1,1]){
      segment(at,'box',s*.665,.92,.68,s*.5,1.36,-.06,.06,.075,body,.05);
      segment(at,'box',s*.7,.92,-.46,s*.56,1.42,-.46,.05,.11,trim,.02);
      segment(at,'box',s*.69,.92,-1.5,s*.55,1.38,-1.3,.05,.34,body,.02);
      for(const z of [-1.29,1.29]) tyre(s*.73*kx,z*kz,r,.19*kx);
      for(const z of [.63,-.45,-1.2]) box(s*.828,.62,z,.012,.5,.014,trim);
      for(const z of [.12,-.95]) box(s*.835,.84,z,.03,.035,.14,taxi||seed%3?body:chrome);
      at('round',s*.8,1.0,.5,.13,.09,.07,body,0,0,s*.3);
      at('round',s*.58,.74,1.81,.36,.12,.18,'#a9b7bd',0,0,s*.42);
      at(night?'lit':'round',s*.64,.86,-1.87,.2,.27,.14,'#c4231e',0,0,-s*.5);
      box(s*.43,1.0,.62,.5,.02,.03,trim,0,0,s*.12);
      if(night) at('lit',s*.6,.74,1.92,.22,.07,.05,'#fff6d8');
    }
    box(0,.62,1.9,.62,.14,.1,trim);
    box(0,.4,1.88,.95,.12,.1,trim);
    box(0,.3,-1.9,1.4,.1,.12,trim);
    box(0,.5,1.29,1.42,.36,.8,'#151617');
    box(0,.5,-1.29,1.42,.36,.8,'#151617');
    plate(box,0,.48,1.965,.4,1,taxi?'#121314':'#c4231e');
    plate(box,0,.6,-1.97,.4,-1,taxi?'#121314':'#c4231e');
    if(taxi){
      at('slab',0,1.53,-.75,.6,.16,.24,'#f6d33a');
      box(0,1.53,-.75,.44,.06,.25,'#151617');
      if(night) at('lit',0,1.6,-.75,.5,.03,.2,'#fff2b0');
    }
    return;
  }
  const scooter=kind==='Scooter',r=scooter?.237:.305;
  const color=scooter?cars[(seed+3)%cars.length]:bikes[seed%bikes.length];
  const black='#18191b',dark='#3a3d40',chrome='#c6ccce';
  for(const s of [-1,1]) tyre(0,s*.674,r,scooter?.11:s>0?.09:.115,scooter?chrome:black,scooter?chrome:black,scooter?3:2);
  const steer=-(actor.steering??0)*.44;
  if(scooter){
    draw('fender',0,r,.674,.15,.66,.66,color,0,0,steer);
    segment(draw,'box',0,r,.674,0,.62,.63,.08,.07,dark,.05);
    draw('apron',0,.75,.5,.5,.82,.38,color,-.22);
    box(0,.43,.02,.36,.07,.66,black);
    draw('pod',0,.6,-.43,.4,.44,.88,color,.06);
    box(0,.49,-.36,.405,.06,.7,dark);
    draw('saddle',0,.86,-.33,.33,.11,.7,black,.04);
    draw('cowl',0,1.09,.53,.52,.13,.26,color,.1);
    box(0,1.12,.5,.7,.03,.03,dark);
    for(const s of [-1,1]) draw('round',s*.34,1.12,.5,.05,.05,.12,black,0,Math.PI/2);
    draw('round',0,.95,.71,.2,.11,.07,chrome,-.3);
    draw('pod',.11,.3,-.6,.1,.18,.42,dark);
    draw('pod',-.13,.36,-.56,.1,.1,.34,'#6b6f71',.1);
    draw(night?'lit':'round',0,.78,-.86,.16,.07,.06,'#d92d22');
    if(night) draw('lit',0,.96,.75,.14,.06,.03,'#fff6d8');
    plate(box,0,.62,-.88,.17,-1,'#c4231e');
  }
  else{
    draw('fender',0,r,.674,.12,.74,.74,black,0,0,steer);
    for(const s of [-1,1]){
      segment(draw,'box',s*.07,r,.674,s*.07,.98,.5,.04,.04,chrome,.05);
      segment(draw,'box',s*.07,.62,.58,s*.07,.98,.5,.055,.055,black,.02);
      segment(draw,'box',s*.05,.42,-.1,s*.08,r,-.674,.04,.06,black,.02);
      segment(draw,'box',s*.1,r+.05,-.62,s*.1,.8,-.44,.035,.035,'#a3a9ac',.02);
      for(const z of [.04,-.32]) box(s*.16,.42,z,.11,.025,.035,black);
      draw('pod',s*.1,.72,-.26,.05,.17,.3,color,.15);
    }
    draw('cowl',0,1.01,.62,.32,.3,.3,color,-.3);
    draw('round',0,.98,.73,.16,.14,.07,'#e8eef0',-.3);
    box(0,1.1,.48,.68,.03,.03,dark);
    for(const s of [-1,1]){
      draw('round',s*.34,1.1,.48,.04,.04,.12,black,0,Math.PI/2);
      segment(draw,'box',s*.26,1.1,.49,s*.3,1.32,.46,.015,.015,dark,.02);
      draw('round',s*.31,1.34,.46,.12,.07,.03,black);
    }
    segment(draw,'box',0,.98,.48,0,.6,-.1,.07,.07,black,.04);
    draw('tank',0,.93,.2,.38,.26,.52,color);
    box(0,.88,.2,.385,.03,.3,'#e9e4d8');
    draw('round',0,.46,.0,.27,.3,.42,dark);
    draw('round',.1,.43,.0,.1,.2,.24,chrome);
    for(let i=0;i<4;i++) box(0,.58+i*.04,.2,.24,.016,.2,'#8d9295',.38);
    draw('saddle',0,.88,-.3,.3,.1,.62,black,.09);
    draw('pod',0,.83,-.6,.22,.14,.42,color,.2);
    segment(draw,'round',-.06,.6,.25,-.13,.33,-.05,.06,.06,chrome,.08);
    draw('pod',-.15,.44,-.43,.11,.12,.56,'#2a2b2d',-.14);
    draw('round',-.15,.48,-.71,.07,.07,.04,chrome);
    box(.1,.36,-.36,.02,.07,.6,black);
    segment(draw,'box',0,.78,-.72,0,.62,-.86,.12,.03,black,.02);
    draw(night?'lit':'round',0,.82,-.8,.12,.06,.06,'#d92d22');
    if(night) draw('lit',0,.98,.77,.1,.06,.02,'#fff6d8');
    plate(box,0,.6,-.865,.2,-1,'#c4231e');
  }
  // Rider: helmet on, jacket, knees to the tank or feet on the floorboard.
  const lean=Math.min(.14,Math.abs(actor.speed??0)*.008);
  const jacket=actor.profile?.fabric??jackets[(seed>>>2)%jackets.length];
  const pants=jeans[(seed>>>3)%jeans.length],skin=actor.profile?.skin??skins[seed%skins.length];
  const pitch=(scooter?.05:.26)+lean,hipY=scooter?.95:.97,hipZ=scooter?-.3:-.3;
  const neckY=hipY+.52*Math.cos(pitch),neckZ=hipZ+.52*Math.sin(pitch);
  draw('torso',0,hipY+.27*Math.cos(pitch),hipZ+.27*Math.sin(pitch),.43,.59,.27,jacket,pitch);
  draw('round',0,hipY-.02,hipZ-.02,.36,.22,.3,pants);
  draw('round',0,neckY+.04,neckZ,.11,.12,.11,skin);
  const hy=neckY+.21,hz=neckZ+.04,cap=helmets[(seed>>>1)%helmets.length];
  draw('helmet',0,hy,hz,.27,.3,.3,cap,-.08);
  draw('visor',0,hy,hz,.265,.12,.36,'#262c33',-.08);
  const grip=scooter?[.33,1.12,.47]:[.33,1.09,.45];
  for(const side of [-1,1]){
    const knee=scooter?[.17*side,.88,.2]:[.16*side,.86,.18];
    const ankle=scooter?[.15*side,.51,.18]:[.17*side,.46,.0];
    segment(draw,'thigh',.12*side,hipY-.04,hipZ+.02,...knee,.17,.19,pants,.1);
    segment(draw,'calf',...knee,...ankle,.13,.145,pants,.08);
    draw('shoe',ankle[0],ankle[1]-.06,ankle[2]+.06,.12,.12,.27,'#2a2522');
    const shoulder=[.2*side,neckY-.06,neckZ-.02];
    const elbow=[.27*side,(shoulder[1]+grip[1])/2-.06,(shoulder[2]+grip[2])/2-.02];
    segment(draw,'arm',...shoulder,...elbow,.13,.14,jacket,.11);
    segment(draw,'arm',...elbow,grip[0]*side-.03*side,grip[1],grip[2]-.03,.11,.11,jacket,.08);
    draw('palm',grip[0]*side,grip[1],grip[2],.07,.14,.09,'#2b2a2a',1.4);
  }
}

// Local Nepali bus: painted livery, fringed windscreen and a loaded roof rack.
const liveries=[
  ['#c22a2a','#f4c430','#1f4e9c'],['#f1ece0','#1d7a46','#c0262d'],['#2861b0','#f3f0e8','#e2b53a'],
  ['#efb732','#c42b2b','#2a6a3f'],['#2f7d53','#f2d04a','#f2efe6'],
];
const tassels=['#e23b2e','#f6c431','#2c9a4b','#2f63c4','#f08a24','#d2337e'];
function coach(draw,{seed},tyre,lamp,night){
  const [base,stripe,band]=liveries[seed%liveries.length],box=(...a)=>draw('box',...a);
  const dark='#1b1c1e',chrome='#c9ced0',glass='#9fc3d0';
  box(0,1,0,2.24,1,7.96,base);
  box(0,.42,0,1.9,.2,7.4,dark);
  box(0,1.93,0,2.12,.86,7.84,'#2c3237');
  box(0,2.5,0,2.24,.3,7.96,band);
  draw('slab',0,2.68,0,2.22,.24,7.94,'#efeee8');
  draw('glass',0,1.95,3.985,2.02,.8,.03,glass);
  draw('glass',0,1.95,-3.985,2.02,.8,.03,glass);
  box(0,1.95,3.99,.07,.84,.05,dark);
  box(0,2.47,4,1.9,.22,.03,'#a81d22');
  box(0,2.48,4.017,1.3,.07,.01,'#f6efe0');
  for(let i=0;i<10;i++) box(-.9+i*.2,2.32,4.01,.17,.07,.02,tassels[(i+seed)%6]);
  box(0,1.42,3.99,2.25,.1,.03,stripe);
  box(0,1.04,4,.95,.36,.03,chrome);
  for(let i=0;i<4;i++) box(0,.92+i*.08,4.02,.86,.025,.01,dark);
  box(0,.56,4.03,2.28,.2,.12,dark);
  for(let i=0;i<5;i++) box(-.8+i*.4,.56,4.095,.16,.16,.01,tassels[(i*2+seed)%6],0,Math.PI/4);
  plate(box,0,.8,4.012,.5,1,'#121314');
  plate(box,0,.75,-4.012,.5,-1,'#121314');
  for(let i=0;i<5;i++) box(0,1.25+i*.3,-4.03,.7,.03,.03,dark);
  for(const s of [-1,1]){
    draw('round',s*.78,.98,3.99,.26,.26,.1,'#e9eef0');
    lamp(s*.78,.98,4.02,.18,'#fff3c4');
    lamp(s*.9,.95,-4,.2,'#d92d22');
    box(s*.35,1.9,-4.03,.04,1.6,.04,dark);
    draw('glass',s*1.115,1.93,-.1,.03,.78,7.3,glass);
    for(let i=0;i<9;i++) box(s*1.112,1.93,-3.75+i*.92,.05,.86,.09,band);
    box(s*1.122,1.52,0,.04,.06,7.96,chrome);
    box(s*1.122,1.2,0,.02,.13,7.9,stripe);
    box(s*1.122,1.02,0,.02,.06,7.9,band);
    for(const z of [-2.56,2.56]) draw('well',s*1.125,.42,z,.02,1.02,1.02,'#141516');
    tyre(s*.99,2.56,.42,.27);
    tyre(s*.95,-2.56,.42,.37);
    segment(draw,'box',s*1.1,2.25,3.8,s*1.42,2.3,4.05,.03,.03,dark,.02);
    box(s*1.42,2.02,4.05,.05,.4,.18,dark);
    box(s*1.02,3.02,0,.05,.05,6.3,'#2a2a2a');
    for(const z of [-3.1,-1,1,3.1]) box(s*1.02,2.9,z,.04,.22,.04,'#2a2a2a');
    for(let i=0;i<6;i++) draw('round',s*.75,1.95,-3.3+i*1.25,.2,.25,.22,(seed+i)%3?'#231d1b':'#3d2b25');
  }
  box(1.125,1.4,3.25,.03,1.75,.78,'#283037');
  for(const z of [-3.1,3.1]) box(0,3.02,z,2.04,.05,.05,'#2a2a2a');
  draw('slab',.3,3.02,1.4,1.3,.42,1.7,'#2f62ad');
  draw('pod',-.42,2.98,-.3,.8,.38,1,'#d6c7a1');
  draw('pod',.42,2.95,-.9,.66,.32,.85,'#c9b98f');
  draw('slab',-.3,2.99,-2.1,.95,.44,.75,'#a6352c');
  draw('pod',.45,2.95,-2.4,.6,.3,.62,'#5d7f3c');
  if(night) draw('lit',0,2.1,0,1.2,.03,6,'#fff1cf');
}

// Tata-style light truck: decorated cab-over and painted wooden deck.
const cabs=[['#e46b1f','#2b7d4f','#f3c623'],['#2a5db0','#e2392c','#f2c84b'],['#d8322b','#f2c94c','#2f8f5a'],['#f2c230','#c22f2f','#3462b8']];
function lorry(draw,{seed},tyre,lamp,night){
  const [cab,art,trim]=cabs[seed%cabs.length],box=(...a)=>draw('box',...a);
  const dark='#1b1c1e',screen='#26343e';
  box(0,.62,-.3,1.3,.2,4.4,dark);
  draw('slab',0,1.58,1.85,2.06,1.56,1.2,cab);
  box(0,1.98,2.45,1.8,.6,.03,screen);
  draw('glass',0,1.98,2.47,1.82,.62,.02,'#9fc3d0');
  box(0,1.98,2.465,.05,.62,.02,dark);
  box(0,2.35,2.44,2.02,.2,.12,art);
  for(let i=0;i<8;i++) box(-.84+i*.24,2.35,2.505,.13,.1,.01,i%2?trim:'#f5efe2',0,Math.PI/4);
  box(0,1.32,2.455,1.7,.38,.03,trim);
  for(let i=0;i<4;i++) box(0,1.2+i*.08,2.475,1.1,.03,.01,dark);
  box(0,.72,2.5,2.12,.22,.14,'#ece6d8');
  for(let i=0;i<6;i++) box(-.85+i*.34,.72,2.575,.14,.14,.01,i%2?art:trim,0,Math.PI/4);
  plate(box,0,.95,2.47,.42,1,'#121314');
  plate(box,0,.9,-2.47,.42,-1,'#121314');
  box(0,1.16,-.95,2.1,.12,2.95,'#5b3b25');
  box(0,1.75,.55,2.1,1.1,.08,cab);
  box(0,1.6,-2.43,2.1,.8,.06,art);
  box(0,1.45,-2.465,2.0,.08,.01,trim);
  box(0,1.75,-2.465,2.0,.08,.01,'#f0e6d0');
  draw('pod',0,2.02,-.95,1.9,.9,2.7,'#2d5fa8');
  for(const z of [-1.9,-.95,0]) box(0,2.46,z,1.2,.03,.04,'#c9b27c');
  for(const s of [-1,1]){
    box(s*1.035,1.98,1.9,.03,.5,.62,screen);
    draw('round',s*.75,1.05,2.45,.24,.24,.1,'#e9eef0');
    lamp(s*.75,1.05,2.48,.16,'#fff3c4');
    lamp(s*.85,.9,-2.47,.2,'#d92d22');
    box(s*1.04,1.6,-.95,.06,.8,2.95,art);
    box(s*1.075,1.4,-.95,.01,.09,2.9,trim);
    box(s*1.075,1.78,-.95,.01,.09,2.9,'#f0e6d0');
    for(const z of [-2.2,-1.45,-.7,.05]) box(s*1.08,1.6,z,.02,.8,.06,cab);
    for(const z of [-1.568,1.568]) box(s*.95,.82,z,.25,.5,1.05,'#141516');
    tyre(s*.95,1.568,.42,.27);
    tyre(s*.9,-1.568,.42,.4);
    box(s*.95,.55,1.0,.25,.45,.02,dark);
    segment(draw,'box',s*1.03,2.1,2.2,s*1.3,2.15,2.35,.03,.03,dark,.02);
    draw('slab',s*1.3,1.95,2.35,.06,.36,.18,dark);
  }
  if(night) draw('lit',0,2.46,2.44,1.2,.04,.04,'#ffd27a');
}
