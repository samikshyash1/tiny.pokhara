import { BufferGeometry,Float32BufferAttribute } from 'three';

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
  shoe:[
    [-.5,.93,.97,0],[-.36,1,1,0],[-.115,.99,.98,0],[.08,.94,.85,-.047],
    [.33,.84,.59,-.16],[.49,.78,.46,-.21],[.5,.63,.38,-.21],
  ],
};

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

// Shared immutable geometry across wardrobe, pedestrians and passengers.
export const anatomy=Object.fromEntries(Object.entries(contours).map(([name,rows])=>[name,sculpt(name,rows)]));

export const limits={face:1,hair:1,torso:1,thigh:2,calf:2,arm:4,sleeve:2,palm:2,shoe:2,pack:4,drape:2};
