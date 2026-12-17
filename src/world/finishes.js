import { Color } from 'three';

const plaster=['#ffedc1','#fff9e8','#f6b28c','#efb6bc','#d58160','#ec9180','#f7db83',
  '#addab4','#88c9e6','#fafafa','#cec8c0','#e6c199','#a1d7cd','#c2bedf','#e3efa9'];
const hotels=['#f8f5e8','#a1d8d5','#ffddad','#dceaff','#f3cdcb'];
const brick=['#b36043','#cd795b','#a95641'];
const roofs=['#998d81','#b86046','#537b91','#739b92','#b4b4af','#ab7168'];
const valid=value=>typeof value==='string' && (/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(value) ||
  Object.hasOwn(Color.NAMES,value.toLowerCase()));

export function finishes(building,style,hash){
  const {tags={},colour,rings}=building;
  const [x,z]=rings[0][0];
  const oldQuarter=Math.hypot(x+135,z+2660)<540;
  const residential=['Residential','Unclassified'].includes(style.family);
  const masonry=tags['building:material']==='brick' || (!tags['building:material'] && residential &&
    !valid(colour) && (oldQuarter ? hash%3!==0 : hash%17===0));
  const palette=masonry?brick:style.family==='Lodging'?hotels:plaster;
  const fixed=!residential && !['Retail','Office','Lodging'].includes(style.family);
  const wall=new Color(valid(colour)?colour:fixed && style.wall?style.wall:palette[(hash>>>5)%palette.length]);
  const roof=tags['roof:colour'];
  const sheet=/metal|tin|steel/.test(tags['roof:material']??'');
  const finish=masonry?2:tags['building:material']==='concrete'?3:hash%5===0?1:0;
  return {wall,base:wall.clone().multiplyScalar(finish===1?.68:.9),finish,
    roof:new Color(valid(roof)?roof:sheet?'#7393a2':roofs[(hash>>>12)%roofs.length])};
}

// Surface variation stays in the existing district draw call. Finish codes are
// constant across a wall. Derivatives fade mortar before it aliases at distance.
export function shadeFacades(shader){
  shader.vertexShader='attribute float finishCode; varying float surfaceCode;\n'+
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurfaceCode=finishCode;');
  shader.fragmentShader='varying float surfaceCode;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec2 cell = vMapUv * vec2(12.,32.);
    float footprint = length(fwidth(cell));
    float detail = 1.-smoothstep(.45,2.,footprint);
    float stain = fract(sin(dot(floor(cell*vec2(3.,.25)),vec2(17.1,97.3)))*327.1);
    if(surfaceCode>1.5 && surfaceCode<2.5) {
      cell.x += .5*mod(floor(cell.y),2.);
      vec2 seam=step(fract(cell),vec2(.045,.095));
      diffuseColor.rgb *= mix(1.,.84+.21*stain,detail);
      diffuseColor.rgb += vec3(.12,.105,.09)*max(seam.x,seam.y)*detail;
    } else if(surfaceCode>.5){
      diffuseColor.rgb *= 1.-(surfaceCode>2.5?.10:.19)*stain*detail;
    }
  `).replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=surfaceCode>.5?.96:.71;
  `);
}
