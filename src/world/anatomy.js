import { BoxGeometry,BufferGeometry,DataTexture,Float32BufferAttribute,RepeatWrapping,SRGBColorSpace } from 'three';

// Sections run from bottom to top. Each gives height, width, depth and
// forward offset in local coordinates. The skeleton supplies dimensions.
const contours={
  face:[
    [-.5,.18,.24,.25],[-.47,.48,.54,.17],[-.38,.73,.8,.04],
    [-.23,.86,.91,.015],[-.09,.97,.975,0],[.02,.95,.96,-.015],
    [.105,.975,1,0],[.23,1,.96,-.017],[.36,.88,.82,-.04],
    [.46,.57,.57,-.055],[.5,.12,.14,-.06],
  ],
  hair:[
    [-.5,.64,.69,-.09],[-.31,.93,.91,-.028],[0,1,1,0],
    [.21,.99,1,.01],[.38,.8,.87,.025],[.48,.46,.52,.038],[.5,.13,.19,.05],
  ],
  torso:[
    [-.5,.77,.85,0],[-.48,.84,.92,0],[-.42,.84,.91,.008],
    [-.33,.81,.86,.01],[-.23,.76,.8,.005],[-.12,.77,.84,0],
    [.06,.825,.946,-.012],[.19,.92,1,-.018],[.29,.98,.95,-.033],
    [.355,.99,.85,-.04],[.401,.89,.72,-.036],[.448,.56,.61,-.025],[.5,.31,.49,0],
  ],
  // Narrower waist, fuller hips and a soft bust line. Shoulders stay continuous with the sleeves.
  figure:[
    [-.5,.86,.88,0],[-.47,.92,.94,0],[-.4,.88,.9,.005],[-.3,.77,.8,.01],
    [-.2,.69,.75,.012],[-.1,.71,.79,.014],[.04,.79,.92,.032],[.13,.85,1.03,.055],
    [.21,.87,1,.045],[.29,.91,.88,-.012],[.355,.93,.8,-.03],[.401,.85,.7,-.033],
    [.448,.55,.6,-.025],[.5,.3,.48,0],
  ],
  thigh:[
    [-.5,.52,.53,0],[-.44,.77,.74,.01],[-.33,.79,.77,.015],
    [-.15,.84,.86,.025],[.17,.99,.97,0],[.32,1,1,-.03],[.43,.92,.92,-.05],[.5,.64,.66,-.06],
  ],
  calf:[
    [-.5,.69,.73,0],[-.475,.82,.82,0],[-.4,.77,.8,0],[-.21,.74,.79,-.018],
    [.05,.86,.93,-.052],[.21,.99,1,-.055],[.385,.93,.92,-.012],[.47,.92,.93,0],[.5,.72,.75,0],
  ],
  sleeve:[
    [-.5,.85,.88,0],[-.46,.88,.91,0],[0,.96,.98,0],[.18,1,1,0],
    [.33,.92,.9,0],[.45,.69,.69,0],[.5,.35,.37,0],
  ],
  arm:[
    [-.5,.51,.53,0],[-.44,.71,.74,0],[-.27,.79,.83,.012],[.06,.94,.97,.008],
    [.27,1,1,0],[.376,.96,.91,0],[.46,.74,.72,0],[.5,.32,.37,0],
  ],
  palm:[
    [-.5,.25,.41,.06],[-.445,.54,.79,.045],[-.22,.72,.94,.035],
    [.02,.87,1,.012],[.25,1,.95,0],[.41,.97,.82,0],[.5,.81,.71,0],
  ],
  pack:[
    [-.5,.72,.7,0],[-.46,.98,.94,0],[-.36,1,1,0],[.2,.97,.99,0],
    [.39,.91,.85,.02],[.47,.73,.68,.03],[.5,.44,.46,.04],
  ],
  drape:[
    [-.5,.97,.98,0],[-.46,1,1,0],[-.18,.91,.91,0],[.18,.83,.71,0],
    [.34,.78,.58,0],[.5,.64,.46,0],
  ],
  // A full gathered skirt (ghanghar) that flares from the waist to the ankle.
  ghanghar:[
    [-.5,1.04,1.08,0],[-.47,1.07,1.11,0],[-.2,.94,.94,0],[.12,.78,.71,0],
    [.32,.68,.57,0],[.5,.6,.46,0],
  ],
  shoe:[
    [-.5,.93,.97,0],[-.36,1,1,0],[-.115,.99,.98,0],[.08,.94,.85,-.047],
    [.33,.84,.59,-.16],[.49,.78,.46,-.21],[.5,.63,.38,-.21],
  ],
};

// Forward reach of a sculpted surface at unit height y and unit sideways x, so
// trims, ties and prints can sit on the cloth instead of sinking into it.
// With facing -1 it gives the reach of the back instead (a negative z).
export function surface(name,y,x=0,facing=1){
  const rows=contours[name];
  let i=1;
  while(i<rows.length-1 && rows[i][0]<y) i++;
  const [y0,w0,d0,o0]=rows[i-1],[y1,w1,d1,o1]=rows[i];
  const t=Math.max(0,Math.min(1,(y-y0)/(y1-y0)));
  const w=w0+(w1-w0)*t,d=d0+(d1-d0)*t,offset=o0+(o1-o0)*t;
  return offset+facing*d/2*Math.sqrt(Math.max(0,1-(2*x/w)**2));
}

function sculpt(name,rows){
  const n=['face','hair','drape'].includes(name)?32:16,positions=[],index=[];
  rows.forEach(([y,w,d,offset],i)=>{
    for(let j=0;j<n;j++){
      const t=2*Math.PI*j/n,x=Math.sin(t),front=Math.cos(t);
      let h=y,z=offset+d*front/2;
      if(name==='face' && front>0){
        const bell=(a,b)=>Math.exp(-a*a-b*b);
        z+=.044*bell(x/.2,(y+.036)/.16) // nose bridge
          -.033*bell((Math.abs(x)-.394)/.21,(y-.018)/.059)
          +.025*bell((Math.abs(x)-.54)/.27,(y+.11)/.1);
      }
      if(name==='hair'){
        h+=Math.max(0,-y)*(.63*front+.085*Math.sin(5*t)+.046*Math.sin(9*t));
        z+=.014*Math.sin(7*t+y*2);
      }
      const pleat=name==='drape'?1+.034*Math.cos(t*9)*(.72-y):1;
      positions.push(w*x/2*pleat,h,z*pleat);
      const a=i*n+j,b=i*n+(j+1)%n;
      if(i) index.push(a-n,b-n,a,b-n,b,a);
    }
  });
  const top=(rows.length-1)*n;
  for(let j=1;j<n-1;j++) index.push(0,j+1,j,top,top+j,top+j+1);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Average the duplicated seam column so textured lofts shade without a visible join.
function weld(geometry,columns,count=geometry.attributes.normal.count){
  const normal=geometry.attributes.normal;
  for(let i=0;i+columns<=count;i+=columns){
    const a=i,b=i+columns-1;
    for(let k=0;k<3;k++){
      const v=(normal.array[a*3+k]+normal.array[b*3+k])/2;
      normal.array[a*3+k]=normal.array[b*3+k]=v;
    }
  }
  return geometry;
}

// Dhaka topi: an oval brimless cap whose crown rises towards the front and
// folds into a shallow crease, with woven dhaka bands mapped around the wall.
function topi(){
  const n=32,rows=6,positions=[],uv=[],index=[],ring=n+1;
  const crown=(x,front)=>.5-.36*(1-front)/2+.045*x;
  for(let i=0;i<=rows;i++){
    const f=i/rows;
    for(let j=0;j<=n;j++){
      const t=2*Math.PI*j/n,x=Math.sin(t),front=Math.cos(t);
      const r=(1-.07*f*f+.025*Math.sin(Math.PI*f))/2;
      positions.push(x*r,-.5+f*(crown(x,front)+.5),front*r);
      uv.push(j/n*4,f*.92);
      if(i && j<n){
        const a=i*ring+j,b=a+1;
        index.push(a-ring,b-ring,a,b-ring,b,a);
      }
    }
  }
  // A separate lid ring keeps the rim crisp. The centre dips into the crease.
  const lid=positions.length/3;
  for(let j=0;j<=n;j++){
    const t=2*Math.PI*j/n,x=Math.sin(t),front=Math.cos(t),r=.93/2;
    positions.push(x*r,crown(x,front),front*r);
    uv.push(.5+x*.12,.95+front*.04);
  }
  positions.push(0,.25,.03);
  uv.push(.5,.96);
  const centre=lid+ring;
  for(let j=0;j<n;j++) index.push(centre,lid+j,lid+j+1);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return weld(geometry,ring,lid);
}

// Pote: a strand of small glass beads drooping lower at the front of the neck.
function strand(){
  const n=96,sides=6,positions=[],index=[];
  for(let i=0;i<=n;i++){
    const s=2*Math.PI*i/n,c=Math.cos(s);
    const cx=.5*Math.sin(s),cz=.5*c,cy=-.5*((1+c)/2)**2;
    const radius=.045*(.62+.38*Math.abs(Math.cos(s*21)));
    for(let k=0;k<sides;k++){
      const a=2*Math.PI*k/sides,out=Math.cos(a)*radius;
      positions.push(cx+Math.sin(s)*out,cy+Math.sin(a)*radius,cz+c*out);
      if(i){
        const p=i*sides+k,q=i*sides+(k+1)%sides;
        index.push(p-sides,q-sides,p,q-sides,q,p);
      }
    }
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Palpali dhaka: alternating red and black bands of stepped lozenges in
// cream, saffron, green and marigold, with a faint woven grain.
function dhakaPixels(size=64){
  const pixels=new Uint8Array(size*size*4);
  const palette=[[150,24,36],[24,20,24],[236,224,200],[226,122,34],[40,116,74],[232,184,58],[70,52,120]];
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const band=Math.floor(y/16),cell=Math.floor(x/16);
    const dx=Math.abs(x%16-7.5),dy=Math.abs(y%16-7.5);
    const step=Math.floor(dx)+Math.floor(dy);
    let c=band%2;
    if(step<7) c=[2,3,4,5,6][(band*2+cell)%5];
    if(step<5) c=1-band%2;
    if(step<2) c=[3,5,2,4][(band+cell*3)%4];
    if(y%16===0 || y%16===15) c=5;
    if(y%16===1 && x%4<2) c=2;
    const grain=((x*7+y*13)%5)*3-6+(x%2?4:-4);
    const [r,g,b]=palette[c];
    pixels.set([r+grain,g+grain,b+grain,255].map(v=>Math.max(0,Math.min(255,v))),(y*size+x)*4);
  }
  return pixels;
}

// A gathered loft with a seam column and UVs so a woven pattern can wrap the
// skirt: u runs round from the front centre, v from the hem to the waist.
function gathered(rows,n=48){
  const positions=[],uv=[],index=[],ring=n+1;
  rows.forEach(([y,w,d,offset],i)=>{
    for(let j=0;j<=n;j++){
      const t=2*Math.PI*j/n,x=Math.sin(t),front=Math.cos(t),pleat=1+.036*Math.cos(t*15)*(.62-y);
      positions.push(w*x/2*pleat,y,(offset+d*front/2)*pleat);
      uv.push(j/n,y+.5);
      if(i && j<n){
        const a=i*ring+j,b=a+1;
        index.push(a-ring,b-ring,a,b-ring,b,a);
      }
    }
  });
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return weld(geometry,ring);
}

const crimson=[176,18,42],maroon=[104,12,28],ink=[30,20,22],cream=[240,232,216],leaf=[40,112,70],marigold=[222,162,52];
const woven=(pixels,size,x,y,[r,g,b])=>{
  const grain=((x*7+y*13)%5)*2-4+(x%2?3:-3);
  pixels.set([r+grain,g+grain,b+grain,255].map(v=>Math.max(0,Math.min(255,v))),(y*size+x)*4);
};
// Lozenge distance inside a repeating cell, for stepped geometric borders.
const lozenge=(x,y,w,h)=>Math.abs(x%w-(w-1)/2)/(w/2)+Math.abs(y-(h-1)/2)/(h/2);

// Red ghanghar: a black front panel printed with red flowers above, and bands
// of cream, black and red lozenges near the hem.
export function ghangharPixels(width=384,height=128){
  const pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const v=y/height,u=x/width,around=Math.min(u,1-u);
    let c=crimson;
    const band=(from,to,cell,draw)=>{
      if(v<from || v>=to) return false;
      c=draw(lozenge(x,Math.floor((v-from)/(to-from)*cell),cell,cell));
      return true;
    };
    if(v<.03) c=maroon;
    else if(v<.045 || (v>=.135 && v<.15) || (v>=.255 && v<.27) || (v>=.35 && v<.365)) c=cream;
    else if(v>=.15 && v<.165) c=ink;
    else if(band(.045,.135,12,d=>d<.35?ink:d<.75?cream:crimson));
    else if(band(.165,.255,12,d=>d<.3?marigold:d<.62?crimson:d<.8?ink:crimson));
    else if(band(.27,.35,10,d=>d<.32?crimson:d<.7?ink:d<.86?cream:maroon));
    else if(v<.5){
      const d=lozenge(x+(Math.floor(y/9)%2)*8,y%9,16,9);
      if(d<.35) c=maroon;
    }else if(v<.52) c=maroon;
    else if(around<.19+.012*(Math.floor(y/4)%2)){
      // Black front panel with stepped red flowers, as on a printed fariya.
      const cx=x+(Math.floor(y/11)%2)*6,d=lozenge(cx,y%11,12,11);
      c=d<.25?marigold:d<.55?crimson:d<.7?ink:(x+y)%7===0?maroon:ink;
    }else{
      const d=lozenge(x+(Math.floor(y/12)%2)*10,y%12,20,12);
      if(d<.3) c=maroon;
    }
    woven(pixels,width,x,y,c);
  }
  return pixels;
}

// Cream pachheura with crimson borders and a red cross motif in the field.
export function pachheuraPixels(width=32,height=64){
  const pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const edge=Math.min(x,width-1-x),dx=Math.abs(x-(width-1)/2),dy=Math.abs(y%32-15.5);
    let c=cream;
    if(edge<4) c=edge===1 && y%4<2?cream:crimson;
    else if(edge===4) c=maroon;
    else if(edge===5) c=y%4<2?crimson:cream;
    else{
      const d=Math.floor(dx)+Math.floor(dy*.8);
      if(d<2 || d===5 || (d<5 && (Math.floor(dx)===0 || Math.floor(dy*.8)===0))) c=crimson;
    }
    woven(pixels,width,x,y,c);
  }
  return pixels;
}

// Patuka end: black ground woven with a chain of cream lozenges between red edges.
export function patukaPixels(width=16,height=64){
  const pixels=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++){
    const edge=Math.min(x,width-1-x),d=lozenge(x,y%12,16,12);
    let c=ink;
    if(edge<2) c=crimson;
    else if(edge===2) c=cream;
    else if(d<.3) c=crimson;
    else if(d<.62) c=cream;
    else if(d<.75) c=leaf;
    woven(pixels,width,x,y,c);
  }
  return pixels;
}

function texture(pixels,width,height){
  const map=new DataTexture(pixels,width,height);
  map.wrapS=map.wrapT=RepeatWrapping;
  map.colorSpace=SRGBColorSpace;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// Shared immutable geometry across the player, pedestrians and passengers.
// Woven pieces are drawn white so the instance colour leaves their pattern intact.
export const anatomy={
  ...Object.fromEntries(Object.entries(contours).map(([name,rows])=>[name,name==='ghanghar'?gathered(rows):sculpt(name,rows)])),
  topi:topi(),pote:strand(),pachheura:new BoxGeometry(),patuka:new BoxGeometry(),
};

export const limits={face:1,hair:1,torso:2,figure:2,thigh:2,calf:2,arm:4,sleeve:4,palm:2,shoe:2,pack:4,drape:3,
  ghanghar:1,topi:1,pote:1,pachheura:8,patuka:2};
export const finish={hair:{roughness:.59},topi:{map:texture(dhakaPixels(),64,64),roughness:.93},pote:{roughness:.22,metalness:.1},
  ghanghar:{map:texture(ghangharPixels(),384,128),roughness:.88},
  pachheura:{map:texture(pachheuraPixels(),32,64),roughness:.92},
  patuka:{map:texture(patukaPixels(),16,64),roughness:.9}};
