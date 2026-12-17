import { foot } from './gait.js';
export const outfits=['T-shirt','Shirt & jeans','Kurta suruwal','Daura suruwal','Jacket','Saree'];
const skin=['#b9744f','#945535','#dd986a','#f3bf91','#814837'];
const cloth=['#e8a527','#2c737a','#a23646','#527c9c','#806a96','#433838','#ecd9b1','#cb6437'];
const jeans=['#30435a','#55373e','#584837','#354540'];

export function person(draw,seed,phase,stride,role='walker',{run=0,breath=phase,outfit=outfits[(seed>>>4)%outfits.length]}={}) {
  const tone=skin[seed%skin.length];
  const shirt=role==='player'?'#196a79':role==='student'?'#b8d9ef':role==='vendor'?'#e9dbb7':cloth[(seed>>>3)%cloth.length];
  const saree=outfit==='Saree',kurta=outfit==='Kurta suruwal',daura=outfit==='Daura suruwal';
  const pants=daura?'#e8e0cd':kurta?'#f7ca8c':saree?shirt:outfit==='Shirt & jeans'?'#305180':jeans[(seed>>>6)%4];
  const accent=cloth[(seed+2)%8],gold='#f4bb58';
  const shoes=daura || kurta || saree ? '#704432' : seed%2?'#252633':'#e7ded1';
  const seated=role==='seated';
  const swing=Math.cos(phase)*stride, lift=(seated?-.297:0)+Math.sin(phase)**2*(.035+.048*run)*stride+.006*Math.sin(breath)*(1-stride);
  const box=(shape,x,y,z,w,h,d,color,pitch=0,roll=0)=>draw(shape,x,y+lift,z+Math.max(0,y-.9)*run*.19,w,h,d,color,pitch,roll);
  box('round',0,1.58,.01,.224,.286,.24,tone);
  box('round',0,1.665,-.024,.238,.164,.246,'#281d1c');
  box('round',0,1.45,0,.13,.19,.13,tone);
  box('round',0,1.19,0,.426,.61,.259,shirt);
  box('box',0,1.03,0,.342,.32,.193,shirt);
  box('round',0,.886,0,.356,.25,.236,pants);
  box('round',0,.98,0,.393,.26,.244,shirt);
  for(const side of [-1,1]) {
    box('round',side*.106,1.575,.009,.043,.066,.042,tone);
    box('round',side*.044,1.591,.119,.019,.014,.012,'#362826');
  }
  if(saree || kurta || seed%4===2) {
    box('round',0,1.53,-.113,.207,.29,.134,'#24191c');
    box('round',0,1.61,-.177,.144,.145,.13,'#291b1c');
  } else if(seed%3===0) box('round',.04,1.703,.016,.21,.108,.214,'#1b1317');
  if(kurta || saree || daura){
    box('round',0,.845,0,.438,.58,.31,shirt);
    box('box',0,.7,0,.371,.032,.257,gold);
    if(saree || kurta){
      box('box',0,1.16,.145,.15,.65,.03,accent,0,-.52);
      box('box',-.144,1.06,-.134,.16,.8,.043,accent);
      box('box',.043,1.139,.164,.022,.64,.02,gold,0,-.52);
    }else{
      box('box',0,1.264,.132,.025,.435,.02,'#ece0c9',0,.72);
      box('box',0,1.733,0,.223,.123,.218,'#833e37');
      box('box',0,1.72,0,.23,.028,.225,'#e3b175');
    }
  }else if(outfit==='Jacket' || outfit==='Shirt & jeans'){
    const coat=outfit==='Jacket';
    if(coat) for(const side of [-1,1]) box('round',side*.117,1.175,.032,.211,.579,.274,accent);
    for(let i=0;i<5;i++) box('box',0,1+i*.08,.136,.022,coat?.084:.02,.022,'#f3eee1');
    for(const side of [-1,1]) box('box',.066*side,1.371,.104,.093,.082,.04,accent,0,side*.57);
  }else if(seed%2) for(let i=0;i<3;i++) box('box',0,1.15+i*.05,.126,.3,.015,.016,accent);
  if(!(kurta||daura||saree) && (role==='tourist'||role==='student'||role==='player'||seed%5===0)) {
    box('box',0,1.17,-.154,.322,.43,.155,role==='player'?'#bb642c':cloth[(seed>>>7)%8]);
    box('box',0,1.111,-.24,.252,.155,.075,'#72412e');
    box('box',0,1.199,-.247,.26,.023,.067,'#f0c78c');
    for(const side of [-1,1]) box('box',.126*side,1.27,.078,.038,.34,.084,'#473c31');
  }
  if(!daura && (role==='tourist'||seed%7===0)) box('round',0,1.71,.045,.32,.076,.375,shirt);
  if(role==='vendor') box('box',0,1.03,.124,.28,.55,.035,'#3c624e');
  for(const side of [-1,1]) {
    const {z:az,y:ay}=seated?{z:.49,y:.08}:foot(phase,side,stride,run);
    const hip=.886+lift;
    const ky=seated?.53:(hip+ay)/2 + az*.12*stride;
    const kz=seated?.41:az/2+.052+(.12+.12*run)*stride*Math.max(0,(ay-.08)/.35);
    const leg=(y,z,endY,endZ,width,depth)=>{
      draw('round',side*.102,(y+endY)/2,(z+endZ)/2,width,
        Math.hypot(endY-y,endZ-z)+.08,depth,pants,Math.atan2(z-endZ,y-endY));
    };
    leg(hip,0,ky,kz,.162,.185);
    leg(ky,kz,ay,az,.128,.144);
    if(saree){
      draw('round',side*.09,(hip+ay)/2,az/2,.267,.812,.29,shirt,Math.atan2(-az,hip-ay));
      draw('round',side*.09,ay+.109,az,.242,.052,.253,gold);
    }
    draw('round',side*.102,ay-.019,az+.047,.145,.121,.26,shoes);
    const arm=role==='talking' && side===1?-.56+Math.sin(breath*1.7)*.33:
      role==='vendor' || seated?-.56+Math.sin(breath)*.13:side*swing*(.46+.34*run);
    const ey=1.343-.29*Math.cos(arm),ez=-.29*Math.sin(arm);
    const fore=arm-.22-stride*.22-run*.69;
    box('round',side*.187,1.328,0,.119,.17,.128,shirt);
    box('round',side*.222,(ey+1.343)/2,ez/2,.138,.367,.142,shirt,arm,side*.11);
    box('round',side*.246,ey-.136*Math.cos(fore),ez-.136*Math.sin(fore),.098,.34,.102,outfit==='Jacket'?accent:tone,fore);
    box('round',side*.246,ey-.295*Math.cos(fore),ez-.295*Math.sin(fore),.095,.14,.112,tone);
  }
}

// Keep a moving silhouette when the full rig is only a few pixels wide.
export function distantPerson(draw,{seed,phase,stride,role}){
  const seated=role==='seated',drop=seated?.29:0;
  draw('round',0,1.59-drop,0,.26,.32,.26,skin[seed%skin.length]);
  draw('box',0,1.15-drop,0,.43,.66,.25,cloth[(seed>>>3)%cloth.length]);
  for(const side of [-1,1]){
    const angle=side*Math.cos(phase)*stride*.43;
    draw('box',side*.1,seated?.28:.44,seated?.41:-.42*Math.sin(angle),
      .16,seated?.54:.87,.17,jeans[(seed>>>6)%4],angle);
  }
}
