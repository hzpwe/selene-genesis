import test from 'node:test';
import assert from 'node:assert/strict';
import {account,arm,settle} from './live-paper.mjs';
const source={pool:'A',name:'TEST',created:60000};
const scan={source,ticket:'test',bars:[{t:240,price:1}]};
const signal={t:240,minutes:1,enter:true,count:3,mean:.01};
const start=()=>arm(account(),scan,signal,250000);
const follow={source,now:360000,bars:[{t:300,price:1},{t:360,price:1.2}]};
test('no entry on stale, unsigned, weak or late signal',()=>{
 for (const [s,m,t] of [[scan,signal,361000],[{...scan,ticket:''},signal,250000],[scan,{...signal,count:2},250000],[scan,{...signal,mean:-1},250000],[{...scan,bars:[{t:3600,price:1}]},{...signal,t:3600},360000]]) assert.equal(arm(account(),s,m,t).order,null);
});
test('pin pool, wait for forward close and settle once after fees',()=>{
 const b=start(); assert.equal(b.order.entry,300);
 assert.equal(settle(b,{...follow,source:{pool:'B'}},360000),b);
 const open=settle(b,follow,310000);assert.equal(open.cash,.95);
 assert.equal(arm(open,scan,signal,320000),open);
 const end=settle(open,follow,360000);
 assert.ok(Math.abs(end.cash-(.95+.05*1.2*.99*.99))<1e-10);
 assert.equal(end.trades.length,1);assert.equal(settle(end,follow,380000),end);
 assert.equal(arm(end,scan,signal,250000),end);
});
test('no invented fills on a gap or excessive price jump',()=>{
 assert.equal(settle(start(),{...follow,bars:[]},430000).order,null);
 assert.equal(settle(start(),{...follow,bars:[{t:300,price:1.06}]},360000).order,null);
 const pending=settle(start(),{...follow,bars:follow.bars.slice(0,1)},500000);
 assert.equal(pending.cash,.95);assert.equal(pending.trades.length,0);
});
