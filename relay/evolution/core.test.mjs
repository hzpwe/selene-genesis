import test from 'node:test';
import assert from 'node:assert/strict';
import {genome,seeded,offspring,evaluate,generation,bounds} from './core.mjs';
test('bounds and deterministic mutation',()=>{const a=genome({stop:99}),b=genome({stop:-1});assert.equal(a.stop,.01);assert.equal(b.stop,.001);assert.deepEqual(offspring(a,b,seeded(42)),offspring(a,b,seeded(42)));});
test('insufficient data cannot produce a winner',()=>{assert.equal(evaluate(genome(),[]).score,null);assert.equal(generation([genome()],[]).status,'insufficient-data');});
test('costs reduce simulated returns',()=>{const e=Array.from({length:20},()=>({flow:1,path:[{t:0,price:1},{t:60,price:1.2}]}));assert.ok(evaluate(genome(),e,{cost:.02}).return<evaluate(genome(),e,{cost:0}).return);});
