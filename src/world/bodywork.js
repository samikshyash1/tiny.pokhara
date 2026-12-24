import { BufferGeometry,Float32BufferAttribute,LatheGeometry,Vector2 } from 'three';

// Sculpted vehicle panels. Each entry is shared BufferGeometry drawn through
// Actors like the anatomy shapes, with per-shape instance limits and finish.
// Whole-vehicle shells (hatch, canopy, roof, nose) are authored in metres and
// drawn at scale 1; the generic parts span a unit box and are scaled.
const power=(v,p)=>Math.sign(v)*Math.abs(v)**(2/p);

function build(positions,index){
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Lofted along +Z. Rows: [z, bottom, top, half width at bottom, half width at
// top, squareness]. Each section is a superellipse that may lean inwards.
function loft(rows,n=28){
  const positions=[],index=[];
  rows=[...rows].sort((a,b)=>a[0]-b[0]);
  rows.forEach(([z,b,t,wb,wt,p=5],i)=>{
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n,u=power(Math.sin(a),p),v=power(Math.cos(a),p),k=(v+1)/2;
      positions.push(u*(wb+(wt-wb)*k),b+(t-b)*k,z);
      if(i) index.push((i-1)*n+j,i*n+j,(i-1)*n+(j+1)%n,(i-1)*n+(j+1)%n,i*n+j,i*n+(j+1)%n);
    }
  });
  const [first,last]=[rows[0],rows.at(-1)],c=positions.length/3;
  positions.push(0,(first[1]+first[2])/2,first[0],0,(last[1]+last[2])/2,last[0]);
  const top=(rows.length-1)*n;
  for(let j=0;j<n;j++) index.push(c,j,(j+1)%n,c+1,top+(j+1)%n,top+j);
  return build(positions,index);
}

// Unit superellipsoid, built as a loft so it shares the same winding.
function rounded(p,q=p,rows=12,n=24){
  return loft(Array.from({length:rows+1},(_,i)=>{
    const a=Math.PI*(i/rows-.5),h=.5*Math.abs(power(Math.cos(a),q)),z=.5*power(Math.sin(a),q);
    return [z,-h,h,h,h,p];
  }),n);
}

// Arch of a thin shell around the X axis, unit radius .5 and unit width.
function arc(from,to,thick=.08,n=14){
  const positions=[],index=[];
  for(let i=0;i<=n;i++){
    const a=from+(to-from)*i/n;
    for(const [x,r] of [[-.5,.5],[.5,.5],[.5,.5-thick],[-.5,.5-thick]]) positions.push(x,r*Math.cos(a),r*Math.sin(a));
    if(i) for(let k=0;k<4;k++){
      const a0=(i-1)*4+k,a1=(i-1)*4+(k+1)%4,b0=a0+4,b1=a1+4;
      index.push(a0,b0,a1,a1,b0,b1);
    }
  }
  const e=n*4;
  index.push(0,1,3,1,2,3,e,e+3,e+1,e+1,e+3,e+2);
  return build(positions,index);
}

// Vertical loft like the anatomy contours: [y, width, depth, forward offset].
function stack(rows,n=24,p=2){
  const positions=[],index=[];
  rows.forEach(([y,w,d,offset],i)=>{
    for(let j=0;j<n;j++){
      const a=2*Math.PI*j/n;
      positions.push(w*power(Math.sin(a),p)/2,y,offset+d*power(Math.cos(a),p)/2);
      if(i) index.push((i-1)*n+j,(i-1)*n+(j+1)%n,i*n+j,(i-1)*n+(j+1)%n,i*n+(j+1)%n,i*n+j);
    }
  });
  const top=(rows.length-1)*n;
  for(let j=1;j<n-1;j++) index.push(0,j,j+1,top,top+j+1,top+j);
  return build(positions,index);
}

// Wheel arch: the bottom of the body lifts around an axle at z.
const arch=(z,radius,axle,sill,top,wb,wt,p)=>[-1.03,-.92,-.7,-.38,0,.38,.7,.92,1.03].map(k=>
  [z+k*radius,Math.abs(k)>1?sill:axle+radius*Math.sqrt(1-k*k),top(z+k*radius),wb,wt,p]);

// A small Suzuki Swift / Hyundai i10 type hatchback, 3.9 m long, 1.7 m wide.
const hood=z=>z<.55?.95:z<1.7?.95-(z-.55)*.12:.81-(z-1.7)*.5;
const hatch=[
  [-1.96,.34,.8,.64,.6,4],[-1.93,.26,.9,.78,.74,5],[-1.85,.22,.95,.83,.79,5],
  ...arch(-1.29,.4,.31,.22,hood,.85,.8,5),
  [-.3,.22,.955,.85,.8,5],[.5,.22,.95,.85,.8,5],
  ...arch(1.29,.4,.31,.22,hood,.85,.79,5),
  [1.78,.23,.78,.81,.76,5],[1.87,.25,.73,.78,.7,5],[1.93,.3,.66,.72,.62,4],[1.965,.36,.58,.6,.5,4],
];
const glasshouse=[
  [.7,.84,.88,.68,.66],[.62,.84,.98,.71,.66],[.46,.84,1.09,.72,.62],[.3,.84,1.2,.73,.6],
  [.14,.84,1.3,.73,.59],[-.02,.84,1.38,.74,.58],[-.2,.84,1.43,.74,.58],[-.45,.84,1.45,.74,.58],
  [-1.2,.84,1.45,.74,.58],[-1.46,.84,1.42,.73,.58],[-1.62,.84,1.34,.72,.57],
  [-1.74,.84,1.2,.71,.58],[-1.83,.84,1.0,.7,.6],[-1.87,.84,.9,.68,.62],
].map(([z,b,t,wb,wt])=>[z,b,t,wb,wt,7]);
const roof=[
  [.02,1.33,1.37,.5,.5,4],[-.12,1.33,1.425,.63,.56,6],[-.3,1.36,1.46,.68,.58,7],
  [-1.25,1.36,1.46,.68,.58,7],[-1.46,1.33,1.435,.67,.57,6],[-1.56,1.3,1.385,.6,.52,4],
];

// Toyota HiAce high-roof commuter nose, below the windscreen (metres).
const nose=[
  [2.12,.42,1.3,.99,.95,7],[2.42,.42,1.3,.99,.95,7],[2.52,.42,1.22,.98,.93,6],
  [2.6,.43,1.11,.96,.9,6],[2.66,.45,.98,.93,.86,5],[2.69,.5,.82,.86,.78,4],
];

// Commuter bike fuel tank, saddle, headlamp cowl and a scooter's leg shield.
const tank=loft([
  [-.5,-.5,.05,.28,.18,3],[-.38,-.5,.3,.4,.3,3],[-.1,-.45,.45,.5,.42,3],
  [.2,-.32,.5,.5,.42,3],[.42,-.12,.46,.42,.34,3],[.5,.05,.38,.3,.24,3],
]);
const saddle=loft([
  [-.5,-.35,.25,.32,.28,4],[-.35,-.5,.45,.44,.4,5],[.1,-.5,.42,.48,.44,5],
  [.32,-.5,.5,.48,.42,5],[.46,-.45,.4,.4,.34,4],[.5,-.3,.2,.3,.24,3],
]);
const cowl=loft([
  [-.5,-.5,.5,.5,.44,3],[-.15,-.46,.46,.5,.46,3],[.15,-.4,.4,.45,.4,3],
  [.38,-.3,.3,.36,.3,3],[.5,-.16,.16,.22,.18,3],
]);
const apron=stack([
  [-.5,1,.6,.1],[-.36,.98,.72,.06],[-.1,.86,.62,0],[.18,.72,.5,-.05],[.38,.62,.42,-.06],[.5,.48,.3,-.05],
],24,3);

// Full-face helmet with chin bar; visor is a separate tinted band.
const helmet=stack([
  [-.5,.74,.82,.1],[-.42,.86,.98,.04],[-.25,.95,1,0],[0,1,.98,-.01],
  [.2,.96,.94,-.02],[.36,.82,.8,-.03],[.46,.56,.56,-.04],[.5,.2,.2,-.04],
]);
const visor=arc(-1.1,1.1,.06,12).rotateX(Math.PI/2).rotateZ(Math.PI/2);

// Rounded tyre section revolved about Y, the same axis as the 'wheel' shape.
const tyre=new LatheGeometry([[.33,.5],[.33,-.5],[.42,-.5],[.48,-.42],[.5,-.25],[.5,.25],[.48,.42],[.42,.5],[.33,.5]]
  .map(([r,y])=>new Vector2(r,y)),20);

export const bodywork={
  tyre,hatch:loft(hatch,32),canopy:loft(glasshouse,32),roof:loft(roof,28),nose:loft(nose,28),
  pod:rounded(2.6),slab:rounded(9,7),fender:arc(-1.05,1.25),well:arc(-Math.PI/2,Math.PI/2,.5,12),tank,saddle,cowl,apron,helmet,visor,
};
export const bodyworkLimits={
  tyre:4,hatch:1,canopy:1,roof:1,nose:1,pod:6,slab:4,fender:4,well:4,tank:1,saddle:1,cowl:1,apron:1,helmet:1,visor:1,
};
const paint={roughness:.34,metalness:.12};
export const bodyworkFinish={
  tyre:{roughness:.93},hatch:paint,roof:paint,nose:paint,tank:{roughness:.24,metalness:.18},cowl:paint,apron:paint,
  fender:paint,well:{roughness:.95},slab:{roughness:.5},canopy:{roughness:.08,metalness:.2},visor:{roughness:.06,metalness:.3},
  helmet:{roughness:.22},saddle:{roughness:.66},
};
