import test from 'node:test';
import assert from 'node:assert/strict';
import { easeRain,showerPlan } from '../src/simulation/sky.js';

test('showers build gradually and clear more slowly than they arrive',()=>{
  const state={rain:0,target:1};
  for(let i=0;i<50;i++) easeRain(state,.1);
  assert.ok(state.rain>.2 && state.rain<.35);
  for(let i=0;i<200;i++) easeRain(state,.1);
  assert.equal(state.rain,1);
  state.target=0;
  for(let i=0;i<50;i++) easeRain(state,.1);
  assert.ok(state.rain>.8);
});

test('each shower starts dry, then drizzles, pours and eases off',()=>{
  for(const first of [true,false]){
    const plan=showerPlan(Math.random,first);
    assert.deepEqual(plan.map(step=>step.level>0),[false,true,true,true]);
    assert.ok(plan[2].level>=.65 && plan[3].level<plan[2].level);
    assert.ok(plan.every(step=>step.seconds>5));
    assert.ok(first?plan[0].seconds<80:plan[0].seconds>=110);
  }
});
