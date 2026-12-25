import test from 'node:test';
import assert from 'node:assert/strict';
import { playerLook } from '../src/simulation/wardrobe.js';
import { outfits } from '../src/simulation/people.js';

test('the player look is the woman in cultural dress',()=>{
  assert.ok(Object.isFrozen(playerLook));
  assert.equal(playerLook.type,'Girl');
  assert.equal(playerLook.outfit,'Cultural dress');
  assert.equal(playerLook.hairstyle,'Bun');
  assert.ok(outfits.includes(playerLook.outfit));
});
