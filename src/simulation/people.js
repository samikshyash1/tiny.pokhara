import { foot,knee } from './gait.js';
export const outfits=['T-shirt','Shirt & jeans','Kurta suruwal','Daura suruwal','Jacket','Saree','Hoodie','Cholo & skirt','Trekking','Winter coat','College','Travel'];
const skin=['#b9744f','#945535','#dd986a','#f3bf91','#814837'];
const cloth=['#e8a527','#2c737a','#a23646','#527c9c','#806a96','#433838','#ecd9b1','#cb6437'];
const jeans=['#30435a','#55373e','#584837','#354540'];

export const segment=(emit,shape,x,y,z,bx,by,bz,w,d,color,overlap)=>{
  const len=Math.hypot(x-bx,y-by,z-bz);
  emit(shape,(x+bx)/2,(y+by)/2,(z+bz)/2,w,len+overlap,d,color,
    Math.atan2(z-bz,y-by),Math.asin((bx-x)/len));
};

export function person(draw,seed,phase,stride,role='walker',{profile,run=0,breath=phase,outfit=profile?.outfit??outfits[(seed>>>4)%outfits.length]}={},close=Boolean(profile)) {
  const tone=profile?.skin??skin[seed%skin.length];
  const shirt=role==='player'?(profile?.fabric??'#196a79'):role==='student'?'#b8d9ef':role==='vendor'?'#e9dbb7':cloth[(seed>>>3)%cloth.length];
  const skirt=outfit==='Cholo & skirt',saree=outfit==='Saree' || skirt,kurta=outfit==='Kurta suruwal',daura=outfit==='Daura suruwal';
  const pants=daura?'#e8e0cd':kurta?'#f7ca8c':saree?shirt:outfit==='Shirt & jeans'?'#305180':jeans[(seed>>>6)%4];
  const accent=cloth[(seed+2)%8],gold='#f4bb58';
  const hair=profile?.hair??['#211c1a','#302120','#1c1819','#453431','#251d1b'][seed%5];
  const shoes=profile?({Sneakers:'#f5ebd4',Boots:'#634533','Casual shoes':'#232429'}[profile.footwear]):daura || kurta || saree ? '#704432' : seed%2?'#252633':'#e7ded1';
  const seated=role==='seated'||role==='tea';
  const gesture=.5+.5*Math.sin(breath*.89+seed%4);
  const swing=Math.cos(phase)*stride,rest=seated?0:1-stride;
  const breathIn=Math.sin(breath);
  const lift=(seated?-.297:0)+Math.sin(phase)**2*(.028+.044*run)*stride+(.012+.002*breathIn)*rest;
  const lean=seated?.095:.025+run*.18+.022*stride;
  const sway=seated?0:.026*Math.sin(phase)*stride+rest*(.021*(seed%2?1:-1)+.008*Math.sin(breath*.44));
  const twist=swing*(.107+.062*run)+(.065+.041*Math.sin(breath*.58))*rest;
  const tilt=-sway*.64+.012*Math.sin(breath*.9);
  const c=Math.cos(twist),s=Math.sin(twist);
  // The spine pivots above the pelvis. Shoulder rotation opposes the advancing leg.
  const box=(shape,x,y,z,w,h,d,color,pitch=0,roll=0,yaw=0)=>{
    const spine=y-.9;
    draw(shape,sway+c*x+s*z-spine*tilt,y+lift+x*tilt+.008*spine*breathIn,
      c*z-s*x+spine*lean,w,h,d,color,pitch+lean,roll+tilt,yaw+twist);
  };
  const yaw=.215*Math.sin(breath*.67)*(1-.75*stride)-twist*.75;
  const style=profile?.hairstyle??(saree || kurta?'Bun':['Short','Side part','Bun','Short','Ponytail','Bob'][seed%6]);
  const head=(x,y,z,w,h,d,color,roll=0,shape='round',pitch=0)=>{
    const dx=x*Math.cos(yaw)+z*Math.sin(yaw),dz=z*Math.cos(yaw)-x*Math.sin(yaw);
    box(shape,dx,1.602+y,.026+dz-y*lean,w,h,d,color,pitch-lean+.022*breathIn,roll,yaw);
  };
  const width=.174+(seed%5)*.003;
  head(0,0,0,width,.229,.204,tone,0,'face');
  head(0,.062,-.01,width+.019,.146,.22,hair,-.045,'hair');
  if(close){
    head(0,-.013,.102,.019,.046,.022,tone,0,'round',-.3);
    head(0,-.031,.106,.028,.013,.019,tone);
    head(0,-.057,.096,.046,.006,.009,'#89483e');
    head(0,-.062,.095,.037,.007,.009,'#b46959');
  }
  const blink=Math.min(1,Math.abs(Math.sin(breath*.39+seed))*22);
  for(const side of [-1,1]){
    head(side*width*.497,-.015,-.006,.027,.059,.033,tone,side*.11);
    head(side*width*.452,.032,-.015,.029,.086,.113,hair);
    if(close) head(.036*side,.021,.094,.047,.006,.009,hair,side*.041);
    if(close) head(.033*side,.003,.091,.03,.011*blink+.001,.009,'#f2e3cd');
    head(.032*side,.003,.095,.011,.011*blink+.001,.006,'#2e2020');
    if(close) head(.033*side,.008*blink,.095,.031,.0026,.005,hair,-side*.05);
    if(profile?.accessory==='Glasses') head(.036*side,.003,.108,.063,.038,.012,'#344552');
    if(style==='Bob') head(.083*side,-.032,-.042,.062,.225,.156,hair);
  }
  if(profile?.accessory==='Glasses') head(0,.009,.112,.018,.005,.005,hair);
  if(close && (style==='Side part'||style==='Short')){
    for(let i=0;i<5;i++){
      const x=(i-2)*.03;
      head(x,.096-.015*Math.abs(i-2)+.007*Math.sin(i+seed),.064-.014*Math.abs(i-2),
        .082,style==='Short'?.063:.09,.085,hair,style==='Short'?-.36:.72);
    }
  }
  if(style==='Ponytail'||style==='Bun'||style==='Bob'){
    head(0,-.008,-.075,.178,.18,.104,hair);
    if(style==='Bun') head(0,.027,-.139,.113,.113,.108,hair);
    if(style==='Ponytail'){
      head(0,.037,-.132,.076,.104,.085,hair);
      head(.032*Math.sin(phase)*stride,-.074,-.152,.078,.224,.078,hair,.24*stride*Math.sin(phase));
    }
  }
  box('round',0,1.456,.007,.111,.189,.119,tone);
  const jacket=outfit==='Jacket';
  box('torso',0,1.158,0,.419,.57,.246+.004*breathIn,shirt);
  box('round',0,.886,-.014,.344,.208,.222,pants);
  box('round',0,1.425,.004,.173,.047,.158,shirt);
  if(outfit==='Hoodie'){
    box('round',0,1.369,-.127,.36,.24,.2,shirt);
    for(const side of [-1,1]) box('box',side*.056,1.285,.131,.011,.19,.021,'#f0ece2');
  }
  if(outfit==='College') box('box',0,1.212,.141,.055,.35,.025,'#243755');
  if(outfit==='Winter coat') for(let i=0;i<5;i++) box('round',0,.959+i*.098,0,.48,.18,.314,shirt);
  if(outfit==='Travel') box('box',0,1.161,.135,.043,.66,.023,'#553936',0,.61);
  if(outfit==='Trekking') for(const side of [-1,1]) box('box',side*.118,1.17,.117,.135,.14,.055,'#647644');
  if(kurta || saree || daura){
    if(!seated){
      const hem=saree?.173:.657;
      const depth=.51+(saree?.57:.2)*stride*Math.abs(Math.cos(phase));
      draw('drape',sway*.64,(hem+1.01+lift)/2,stride*.044,.496,1.01+lift-hem,depth,shirt);
      draw('drape',sway*.64,hem+.038,stride*.044,.51,.022,depth*1.03,gold);
    }else{
      box('pack',0,.857,.188,.409,.231,.64,shirt);
    }
    if(skirt){
      box('box',0,.932,.081,.39,.084,.122,accent);
    }else if(saree || kurta){
      box('box',0,1.16,.145,.15,.65,.03,accent,0,-.52);
      box('box',-.144,1.06,-.134,.16,.8,.043,accent);
      box('box',.043,1.139,.164,.022,.64,.02,gold,0,-.52);
    }else{
      box('box',0,1.264,.132,.025,.435,.02,'#ece0c9',0,.72);
      head(0,.128,0,.207,.117,.216,'#833e37',0,'box');
      head(0,.118,0,.212,.025,.222,'#e3b175',0,'box');
    }
  }else if(outfit==='Jacket' || outfit==='Shirt & jeans'){
    if(jacket) for(const side of [-1,1]) box('pack',side*.094,1.171,.065,.17,.513,.15,accent);
    for(let i=0;i<5;i++) box('box',0,1+i*.08,.136,.022,jacket?.084:.02,.022,'#f3eee1');
    for(const side of [-1,1]) box('box',.056*side,1.368,.104,.062,.077,.029,accent,0,side*.57);
  }
  if(profile?profile.accessory==='Backpack':!(kurta||daura||saree) && (role==='tourist'||role==='student'||role==='player'||seed%5===0)) {
    box('pack',0,1.17,-.154,.322,.43,.155,role==='player'?'#bb642c':cloth[(seed>>>7)%8]);
    box('pack',0,1.111,-.24,.252,.155,.075,'#72412e');
    box('round',0,1.158,-.268,.222,.012,.019,'#f0c78c');
    for(const side of [-1,1]){
      box('round',.132*side,1.238,.082,.048,.383,.059,'#473c31',-.053,side*.078);
      box('round',.126*side,1.384,-.015,.048,.064,.218,'#473c31',-.103);
    }
  }
  if(profile?profile.accessory==='Cap':!daura && (role==='tourist'||seed%7===0)) head(0,.106,.045,.237,.072,.304,shirt);
  if(role==='vendor') box('box',0,1.03,.124,.28,.55,.035,'#3c624e');
  for(const side of [-1,1]) {
    const ankle=seated?{z:.49,y:.08}:foot(phase,side,stride,run);
    const az=ankle.z+side*.078*rest,ay=ankle.y;
    const hip=.886+lift+side*(.009*stride*Math.sin(phase)+sway*.22);
    const hx=sway+side*.089,hz=side*swing*.036-.009;
    const ax=side*(seated?.107:.074+.041*rest);
    const {ky,kz}=seated?{ky:.53,kz:.41}:knee(hip,hz,ay,az);
    const kx=(ax+hx)/2+side*.009;
    segment(draw,'thigh',hx,hip,hz,kx,ky,kz,.164,.192,pants,.108);
    if(!(saree && seated)) segment(draw,'calf',kx,ky,kz,ax,ay+.019,az,.124,.139,pants,.052);
    if(saree && seated){
      segment(draw,'calf',kx,ky,kz,ax,ay+.085,az,.25,.267,shirt,.093);
      draw('round',ax,ay+.109,az,.242,.052,.253,gold);
    }
    const toe=side*(.09+.089*rest);
    if(profile?.footwear==='Boots') draw('round',ax,ay+.05,az,.125,.18,.147,shoes);
    const flex=Math.min(1,(ay-.08)/.12);
    const pitch=Math.min((ay-.08)/.171,flex*(.22+run*.42-az*.94));
    draw('shoe',ax+.048*Math.sin(toe),ay-.02-.034*Math.sin(pitch),az+.048,.116,.12,.261,shoes,pitch,0,toe);
    if(role==='photo' || (role==='tea' && side===1) || (role==='shopping' && side===-1)){
      const photo=role==='photo',drink=role==='tea';
      const h=photo?1.1+.47*gesture:drink?.91+.56*gesture:1+gesture*.18;
      const reach=photo?.29:drink?.42-.24*gesture:.48;
      const hand=side*(photo?.091:.14);
      const elbow=1.055+Math.max(0,h-1.18)*.59;
      segment(box,'arm',side*.19,1.346,0,side*.212,elbow,.18,.124,.126,shirt,.091);
      segment(box,'arm',side*.212,elbow,.18,hand,h,reach,.088,.095,tone,.046);
      box('round',hand,h,reach,.104,.11,.102,tone);
      if(drink) box('wheel',hand-.05,h+.04,reach,.09,.11,.09,'#f0e1ba');
      if(photo && side===1){
        box('box',0,h,reach,.194,.107,.086,'#232b32');
        box('round',0,h,reach+.069,.087,.087,.095,'#426073');
      }
      if(role==='shopping') box('box',hand,h-.165,reach,.205,.299,.154,'#bd8d52');
      continue;
    }
    const arm=role==='talking' && side===1?-.49+Math.sin(breath*1.7)*.28:
      role==='vendor' || seated?-.37+Math.sin(breath)*.08:
      side*swing*(.41+.32*run)+.112+side*.082*rest+.025*breathIn;
    const ey=1.348-.302*Math.cos(arm),ez=-.302*Math.sin(arm);
    const fore=arm-.296-stride*.17-run*.92+(seated?-.62:0);
    const wx=side*(.244-.041*run),wy=ey-.25*Math.cos(fore),wz=ez-.25*Math.sin(fore);
    const long=['Hoodie','Winter coat','Trekking','Jacket','Shirt & jeans','Daura suruwal','Kurta suruwal'].includes(outfit);
    const sleeve=outfit==='Jacket'?accent:shirt;
    if(long){
      segment(box,'arm',side*.185,1.359,0,side*.234,ey,ez,.126,.139,sleeve,.105);
    }else{
      const midY=(ey+1.359)/2,midZ=ez/2;
      segment(box,'arm',side*.212,midY,midZ,side*.234,ey,ez,.098,.108,tone,.082);
      segment(box,'sleeve',side*.185,1.359,0,side*.212,midY,midZ,.135,.149,sleeve,.098);
    }
    segment(box,'arm',side*.234,ey,ez,wx,wy,wz,long?.107:.086,long?.111:.09,long?sleeve:tone,.066);
    const py=wy-.059*Math.cos(fore),pz=wz-.059*Math.sin(fore);
    box('palm',wx,py,pz,.059,.155,.085,tone,fore-.08,side*.04);
    box('round',wx-side*.022,py+.026,pz+.024,.032,.069,.032,tone,fore-.41);
  }
}

// Keep a moving silhouette when the full rig is only a few pixels wide.
export function distantPerson(draw,{seed,phase,stride,role}){
  const seated=role==='seated'||role==='tea',drop=seated?.29:0;
  draw('round',0,1.58-drop,.03,.195,.255,.21,skin[seed%skin.length]);
  draw('round',0,1.663-drop,0,.206,.155,.23,'#2e2120');
  const fabric=cloth[(seed>>>3)%cloth.length];
  draw('torso',0,1.15-drop,0,.43,.61,.25,fabric);
  for(const side of [-1,1]){
    const angle=side*Math.cos(phase)*stride*.43;
    draw('round',side*.206,1.084-drop,-.25*Math.sin(angle),.12,.65,.13,fabric,angle);
    if(seated) draw('round',side*.1,.54,.2,.17,.17,.55,jeans[(seed>>>6)%4]);
    draw('round',side*.1,seated?.28:.44,seated?.41:.42*Math.sin(angle),
      .16,seated?.54:.87,.17,jeans[(seed>>>6)%4],-angle);
  }
}
