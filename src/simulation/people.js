import { foot } from './gait.js';
export const outfits=['T-shirt','Shirt & jeans','Kurta suruwal','Daura suruwal','Jacket','Saree','Hoodie','Cholo & skirt','Trekking','Winter coat','College','Travel'];
const skin=['#b9744f','#945535','#dd986a','#f3bf91','#814837'];
const cloth=['#e8a527','#2c737a','#a23646','#527c9c','#806a96','#433838','#ecd9b1','#cb6437'];
const jeans=['#30435a','#55373e','#584837','#354540'];

export function person(draw,seed,phase,stride,role='walker',{profile,run=0,breath=phase,outfit=outfits[(seed>>>4)%outfits.length]}={}) {
  const tone=profile?.skin??skin[seed%skin.length];
  const shirt=role==='player'?(profile?.fabric??'#196a79'):role==='student'?'#b8d9ef':role==='vendor'?'#e9dbb7':cloth[(seed>>>3)%cloth.length];
  const skirt=outfit==='Cholo & skirt',saree=outfit==='Saree' || skirt,kurta=outfit==='Kurta suruwal',daura=outfit==='Daura suruwal';
  const pants=daura?'#e8e0cd':kurta?'#f7ca8c':saree?shirt:outfit==='Shirt & jeans'?'#305180':jeans[(seed>>>6)%4];
  const accent=cloth[(seed+2)%8],gold='#f4bb58';
  const hair=profile?.hair??'#281d1c';
  const shoes=profile?({Sneakers:'#f5ebd4',Boots:'#634533','Casual shoes':'#232429'}[profile.footwear]):daura || kurta || saree ? '#704432' : seed%2?'#252633':'#e7ded1';
  const seated=role==='seated'||role==='tea';
  const gesture=.5+.5*Math.sin(breath*.89+seed%4);
  const swing=Math.cos(phase)*stride, lift=(seated?-.297:0)+Math.sin(phase)**2*(.035+.048*run)*stride+.006*Math.sin(breath)*(1-stride);
  const box=(shape,x,y,z,w,h,d,color,pitch=0,roll=0)=>draw(shape,x,y+lift,z+Math.max(0,y-.9)*run*.19,w,h,d,color,pitch,roll);
  const yaw=Math.sin(breath*.67)*.23*(1-stride);
  const head=(x,y,z,w,h,d,c,roll=0)=>box('round',x*Math.cos(yaw)+z*Math.sin(yaw),y,
    z*Math.cos(yaw)-x*Math.sin(yaw),w,h,d,c,0,roll);
  head(0,1.58,.01,.224,.286,.24,tone);
  head(0,1.665,-.024,.238,.164,.246,hair);
  if(profile){
    head(0,1.559,.126,.029,.051,.033,tone);
    head(0,1.521,.112,.053,.009,.014,'#914d41');
    for(const side of [-1,1]){
      head(.046*side,1.617,.112,.053,.01,.013,hair,side*.1);
      head(.051*side,1.588,.113,.036,.015,.012,'#fff8e9');
      head(.106*side,1.634,-.007,.034,.096,.13,hair);
      if(profile.accessory==='Glasses') head(.046*side,1.59,.133,.078,.045,.017,'#34505b');
    }
    if(profile.hairstyle==='Side part') head(.039,1.664,.084,.183,.076,.097,hair,.21);
    if(profile.hairstyle==='Bob') for(const side of [-1,1]) head(.1*side,1.556,-.039,.075,.262,.17,hair);
    if(profile.hairstyle==='Ponytail'){
      head(0,1.59,-.137,.091,.14,.11,hair);
      head(.032*Math.sin(phase)*stride,1.47,-.185,.089,.23,.086,hair,.19*stride*Math.sin(phase));
    }
  }
  box('round',0,1.45,0,.13,.19,.13,tone);
  box('round',0,1.19,0,.426,.61,.259,shirt);
  box('box',0,1.03,0,.342,.32,.193,shirt);
  box('round',0,.886,0,.356,.25,.236,pants);
  box('round',0,.98,0,.393,.26,.244,shirt);
  for(const side of [-1,1]) {
    head(side*.106,1.575,.009,.043,.066,.042,tone);
    head(side*.044,1.591,.119,.019,.014,.012,'#362826');
  }
  if(profile?profile.hairstyle==='Bun':saree || kurta || seed%4===2) {
    box('round',0,1.53,-.113,.207,.29,.134,hair);
    box('round',0,1.61,-.177,.144,.145,.13,hair);
  } else if(!profile && seed%3===0) box('round',.04,1.703,.016,.21,.108,.214,'#1b1317');
  if(outfit==='Hoodie'){
    box('round',0,1.369,-.127,.36,.24,.2,shirt);
    for(const side of [-1,1]) box('box',side*.056,1.285,.131,.011,.19,.021,'#f0ece2');
  }
  if(outfit==='College') box('box',0,1.212,.141,.055,.35,.025,'#243755');
  if(outfit==='Winter coat') for(let i=0;i<5;i++) box('round',0,.959+i*.098,0,.48,.18,.314,shirt);
  if(outfit==='Travel') box('box',0,1.161,.135,.043,.66,.023,'#553936',0,.61);
  if(outfit==='Trekking') for(const side of [-1,1]) box('box',side*.118,1.17,.117,.135,.14,.055,'#647644');
  if(kurta || saree || daura){
    box('round',0,.845,0,.438,.58,.31,shirt);
    box('box',0,.7,0,.371,.032,.257,gold);
    if(skirt){
      box('box',0,.932,.081,.39,.084,.122,accent);
    }else if(saree || kurta){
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
  if(profile?profile.accessory==='Backpack':!(kurta||daura||saree) && (role==='tourist'||role==='student'||role==='player'||seed%5===0)) {
    box('box',0,1.17,-.154,.322,.43,.155,role==='player'?'#bb642c':cloth[(seed>>>7)%8]);
    box('box',0,1.111,-.24,.252,.155,.075,'#72412e');
    box('box',0,1.199,-.247,.26,.023,.067,'#f0c78c');
    for(const side of [-1,1]) box('box',.126*side,1.27,.078,.038,.34,.084,'#473c31');
  }
  if(profile?profile.accessory==='Cap':!daura && (role==='tourist'||seed%7===0)) box('round',0,1.71,.045,.32,.076,.375,shirt);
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
    if(profile?.footwear==='Boots') draw('round',side*.102,ay+.05,az,.15,.18,.17,shoes);
    if(profile?.footwear==='Sneakers') draw('round',side*.102,ay-.049,az+.05,.15,.058,.26,'#879195');
    draw('round',side*.102,ay-.019,az+.047,.145,.121,.26,shoes);
    if(role==='photo' || (role==='tea' && side===1) || (role==='shopping' && side===-1)){
      const photo=role==='photo',drink=role==='tea';
      const h=photo?1.1+.47*gesture:drink?.91+.56*gesture:1+gesture*.18;
      const reach=photo?.29:drink?.42-.24*gesture:.48;
      const hand=side*(photo?.091:.14);
      const segment=(ax,ay,az,bx,by,bz,color)=>{
        const dy=by-ay,dz=bz-az;
        box('round',(ax+bx)/2,(ay+by)/2,(az+bz)/2,.111,Math.hypot(dy,dz)+.06,.124,color,Math.atan2(dz,dy));
      };
      segment(side*.19,1.34,0,side*.18,1.062,.16,shirt);
      segment(side*.18,1.062,.16,hand,h,reach,tone);
      box('round',hand,h,reach,.104,.11,.102,tone);
      if(drink) box('wheel',hand-.05,h+.04,reach,.09,.11,.09,'#f0e1ba');
      if(photo && side===1){
        box('box',0,h,reach,.194,.107,.086,'#232b32');
        box('round',0,h,reach+.069,.087,.087,.095,'#426073');
      }
      if(role==='shopping') box('box',hand,h-.165,reach,.205,.299,.154,'#bd8d52');
      continue;
    }
    const arm=role==='talking' && side===1?-.56+Math.sin(breath*1.7)*.33:
      role==='vendor' || seated?-.56+Math.sin(breath)*.13:side*swing*(.46+.34*run);
    const ey=1.343-.29*Math.cos(arm),ez=-.29*Math.sin(arm);
    const fore=arm-.22-stride*.22-run*.69;
    box('round',side*.187,1.328,0,.119,.17,.128,shirt);
    box('round',side*.222,(ey+1.343)/2,ez/2,.138,.367,.142,shirt,arm,side*.11);
    box('round',side*.246,ey-.136*Math.cos(fore),ez-.136*Math.sin(fore),.098,.34,.102,['Hoodie','Winter coat','Trekking'].includes(outfit)?shirt:outfit==='Jacket'?accent:tone,fore);
    box('round',side*.246,ey-.295*Math.cos(fore),ez-.295*Math.sin(fore),.095,.14,.112,tone);
  }
}

// Keep a moving silhouette when the full rig is only a few pixels wide.
export function distantPerson(draw,{seed,phase,stride,role}){
  const seated=role==='seated'||role==='tea',drop=seated?.29:0;
  draw('round',0,1.59-drop,0,.26,.32,.26,skin[seed%skin.length]);
  draw('box',0,1.15-drop,0,.43,.66,.25,cloth[(seed>>>3)%cloth.length]);
  for(const side of [-1,1]){
    const angle=side*Math.cos(phase)*stride*.43;
    draw('box',side*.1,seated?.28:.44,seated?.41:-.42*Math.sin(angle),
      .16,seated?.54:.87,.17,jeans[(seed>>>6)%4],angle);
  }
}
