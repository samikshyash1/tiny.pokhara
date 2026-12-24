import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCharacter,rememberCharacter,initial } from '../src/simulation/wardrobe.js';

test('wardrobe restores all confirmed choices and ignores obsolete fields',t=>{
  const records=new Map();
  t.after(()=>{delete globalThis.window;});
  globalThis.window={localStorage:{getItem:k=>records.get(k),setItem:(k,v)=>records.set(k,v)}};
  assert.deepEqual(loadCharacter(),initial);
  const look={type:'Girl',skin:'#885338',hair:'#58342b',hairstyle:'Bob',outfit:'Saree',
    headwear:'Dhaka topi',footwear:'Boots',fabric:'#f0ba49',accessory:'Pote'};
  rememberCharacter(look);
  assert.deepEqual(loadCharacter(),look);
  rememberCharacter({...look,outfit:'Jacket'});
  assert.deepEqual(loadCharacter(),{...look,outfit:'Jacket'});
  const key=records.keys().next().value;
  records.set(key,JSON.stringify({...look,hair:'retired',extra:true}));
  assert.deepEqual(loadCharacter(),{...look,hair:initial.hair});
  records.set(key,JSON.stringify({...look,headwear:undefined,outfit:'Cholo & skirt',accessory:'Cap'}));
  assert.deepEqual(loadCharacter(),{...look,outfit:'Gunyu cholo',headwear:'Cap',accessory:'None'});
  records.set(key,'invalid');
  assert.deepEqual(loadCharacter(),initial);
  Object.defineProperty(window,'localStorage',{get(){throw new Error('disabled');}});
  assert.doesNotThrow(()=>rememberCharacter(look));
  assert.deepEqual(loadCharacter(),initial);
});
