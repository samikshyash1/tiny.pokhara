import test from 'node:test';
import assert from 'node:assert/strict';
import { bark,bell,caw,chirp,cooker,creak,distanceTone,doorRoll,doorThunk,drivetrain,engineLoop,engineTone,
  engines,footstep,hornPlan,rattle,roadNoise,slap,splash,stepInterval } from '../src/simulation/foley.js';
import { life,nextCall,streetLife } from '../src/simulation/ambience.js';

const rate=16000;
const peak=samples=>samples.reduce((top,x)=>Math.max(top,Math.abs(x)),0);
const clean=samples=>samples.every(Number.isFinite) && peak(samples)>.5 && peak(samples)<=1;

test('one-shot foley renders finite, normalised and silent at both ends',()=>{
  for(const [name,render] of Object.entries({footstep,splash,rattle,creak,slap,doorRoll,doorThunk,caw,bark,bell,cooker,chirp})){
    const samples=render(rate);
    assert.ok(clean(samples),name);
    assert.ok(Math.abs(samples[0])<.05 && Math.abs(samples.at(-1))<.05,name);
  }
});

test('footsteps vary from step to step, and running is quicker and harder',()=>{
  const walks=Array.from({length:6},()=>footstep(rate));
  assert.equal(new Set(walks.map(s=>s.slice(0,400).join())).size,6);
  const run=footstep(rate,{run:true});
  assert.ok(run.length<walks[0].length);
  assert.ok(stepInterval(5.3)<stepInterval(2.25) && stepInterval(2.25)<stepInterval(.5));
  assert.ok(stepInterval(0)<=.56 && stepInterval(20)>=.28);
});

test('engine and road loops join seamlessly',()=>{
  // Seeded: with unseeded noise about one road loop in ten misses the seam tolerance.
  const seeded=(seed=1)=>()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(const name of Object.keys(engines)){
    const loop=engineLoop(rate,name,seeded());
    let step=0;
    for(let i=1;i<loop.length;i++) step=Math.max(step,Math.abs(loop[i]-loop[i-1]));
    assert.ok(clean(loop),name);
    assert.ok(Math.abs(loop[0]-loop.at(-1))<=step,name);
  }
  const road=roadNoise(rate,seeded());
  assert.ok(clean(road) && Math.abs(road[0]-road.at(-1))<.05);
});

test('the microbus shifts up with hysteresis, idles at rest and dips while shifting',()=>{
  assert.deepEqual(drivetrain('Microbus',0),{gear:1,rpm:750});
  let gear=1;
  const climb=[];
  for(let v=0;v<=7.8;v+=.2){({gear}=drivetrain('Microbus',v,gear));climb.push(gear);}
  assert.ok(climb.at(-1)>=3);
  assert.ok(climb.every((g,i)=>!i || g>=climb[i-1]));
  // Just below the upshift point the higher gear is kept: no hunting between gears.
  const up=drivetrain('Microbus',4.6,1).gear;
  assert.equal(drivetrain('Microbus',4.3,up).gear,up);
  for(let v=0;v<12;v+=.5){
    const {rpm}=drivetrain('Microbus',v,drivetrain('Microbus',v,1).gear);
    assert.ok(rpm>=750 && rpm<=3200);
  }
  assert.equal(drivetrain('Scooter',6).gear,1);
  const cruise=engineTone('Microbus',1800,.5),shift=engineTone('Microbus',1800,.5,{shifting:true});
  assert.ok(shift.level<cruise.level);
  const cabin=engineTone('Microbus',1800,.5,{inside:true});
  assert.ok(cabin.cutoff<cruise.cutoff/2);
  assert.ok(engineTone('Car',2000,.5,{distance:40}).cutoff<engineTone('Car',2000,.5).cutoff);
  assert.equal(engineTone('Bus',1000,.3).engine,'diesel');
  assert.equal(engineTone('Scooter',4000,.3).engine,'bike');
});

test('horns: a thin bike peep, a dual-tone car and a deeper, louder bus, none piercing',()=>{
  const lowest=plan=>Math.min(...plan.notes.flatMap(n=>n.freqs));
  for(let i=0;i<40;i++){
    const random=()=>(i*.137)%1;
    const bike=hornPlan('Scooter',random),car=hornPlan('Car',random),bus=hornPlan('Bus',random);
    for(const plan of [bike,car,bus]) assert.ok(plan.bright<=4500 && plan.notes.every(n=>n.length<2));
    assert.equal(bike.notes[0].freqs.length,1);
    assert.ok(bike.notes.every(n=>n.length<.2));
    assert.equal(car.notes[0].freqs.length,2);
    if(bus.notes[0].freqs.length===2){
      assert.ok(lowest(bus)<lowest(car) && bus.level>car.level);
    } else assert.ok(bus.notes.length>=4);
  }
  // A musical bus horn turns up now and then.
  const draws=[0,.5,.5,.5,.5,.5];
  assert.ok(hornPlan('Microbus',()=>draws.shift()??.5).notes.length>=4);
});

test('distant sounds are quieter and duller, more so through the cabin walls',()=>{
  const near=distanceTone(5),far=distanceTone(200);
  assert.ok(far.gain<near.gain && far.cutoff<near.cutoff);
  assert.ok(distanceTone(5,true).cutoff<near.cutoff);
});

test('crows, birds and dogs fall silent in heavy rain and street life stays sparse',()=>{
  assert.ok(nextCall('crow',0,{rain:0},()=>.5)<nextCall('crow',0,{rain:.4},()=>.5));
  for(const kind of ['crow','bird','dog']) assert.ok(life[kind].rain<=.55,kind);
  const starts=[];
  const node=()=>{
    const param={value:0};
    const n={gain:param,pan:{value:0},frequency:{value:0},playbackRate:{value:1},connect(t){return t;},start(at){starts.push({at,buffer:n.buffer});}};
    return n;
  };
  const ctx={sampleRate:800,currentTime:0,createGain:node,createBiquadFilter:node,createStereoPanner:node,createBufferSource:node,
    createBuffer:(channels,length)=>({length,getChannelData:()=>new Float32Array(length)})};
  let seed=1;
  const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const street=streetLife(ctx,node(),random);
  for(;ctx.currentTime<600;ctx.currentTime+=.09) street({rain:0,green:true});
  const dry=starts.length;
  // Ten minutes of a dry lane: a handful of calls a minute, not a constant chorus.
  assert.ok(dry>20 && dry<400,String(dry));
  starts.length=0;
  for(;ctx.currentTime<1200;ctx.currentTime+=.09) street({rain:.9});
  // Only the far temple bell and a kitchen whistle carry through a downpour.
  assert.ok(starts.length<dry/4,String(starts.length));
});
