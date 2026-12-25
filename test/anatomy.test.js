import test from 'node:test';
import assert from 'node:assert/strict';
import { anatomy,limits,ghangharPixels,pachheuraPixels,patukaPixels } from '../src/world/anatomy.js';
import { bodyworkLimits } from '../src/world/bodywork.js';
import { person,outfits } from '../src/simulation/people.js';
import { vehicle } from '../src/simulation/vehicles.js';
import { playerLook } from '../src/simulation/wardrobe.js';
import { sky } from '../src/simulation/sky.js';

function inspect(render){
  const result={};
  render((shape,...args)=>{
    assert.ok(args.every(v=>typeof v==='string'||Number.isFinite(v)),shape);
    (result[shape]??=[]).push(args);
  });
  for(const [name,parts] of Object.entries(result)){
    const capacity=limits[name]??bodyworkLimits[name]??{round:51,box:114,lit:8,wheel:8}[name];
    assert.ok(parts.length<=capacity,name+' '+parts.length+' / '+capacity);
  }
  return result;
}

test('shared human meshes have valid triangles and normals',()=>{
  assert.deepEqual(Object.keys(anatomy).sort(),Object.keys(limits).sort());
  for(const mesh of Object.values(anatomy)){
    assert.ok(mesh.attributes.normal.array.every(Number.isFinite));
    assert.ok(mesh.index.array.every(i=>i<mesh.attributes.position.count));
    assert.equal(mesh.index.count%3,0);
  }
});

test('nearby pedestrians and player outfits fit the instanced meshes',()=>{
  const headwear=['None','Dhaka topi','Bhadgaule topi','Cap'];
  const accessories=['None','Backpack','Glasses','Pote','Pashmina shawl','Doko basket'];
  for(const role of ['player','walker','vendor','seated','photo','shopping','talking','tea']){
    for(const [i,outfit] of outfits.entries()) for(const type of ['Boy','Girl']){
      const profile=role==='player'?{...playerLook,type,outfit,hairstyle:['Braid','Long','Bun'][i%3],
        headwear:headwear[i%headwear.length],accessory:accessories[i%accessories.length]}:undefined;
      const pose=inspect(draw=>person(draw,i*4+(type==='Girl'?4:0),i*.67,0,role,{profile,outfit},true));
      assert.equal(pose.face.length,1);
      const torso=(pose.torso?.length??0)+(pose.figure?.length??0);
      assert.ok(torso>=1 && torso<=2,outfit);
      assert.equal(pose.shoe.length,2);
      for(const shoe of pose.shoe) assert.ok(Math.abs(shoe[1]-shoe[4]/2)<1e-6);
    }
  }
});

test('walking and running keep feet above ground and rotate shoulders against hips',()=>{
  for(const run of [0,1]) for(let frame=0;frame<48;frame++){
    const phase=frame*Math.PI/24;
    const pose=inspect(draw=>person(draw,42,phase,1,'player',{profile:playerLook,run}));
    const feet=pose.shoe.map(([,y,, ,h,d,,pitch])=>y-.5*(h*Math.cos(pitch)+d*Math.abs(Math.sin(pitch))));
    assert.ok(Math.min(...feet)>-1e-6);
    if(!run) assert.ok(Math.min(...feet)<1e-6);
    if(!frame) assert.ok(pose.palm[1][2]<pose.palm[0][2] && pose.shoe[1][2]>pose.shoe[0][2]);
  }
});

test('scooter and motorcycle riders articulate at knees and elbows',()=>{
  for(const kind of ['Motorcycle','Scooter']) for(const speed of [0,15]){
    const pose=inspect(draw=>vehicle(draw,{kind,seed:77,speed,phase:.2},true));
    assert.equal(pose.arm.length,4);
    assert.equal(pose.thigh.length,2);
    assert.equal(pose.calf.length,2);
    assert.equal(pose.shoe.length,2);
  }
});

test('pedestrians open umbrellas in a shower within the instance budget',()=>{
  sky.rain=1;
  try{
    let open=0;
    for(let seed=0;seed<64;seed++){
      const pose=inspect(draw=>person(draw,seed,seed*.3,.8,seed%3?'walker':'player',
        {profile:seed%3?undefined:{...playerLook,accessory:'Pote',hairstyle:'Braid'}},true));
      if(pose.round.some(([,y])=>y>1.9)) open++;
    }
    assert.ok(open>32 && open<64);
  }finally{sky.rain=0;}
});

test('Nepali dress reads as daura suruwal and gunyu cholo',()=>{
  const daura=inspect(draw=>person(draw,0,0,0,'player',{profile:{...playerLook,type:'Boy',fabric:undefined,outfit:'Daura suruwal',headwear:'Dhaka topi'}},true));
  assert.equal(daura.torso.length,2);
  assert.equal(daura.torso[0][6],'#eee5d2');
  assert.equal(daura.topi.length,1);
  const cholo=inspect(draw=>person(draw,4,0,0,'player',{profile:{...playerLook,type:'Girl',outfit:'Gunyu cholo',accessory:'None'}},true));
  assert.equal(cholo.pote.length,1);
  assert.equal(cholo.sleeve.length,2);
  assert.ok(cholo.box.length>40);
  for(const seed of [0,1,2,3]){
    const walker=inspect(draw=>person(draw,seed*4+2,seed,.8,'walker',{outfit:'Gunyu cholo'},true));
    assert.equal(walker.pote.length,1);
  }
});

test('cultural dress reads as cholo, pachheura, ghanghar and patuka within the budget',()=>{
  for(const [stride,run] of [[0,0],[1,0],[1,1]]) for(const role of ['player','walker','seated']){
    const profile=role==='player'?playerLook:undefined;
    const pose=inspect(draw=>person(draw,4,.6,stride,role,{profile,outfit:'Cultural dress',run},true));
    assert.equal(pose.figure.length,1);
    assert.equal(pose.pote.length,1);
    assert.equal(pose.sleeve.length,4);
    assert.ok(pose.pachheura.length>=4);
    if(role!=='seated'){
      assert.equal(pose.ghanghar.length,1);
      assert.equal(pose.ghanghar[0][6],'#ffffff');
      assert.equal(pose.patuka.length,2);
    }
  }
  const look=inspect(draw=>person(draw,0,0,0,'player',{profile:playerLook},true));
  assert.ok(look.figure.some(part=>part.includes(playerLook.fabric)));
  // Red flower in the bun and a gold heart on the mala.
  assert.ok(look.round.filter(part=>['#d1132f','#e01b3c'].includes(part[6])).length>=5);
  assert.ok(look.box.filter(part=>part[6]==='#e6b54a').length>=3);
  // Standing still, her hands meet in front of the waist.
  assert.ok(Math.abs(look.palm[0][0]-look.palm[1][0])<.2 && look.palm.every(part=>part[2]>.15));
});

test('the woven ghanghar, pachheura and patuka carry their patterns',()=>{
  for(const [pixels,w,h] of [[ghangharPixels(),384,128],[pachheuraPixels(),32,64],[patukaPixels(),16,64]]){
    assert.equal(pixels.length,w*h*4);
    const colours=new Set();
    for(let i=0;i<pixels.length;i+=4*7) colours.add(pixels[i]>>5<<8|pixels[i+1]>>5);
    assert.ok(colours.size>=3);
  }
});
