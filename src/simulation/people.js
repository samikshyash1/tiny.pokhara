import { foot,knee } from './gait.js';
import { surface } from '../world/anatomy.js';
import { sky } from './sky.js';
export const outfits=['T-shirt','Shirt & jeans','Kurta suruwal','Daura suruwal','Jacket','Saree','Hoodie','Gunyu cholo','Gurung dress','Cultural dress','Trekking','Winter coat','College','Travel'];
// Street wear by gender. Traditional dress is common on older residents and at festivals.
const menWear=['T-shirt','Shirt & jeans','Jacket','Hoodie','Daura suruwal','Trekking','College','Shirt & jeans','Gurung dress','Winter coat','T-shirt','Daura suruwal'];
const womenWear=['Kurta suruwal','Saree','Gunyu cholo','T-shirt','Kurta suruwal','Jacket','Gurung dress','College','Saree','Shirt & jeans','Kurta suruwal','Hoodie'];
const traditional=new Set(['Kurta suruwal','Daura suruwal','Saree','Gunyu cholo','Gurung dress','Cultural dress']);
const skin=['#b9744f','#945535','#dd986a','#c98a5e','#814837','#a8693f'];
const cloth=['#e8a527','#2c737a','#a23646','#527c9c','#806a96','#433838','#ecd9b1','#cb6437'];
const jeans=['#30435a','#55373e','#584837','#354540'];
const sarees=['#b3123a','#d8581c','#7a1f5c','#1d6b5a','#c99a12','#27458a','#c2185b','#8c1c24'];
const kurtas=['#d94f70','#e8b33c','#3f8f8b','#8e5ea2','#e07a5f','#f0e3c4','#4e7ac7','#b5344f'];
const dauras=['#efe9da','#dde0d3','#cfd8dc','#e9dcc2','#f4efe4'];
const velvet=['#6b1230','#1f4f3a','#3a1f5c','#7b1e3a','#202a4a'];
// Chaubandi cholo is mostly red or maroon cotton; the gunyu (fariya) is a darker print.
const cholos=['#a3162f','#7b1e3a','#b3123a','#6b1230','#8c1c24','#1f5a3a'];
const gunyus=['#1f2742','#2a2226','#25432c','#4a241c'];
const prints=['#e9c46a','#f2e6c8','#d8573c','#e9c46a'];
const gold='#e6b54a',coat='#2b2b30',ties='#e2c06a';
// Cultural dress: black cholo, crimson ghanghar and cream pachheura with red borders.
const cholo='#1b1618',crimson='#b0142c',bead='#c8102e';
// The player's plain fabric; with traditional dress it becomes the customary colour.
const standard='#196a79';

export const isGirl=(seed,profile)=>profile?profile.type==='Girl':(seed>>>2)%2===1;

// Colours and garment pieces shared by the full rig and the distant silhouette.
function attire(seed,role,profile,outfit){
  const girl=isGirl(seed,profile);
  const pool=girl?womenWear:menWear;
  outfit??=profile?.outfit??pool[(seed>>>4)%pool.length];
  const pick=(list,shift)=>list[(seed>>>shift)%list.length];
  const fabric=profile?.fabric;
  const plain=!fabric || fabric===standard;
  const main=outfit==='Cultural dress'?crimson:role==='player'?(!plain?fabric:outfit==='Daura suruwal'?'#eee5d2':outfit==='Gunyu cholo'?cholos[0]:standard):
    role==='student'?'#b8d9ef':role==='vendor'?'#e9dbb7':
    outfit==='Saree'?pick(sarees,3):outfit==='Kurta suruwal'?pick(kurtas,3):outfit==='Daura suruwal'?pick(dauras,3):
    outfit==='Gunyu cholo'?pick(cholos,3):outfit==='Gurung dress'?pick(velvet,3):pick(cloth,3);
  const accent=role==='player'?(['#f0ba49','#eee5d2'].includes(main)?'#a23646':'#e8a527'):pick(cloth,9);
  return {girl,outfit,main,accent,tone:profile?.skin??skin[seed%skin.length],
    hair:profile?.hair??['#211c1a','#302120','#1c1819','#453431','#251d1b'][seed%5]};
}

export const segment=(emit,shape,x,y,z,bx,by,bz,w,d,color,overlap)=>{
  const len=Math.hypot(x-bx,y-by,z-bz);
  emit(shape,(x+bx)/2,(y+by)/2,(z+bz)/2,w,len+overlap,d,color,
    Math.atan2(z-bz,y-by),Math.asin((bx-x)/len));
};

export function person(draw,seed,phase,stride,role='walker',options={},close=Boolean(options.profile)) {
  const {profile,run=0,breath=phase}=options;
  const {girl,outfit,main,accent,tone,hair}=attire(seed,role,profile,options.outfit??profile?.outfit);
  const saree=outfit==='Saree',gunyu=outfit==='Gunyu cholo',kurta=outfit==='Kurta suruwal',daura=outfit==='Daura suruwal';
  const gurung=outfit==='Gurung dress',ghalek=gurung && girl,bhangra=gurung && !girl;
  const cultural=outfit==='Cultural dress';
  const skirt=saree||gunyu||ghalek||cultural;
  // Blouses under a saree contrast with the drape; cholo and ghalek blouses are velvet.
  // The cultural cholo is black unless the player picks another fabric for it.
  const shirt=saree?(role==='player'?accent:cloth[(seed>>>5)%8]):
    cultural?(role==='player' && profile?.fabric && profile.fabric!==standard?profile.fabric:cholo):main;
  const wrap=saree?main:gunyu?gunyus[(seed>>>6)%4]:ghalek?'#2c3b32':main;
  const pants=daura?main:kurta?['#f2e6c8','#efe0d0','#d9d2c3'][(seed>>>6)%3]:skirt?wrap:bhangra?'#efe9da':
    outfit==='Shirt & jeans'?'#305180':jeans[(seed>>>6)%4];
  const shoes=profile?({Sneakers:'#f5ebd4',Boots:'#634533','Casual shoes':'#232429'}[profile.footwear]):
    traditional.has(outfit)?(girl?'#8a3b2a':'#1d1b1c'):seed%2?'#252633':'#e7ded1';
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
  const styles=girl?['Ponytail','Braid','Long','Bun','Bob','Braid']:['Short','Side part','Short','Side part'];
  const style=profile?.hairstyle??(cultural?'Bun':saree||gunyu?['Bun','Braid'][seed%2]:styles[(seed>>>1)%styles.length]);
  const head=(x,y,z,w,h,d,color,roll=0,shape='round',pitch=0)=>{
    const dx=x*Math.cos(yaw)+z*Math.sin(yaw),dz=z*Math.cos(yaw)-x*Math.sin(yaw);
    box(shape,dx,1.602+y,.026+dz-y*lean,w,h,d,color,pitch-lean+.022*breathIn,roll,yaw);
  };
  const headwear=profile?profile.headwear:daura||bhangra?'Dhaka topi':!girl && role!=='tourist' && seed%9===0?
    (seed%2?'Dhaka topi':'Bhadgaule topi'):role==='tourist'||seed%7===0?'Cap':'None';
  const width=.174+(seed%5)*.003-(girl?.006:0);
  head(0,0,0,width,.229,.204,tone,0,'face');
  head(0,.062,-.01,width+.019,.146,.22,hair,-.045,'hair');
  if(close){
    head(0,-.013,.102,.019,.046,.022,tone,0,'round',-.3);
    head(0,-.031,.106,.028,.013,.019,tone);
    head(0,-.057,.096,.046,.006,.009,girl?'#9c4a48':'#89483e');
    head(0,-.062,.095,.037,.007,.009,girl?'#b85a5e':'#b46959');
  }
  const blink=Math.min(1,Math.abs(Math.sin(breath*.39+seed))*22);
  const married=girl && (traditional.has(outfit) && (profile?true:seed%3!==0));
  for(const side of [-1,1]){
    head(side*width*.497,-.015,-.006,.027,.059,.033,tone,side*.11);
    if(girl && close) head(side*width*.51,-.05,.004,.014,.014,.014,gold);
    head(side*width*.452,.032,-.015,.029,.086,.113,hair);
    if(close) head(.036*side,.024,.094,.05,.009,.011,shade(hair,.8),side*.06);
    // Almond eyes: white, dark brown iris with a catchlight, and a lid line.
    if(close) head(.033*side,.003,.09,.034,.016*blink+.001,.012,'#efe6da');
    head(.032*side,.003,.095,.0155,.0155*blink+.001,.007,close?'#3a2216':'#2e2020');
    if(close) head(.03*side,.006,.0985,.004,.004*blink,.002,'#ffffff');
    if(close) head(.033*side,.011*blink+.001,.094,.036,.0032,.007,'#2a1d1a',-side*.05);
    if(profile?.accessory==='Glasses') head(.036*side,.003,.108,.063,.038,.012,'#344552');
    if(style==='Bob') head(.083*side,-.032,-.042,.062,.225,.156,hair);
  }
  if(profile?.accessory==='Glasses') head(0,.009,.112,.018,.005,.005,hair);
  // Tika on the forehead for married women in traditional dress.
  if((married||outfit==='Gunyu cholo') && close) head(0,cultural?.03:.048,.1,cultural?.012:.016,cultural?.016:.022,.006,'#c4122f');
  const capped=Boolean(headwear) && headwear!=='None';
  if(close && !capped && (style==='Side part'||style==='Short')){
    for(let i=0;i<5;i++){
      const x=(i-2)*.03;
      head(x,.096-.015*Math.abs(i-2)+.007*Math.sin(i+seed),.064-.014*Math.abs(i-2),
        .082,style==='Short'?.063:.09,.085,hair,style==='Short'?-.36:.72);
    }
  }
  if(['Ponytail','Bun','Bob','Long','Braid'].includes(style)){
    head(0,-.008,-.075,.178,.18,.104,hair);
    if(style==='Bun') head(0,cultural?-.012:.027,-.139,.113,.113,.108,hair);
    if(style==='Ponytail'){
      head(0,.037,-.132,.076,.104,.085,hair);
      head(.032*Math.sin(phase)*stride,-.074,-.152,.078,.224,.078,hair,.24*stride*Math.sin(phase));
    }
    if(style==='Long') head(0,-.19,-.088,.19,.36,.07,hair,0,'pack',.05);
  }
  if(cultural){
    // A big red flower tucked above the right ear, beside the low bun.
    for(let i=0;i<5;i++){
      const a=i*Math.PI*.4;
      head(-.104,.048+.027*Math.cos(a),-.036+.027*Math.sin(a),.03,.046,.046,i%2?'#d1132f':'#e01b3c');
    }
    head(-.12,.048,-.036,.016,.022,.022,'#f2c14e');
    if(close){
      // Gold sirbandi down the parting and along the hairline, with a pendant at the centre.
      head(0,.114,.083,.009,.05,.006,gold,0,'box',-.84);
      head(0,.082,.104,.009,.034,.006,gold,0,'box',-.15);
      head(0,.06,.106,.02,.02,.008,gold,Math.PI/4,'box');
      for(const side of [-1,1]){
        head(side*.027,.065,.104,.046,.006,.006,gold,-side*.16,'box');
        head(side*.064,.054,.088,.042,.006,.006,gold,-side*.55,'box');
      }
      // A warm smile lifts the corners of the mouth.
      for(const side of [-1,1]) head(side*.024,-.055,.092,.013,.005,.008,'#9c4a48',side*.55);
    }
  }
  // A single chulthi braid down the back, finished with a red tasselled dhago.
  if(style==='Braid'){
    const swingX=.02*Math.sin(phase)*stride;
    for(let i=0;i<5;i++) box('round',swingX*i/4,1.46-i*.085,-.155-.006*i,.052,.105,.05,hair);
    box('round',swingX,1.03,-.18,.034,.075,.034,'#c4122f');
  }
  if(headwear==='Dhaka topi'||headwear==='Bhadgaule topi'){
    head(0,.118,-.012,width+.024,.092,.222,headwear==='Dhaka topi'?'#ffffff':'#1d1c1f',0,'topi',-.06);
  }else if(headwear==='Cap') head(0,.106,.045,.237,.072,.304,shirt);
  box('round',0,1.456,.007,.111,.189,.119,tone);
  const jacket=outfit==='Jacket';
  box(girl?'figure':'torso',0,1.158,0,.419,.57,.246+.004*breathIn,shirt);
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
  // Lay a strip of trim or cord through [x,y] points on a surface that gives [x,z].
  // With follow, a wide strip also turns to match the curve of the body beneath it.
  const lay=(emit,at,points,w,color,raise=0,d=.01,shape='box',follow=false)=>{
    for(let i=1;i<points.length;i++){
      const [ax,ay]=points[i-1],[bx,by]=points[i],[px,pz]=at(ax,ay),[qx,qz]=at(bx,by);
      if(!follow){
        segment(emit,shape,px,ay,pz+raise,qx,by,qz+raise,w,d,color,.006);
        continue;
      }
      const mx=(ax+bx)/2,my=(ay+by)/2,slope=(at(mx+.01,my)[1]-at(mx-.01,my)[1])/.02;
      const len=Math.hypot(qx-px,by-ay,qz-pz);
      emit(shape,(px+qx)/2,my,(pz+qz)/2+raise,w,len+.03,d,color,Math.atan2(pz-qz,ay-by),Math.asin((qx-px)/len),-.6*Math.atan(slope));
    }
  };
  const chest=(x,y)=>[x,(.246+.004*breathIn)*surface(girl?'figure':'torso',(y-1.158)/.57,x/.419)+.006];
  const spine=(x,y)=>[x,(.246+.004*breathIn)*surface(girl?'figure':'torso',(y-1.158)/.57,x/.419,-1)-.006];
  // Long skirts and tunics swing open with the stride so the legs never pierce them.
  // Returns the front of the cloth so pleats and prints can follow it.
  const tunic=(hem,top,color,trim,shape='drape',width=.496)=>{
    const depth=.51+(hem<.4?.57:.2)*stride*Math.abs(Math.cos(phase));
    const x0=sway*.64,z0=stride*.044,y0=(hem+top+lift)/2,h=top+lift-hem;
    draw(shape,x0,y0,z0,width,h,depth,color);
    if(trim) draw('drape',x0,hem+.038,z0,.51,.022,depth*1.03,trim);
    return (x,y)=>{
      const v=(y-y0)/h;
      return [x0+x,z0+depth*surface(shape,v,x/width)*(1+.036*Math.max(0,.62-v))+.005];
    };
  };
  if(daura){
    // Knee-length daura: its front flap crosses the chest to the right side and
    // runs on to the hem. A dark sleeveless istakot opens in a V over the ties.
    if(!seated){
      const front=tunic(.56,1.02,main,shade(main,.88));
      lay(draw,front,[[-.035,.97],[.02,.8],[.075,.6]],.009,shade(main,.7));
    }else box('pack',0,.857,.188,.409,.231,.64,main);
    box('torso',0,1.165,-.004,.436,.53,.262,coat);
    const vest=(x,y)=>[x,.262*surface('torso',(y-1.165)/.53,x/.436)-.004+.005];
    lay(box,vest,[[0,1.215],[0,1.32],[0,1.425]],.13,main,0,.012);
    lay(box,vest,[[.046,1.41],[-.03,1.25]],.008,shade(main,.62),.008);
    box('box',-.03,1.255,vest(-.03,1.255)[1]+.01,.02,.016,.012,shade(main,.62));
    for(const side of [-1,1]) lay(box,vest,[[side*.082,1.43],[side*.042,1.32],[side*.004,1.212]],.07,coat,.01,.014);
    // Brass buttons down the istakot and its welt pockets.
    for(let i=0;i<4;i++) box('box',0,1.175-i*.068,vest(0,1.175-i*.068)[1]+.012,.018,.018,.012,'#caa64a');
    for(const [x,y,w] of [[.105,1.3,.065],[-.11,1.02,.08],[.11,1.02,.08]])
      box('box',x,y,vest(x,y)[1]+.004,w,.012,.01,'#4a4a52');
  }else if(bhangra){
    // Gurung bhangra crossed over a velvet istakot, with a white kachhad wrap.
    if(!seated) tunic(.5,1,'#efe9da',null);
    else box('pack',0,.857,.188,.409,.231,.64,'#efe9da');
    box('torso',0,1.165,-.004,.436,.53,.262,main);
    for(const side of [-1,1]) box('box',side*.06,1.2,.136,.11,.52,.02,'#f4efe4',0,side*.42);
    box('round',.13,1.4,.03,.09,.07,.12,'#f4efe4');
  }else if(cultural){
    // Woven ghanghar to the ankle; white keeps the texture's own colours.
    const front=seated?null:tunic(.1,1.02,'#ffffff',null,'ghanghar',.6);
    if(seated) box('pack',0,.857,.188,.409,.231,.64,crimson);
    box('round',0,1.005,-.004,.352,.07,.236,'#2a1a1d');
    // Patuka end hanging at the front with green and red tassels at the hip.
    if(front){
      lay(draw,front,[[.07,.99],[.074,.74],[.078,.47]],.072,'#ffffff',.006,.008,'patuka');
      lay(draw,front,[[.135,.99],[.14,.76]],.01,'#2a1a1d',.012,.008);
      [['#2f8a4f',.93,.034],['#c4122f',.862,.03],['#1f6a3c',.795,.026]].forEach(([colour,y,r])=>{
        const [px,pz]=front(.14,y);
        draw('wheel',px,y,pz+.018,r,.062,r,colour);
      });
    }
    // Pachheura over the left shoulder, across the chest to the right hip, then down the side.
    lay(box,chest,[[.1,1.42],[.06,1.355],[.012,1.27],[-.05,1.17],[-.13,1.04]],.135,'#ffffff',.014,.008,'pachheura',true);
    if(front) lay(draw,front,[[-.13,1.03],[-.138,.8],[-.142,.55]],.14,'#ffffff',.012,.012,'pachheura',true);
    else box('pachheura',-.14,.9,.24,.14,.28,.012,'#ffffff',-1.2);
    box('pachheura',.112,1.398,-.004,.1,.016,.16,'#ffffff',0,-.34);
    lay(box,spine,[[.12,1.41],[.1,.96]],.14,'#ffffff',-.008,.012,'pachheura',true);
    // Red bead mala with a gold heart pendant, over a short collar of beads at the neck.
    // Beads that cross the shawl sit on top of it.
    const over=(x,y)=>chest(x,y)[1]+(Math.abs(-.86*(x-.1)+.511*(y-1.42))<.08?.03:.01);
    box('pote',0,1.42,.012,.2,.13,.21,bead);
    const strand=(count,from,depth,size)=>{
      const at=i=>{
        const a=Math.PI*i/count,x=from*Math.cos(a);
        return [x,1.41-depth*Math.sin(a)**.8];
      };
      for(let i=0;i<=count;i++){
        const [x,y]=at(i),[nx,ny]=at(Math.min(count,i+1)),[lx,ly]=at(Math.max(0,i-1));
        box('box',x,y,over(x,y),size,size*1.05,size*.8,i%2?bead:'#9c0b24',0,Math.atan2(ny-ly,nx-lx));
      }
    };
    strand(10,.068,.045,.017);
    strand(18,.085,.142,.018);
    for(const side of [-1,1]) box('box',side*.011,1.27,over(side*.011,1.27)+.005,.024,.03,.01,gold,0,side*.7);
    box('box',0,1.257,over(0,1.257)+.006,.026,.026,.01,gold,0,Math.PI/4);
  }else if(skirt){
    const front=seated?null:tunic(.15,1.02,wrap,saree||gunyu?gold:null);
    if(seated) box('pack',0,.857,.188,.409,.231,.64,wrap);
    // Front pleats (fanko) tucked in at the navel and falling to the hem.
    if(front && (saree||gunyu)) for(const x of saree?[-.04,0,.04]:[-.022,0,.022]) lay(draw,front,[[x,.2],[x,.6],[x,.97]],.012,shade(wrap,.62));
    else if(saree) for(const x of [-.04,0,.04]) box('box',x,.72,.42,.012,.42,.012,shade(wrap));
    if(gunyu && front && close){
      // Block-printed fariya: rows of small lozenges on the dark ground.
      const ink=prints[(seed>>>8)%prints.length];
      for(let row=0;row<6;row++) for(const x of [-.17,-.115,-.06,.06,.115,.17]){
        const y=.27+row*.105,[px,pz]=front(x+(row%2?.0275:0),y);
        draw('box',px,y,pz,.014,.014,.006,ink,0,Math.PI/4);
      }
    }
    if(saree){
      // The pallu across the chest and over the left shoulder.
      // The pallu covers the chest from the left shoulder down to the right hip.
      // Tilted so the drape rises to the left shoulder and leaves the right side of the blouse.
      box('figure',.03,1.1,.008,.44,.52,.268,wrap,0,.38);
      segment(box,'box',.17,1.4,.1,-.2,.97,.13,.024,.012,gold,.02);
      box('box',.15,1.08,-.14,.19,.72,.04,wrap,0,-.05);
      box('box',.15,.73,-.14,.2,.03,.045,gold,0,-.05);
    }else{
      // Patuka sash wound at the waist with its ends falling at the front.
      const sash=gunyu?['#e2b64a','#f1e6cf','#2f7d4f'][(seed>>>10)%3]:'#efe4cc';
      box('round',0,1.0,-.004,.37,gunyu?.11:.09,.246,sash);
      if(front) for(const x of [.09,.12]) lay(draw,front,[[x,.97],[x+.006,.8]],.032,sash,.004);
      else box('box',.09,.86,.13,.06,.26,.02,sash,0,.08);
      if(gunyu){
        // Chaubandi cholo: the front flap crosses from the right of the neck to the
        // left side, edged with a border and fastened with ties that hang at the side.
        const edge=[[.05,1.41],[-.025,1.29],[-.09,1.17],[-.138,1.06]];
        lay(box,chest,edge,.028,ties,.002);
        lay(box,chest,edge.map(([x,y])=>[x+.026,y+.012]),.008,shade(main,.58),.001);
        box('box',.05,1.4,chest(.05,1.4)[1]+.008,.022,.022,.014,ties);
        for(const [x,y] of [[-.09,1.17],[-.138,1.06]]){
          const z=chest(x,y)[1]+.01;
          box('box',x,y,z,.03,.026,.018,ties);
          segment(box,'box',x,y,z,x-.016,y-.085,z+.004,.011,.008,ties,.004);
          segment(box,'box',x,y,z,x+.012,y-.075,z+.006,.011,.008,ties,.004);
        }
      }else{
        // Ghalek tied across the back of the shoulders and knotted at the chest.
        box('pack',0,1.16,-.15,.42,.6,.07,'#f2ecdc');
        for(const side of [-1,1]) segment(box,'box',side*.16,1.4,.03,side*.02,1.26,.14,.06,.03,'#f2ecdc',.03);
        box('round',0,1.25,.15,.07,.06,.05,'#f2ecdc');
      }
    }
  }else if(kurta){
    if(!seated) tunic(.6,1.02,main,accent);
    else box('pack',0,.857,.188,.409,.231,.64,main);
    // A dupatta draped over both shoulders, falling in a V at the front and down the back.
    for(const side of [-1,1]){
      segment(box,'box',side*.14,1.42,.06,side*.025,1.17,.152,.075,.02,accent,.03);
      box('box',side*.13,1.06,-.145,.1,.7,.025,accent,0,side*.04);
    }
  }else if(outfit==='Jacket' || outfit==='Shirt & jeans'){
    if(jacket) for(const side of [-1,1]) box('pack',side*.094,1.171,.065,.17,.513,.15,accent);
    for(let i=0;i<5;i++) box('box',0,1+i*.08,.136,.022,jacket?.084:.02,.022,'#f3eee1');
    for(const side of [-1,1]) box('box',.056*side,1.368,.104,.062,.077,.029,accent,0,side*.57);
  }
  // Green pote with a gold tilhari pendant, always worn with the gunyu cholo.
  if(!cultural && (profile?profile.accessory==='Pote'||(gunyu && girl):married||gunyu)){
    box('pote',0,1.415,.012,.2,.15,.205,seed%4?'#1f8a3c':'#c4122f');
    if(girl){
      box('box',0,1.33,chest(0,1.33)[1]+.012,.018,.016,.018,gold);
      box('box',0,1.296,chest(0,1.296)[1]+.013,.024,.052,.024,gold);
    }
  }
  if(profile?.accessory==='Pashmina shawl') {
    box('pack',0,1.26,-.1,.47,.34,.24,shade(main,.7));
    for(const side of [-1,1]) box('box',side*.14,1.1,.14,.11,.46,.025,shade(main,.7));
  }
  const porter=profile?profile.accessory==='Doko basket':role==='walker' && seed%23===0;
  if(porter){
    // A bamboo doko carried by a namlo strap across the forehead.
    box('drape',0,1.18,-.34,.42,.62,.4,'#a77a42',Math.PI);
    box('round',0,1.48,-.34,.44,.04,.41,'#7d5830');
    segment(box,'box',0,1.48,-.2,0,1.68,.02,.05,.012,'#6b4a2b',.02);
    head(0,.07,.01,width+.03,.03,.215,'#6b4a2b',0,'round');
  }
  const pack=profile?profile.accessory==='Backpack':!traditional.has(outfit) && !porter &&
    (role==='tourist'||role==='student'||seed%5===0);
  if(pack) {
    box('pack',0,1.17,-.154,.322,.43,.155,role==='player'?'#bb642c':cloth[(seed>>>7)%8]);
    box('pack',0,1.111,-.24,.252,.155,.075,'#72412e');
    box('round',0,1.158,-.268,.222,.012,.019,'#f0c78c');
    for(const side of [-1,1]){
      box('round',.132*side,1.238,.082,.048,.383,.059,'#473c31',-.053,side*.078);
      box('round',.126*side,1.384,-.015,.048,.064,.218,'#473c31',-.103);
    }
  }
  if(role==='vendor') box('box',0,1.03,.124,.28,.55,.035,'#3c624e');
  // Most people open a chhata once a shower sets in; it unfolds as the rain grows.
  const open=Math.min(1,(sky.rain-.18)*4);
  const brolly=open>0 && options.umbrella!==false && !seated && !porter && !['vendor','photo','shopping'].includes(role) && (role==='player'||seed%4!==0);
  for(const side of [-1,1]) {
    const ankle=seated?{z:.49,y:.08}:foot(phase,side,stride,run);
    const az=ankle.z+side*.078*rest,ay=ankle.y;
    const hip=.886+lift+side*(.009*stride*Math.sin(phase)+sway*.22);
    const hx=sway+side*.089,hz=side*swing*.036-.009;
    const ax=side*(seated?.107:.074+.041*rest);
    const {ky,kz}=seated?{ky:.53,kz:.41}:knee(hip,hz,ay,az);
    const kx=(ax+hx)/2+side*.009;
    // Suruwal sits loose at the thigh and narrows to the calf; kachhad leaves the shin bare.
    const narrow=daura?.76:kurta?.84:1,loose=daura?1.07:1;
    segment(draw,'thigh',hx,hip,hz,kx,ky,kz,.164*loose,.192*loose,pants,.108);
    if(!(skirt && seated)) segment(draw,'calf',kx,ky,kz,ax,ay+.019,az,.124*narrow,.139*narrow,bhangra?tone:pants,.052);
    if(skirt && seated){
      segment(draw,'calf',kx,ky,kz,ax,ay+.085,az,.25,.267,wrap,.093);
      draw('round',ax,ay+.109,az,.242,.052,.253,saree?gold:cultural?'#f0e6d2':wrap);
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
    const arm=brolly && side===1?-.55:role==='talking' && side===1?-.49+Math.sin(breath*1.7)*.28:
      role==='vendor' || seated?-.37+Math.sin(breath)*.08:
      porter?-.62+.04*Math.sin(breath):
      side*swing*(.41+.32*run)+.112+side*.082*rest+.025*breathIn;
    let ex=side*.234,ey=1.348-.302*Math.cos(arm),ez=-.302*Math.sin(arm);
    const fore=arm-.296-stride*.17-run*.92+(seated?-.62:0)+(porter?-1.1:0);
    let wx=side*(.244-.041*run-(porter?.07:0)),wy=ey-.25*Math.cos(fore),wz=ez-.25*Math.sin(fore);
    // Standing still in cultural dress, the hands come together in front of the waist.
    const hold=cultural && !seated && !brolly && !porter && !['vendor','talking'].includes(role)?rest*rest:0;
    if(hold){
      const mix=(a,b)=>a+(b-a)*hold;
      [ex,ey,ez,wx,wy,wz]=[mix(ex,side*.218),mix(ey,1.09),mix(ez,.07),mix(wx,side*.045),mix(wy,1.03),mix(wz,.205)];
    }
    const reach=Math.hypot(wx-ex,wy-ey,wz-ez),bend=Math.atan2(ez-wz,ey-wy),turn=Math.asin((wx-ex)/reach);
    const long=['Hoodie','Winter coat','Trekking','Jacket','Shirt & jeans','Daura suruwal','Kurta suruwal','Gunyu cholo','Gurung dress','Cultural dress'].includes(outfit);
    const sleeve=outfit==='Jacket'?accent:bhangra?'#efe9da':shirt;
    if(long){
      segment(box,'arm',side*.185,1.359,0,ex,ey,ez,.126,.139,sleeve,.105);
    }else{
      const midY=(ey+1.359)/2,midZ=ez/2;
      segment(box,'arm',side*.212,midY,midZ,ex,ey,ez,.098,.108,tone,.082);
      segment(box,'sleeve',side*.185,1.359,0,side*.212,midY,midZ,.135,.149,sleeve,.098);
    }
    // The cholo sleeve is fitted and stops just below the elbow, edged with a border.
    // The cultural cholo runs to three-quarter length with a crimson and cream cuff.
    const cuff=(gunyu||cultural) && long;
    segment(box,'arm',ex,ey,ez,wx,wy,wz,long && !cuff?.107:.086,long && !cuff?.111:.09,long && !cuff?sleeve:tone,.066);
    if(cuff){
      const at=k=>[ex+(wx-ex)*k,ey+(wy-ey)*k,ez+(wz-ez)*k];
      const [bx,by,bz]=at(cultural?.5:.34),[tx,ty,tz]=at(cultural?.6:.4);
      segment(box,'sleeve',ex,ey,ez,bx,by,bz,.104,.108,sleeve,.03);
      if(cultural) segment(box,'sleeve',bx,by,bz,tx,ty,tz,.106,.11,crimson,.02);
      else segment(box,'box',bx,by,bz,tx,ty,tz,.094,.098,ties,0);
    }
    let px=wx,py=wy-.059*Math.cos(fore),pz=wz-.059*Math.sin(fore),tip=fore-.08,roll=side*.04;
    if(hold){
      px=wx+.059*(wx-ex)/reach;
      py=wy+.059*(wy-ey)/reach;
      pz=wz+.059*(wz-ez)/reach;
      tip=bend-.08*(1-hold);
      roll=turn+side*.04;
    }
    // Glass churra bangles at the wrist with a saree or cholo; a stack of red ones with cultural dress.
    if(close && (saree||gunyu||ghalek)) box('round',wx,wy+.01*Math.cos(fore),wz,.075,.02,.075,side>0?'#c4122f':'#1f8a3c');
    if(cultural) for(const k of [0,.035]){
      const at=k/reach;
      box('round',wx-(wx-ex)*at,wy-(wy-ey)*at,wz-(wz-ez)*at,.078,.018,.078,k?'#9e0b22':bead,bend,turn);
    }
    box('palm',px,py,pz,.059,.155,.085,tone,tip,roll);
    if(brolly && side===1){
      const top=1.98+.06*open,colour=['#1b1c22','#1b1c22','#24345e','#7a1c2a','#2f5d3a','#c8a13a'][seed%6];
      segment(box,'box',wx,wy,wz,.1,top,.12,.018,.018,'#2a2526',.02);
      box('round',.1,top,.12,1.02*open,.3*open,1.02*open,colour);
      box('round',.1,top-.1*open,.12,.98*open,.08,.98*open,'#141414');
      box('round',.1,top+.15*open,.12,.03,.07,.03,'#8f8f8f');
    }
    box('round',px-side*.022,py+.026,pz+.024,.032,.069,.032,tone,tip-.33);
  }
}

// Darken a hex colour for folds and shaded drapery.
function shade(color,amount=.82){
  const v=parseInt(color.slice(1,7),16);
  const channel=k=>Math.round(((v>>k)&255)*amount).toString(16).padStart(2,'0');
  return '#'+channel(16)+channel(8)+channel(0);
}

// Keep a moving silhouette when the full rig is only a few pixels wide.
export function distantPerson(draw,{seed,phase,stride,role,outfit:given}){
  const seated=role==='seated'||role==='tea',drop=seated?.29:0;
  const {girl,outfit,main,tone,hair}=attire(seed,role,undefined,given);
  const long=['Saree','Gunyu cholo','Cultural dress'].includes(outfit) || (outfit==='Gurung dress' && girl);
  draw('round',0,1.58-drop,.03,.195,.255,.21,tone);
  draw('round',0,1.663-drop,0,.206,.155,.23,hair);
  const cultural=outfit==='Cultural dress',top=cultural?cholo:main;
  draw('torso',0,1.15-drop,0,.43,.61,.25,top);
  if(cultural) draw('box',-.01,1.2-drop,.13,.12,.5,.02,'#f2ede2',0,.62);
  if(long && !seated) draw('round',0,.55,0,.46,1.05,.4,main);
  for(const side of [-1,1]){
    const angle=side*Math.cos(phase)*stride*.43;
    draw('round',side*.206,1.084-drop,-.25*Math.sin(angle),.12,.65,.13,top,angle);
    if(seated) draw('round',side*.1,.54,.2,.17,.17,.55,jeans[(seed>>>6)%4]);
    if(!long || seated) draw('round',side*.1,seated?.28:.44,seated?.41:.42*Math.sin(angle),
      .16,seated?.54:.87,.17,traditional.has(outfit)?main:jeans[(seed>>>6)%4],-angle);
  }
}
