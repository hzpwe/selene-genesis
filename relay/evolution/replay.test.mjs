import test from 'node:test';
import assert from 'node:assert/strict';
import {splitEpisodes,arena} from './replay.mjs';
import {genome} from './core.mjs';
const episodes=Array.from({length:120},(_,i)=>({start:i*100,flow:.95,path:[{t:0,price:1},{t:60,price:1.2}]}));
test('chronological split',()=>{const s=splitEpisodes(episodes);assert.equal(s.train.length,72);assert.equal(s.test.length,24);assert.ok(s.validation.at(-1).start<s.test[0].start)});
test('reject overlap',()=>assert.throws(()=>splitEpisodes([episodes[0],episodes[0]])));
test('arena never promotes',()=>{const a=arena([genome()],episodes);assert.equal(a.promotion,false);assert.equal(a.testCount,24)});
test('insufficient sample',()=>assert.equal(arena([genome()],episodes.slice(0,10)).status,'insufficient-data'));
