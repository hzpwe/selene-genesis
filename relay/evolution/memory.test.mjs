import test from 'node:test';
import assert from 'node:assert/strict';
import {generationRecord,verifyHistory} from './memory.mjs';
test('history links and detects mutation',()=>{const a=generationRecord({generation:0,datasetId:'fixture'}),b=generationRecord({generation:1,datasetId:'fixture',previous:a.id});assert.ok(verifyHistory([a,b]));assert.equal(verifyHistory([a,{...b,generation:2}]),false)});
