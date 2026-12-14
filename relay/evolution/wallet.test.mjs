import test from 'node:test';
import assert from 'node:assert/strict';
import {walletPrior,initialPopulation} from './wallet.mjs';
import {genome} from './core.mjs';
test('sparse wallet falls back to baseline',()=>assert.deepEqual(walletPrior({ok:true,closed:3}).genome,genome()));
test('wallet evidence influences bounded prior',()=>{const p=walletPrior({ok:true,closed:100,holdMin:{med:1},winX:{firstSellX:1.2}});assert.ok(p.genome.maxHold<genome().maxHold);assert.equal(p.observed.length,2)});
test('population is deterministic',()=>assert.deepEqual(initialPopulation(null),initialPopulation(null)));
