import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore,income,advance,isVisible,quote,buy,price,tradeYield,convert,offlineLimit} from './economy.mjs';

test('Fresh cash earns $1/sec; buying a shared prerequisite reveals both branches',()=>{
  const s=fresh(0);
  assert.deepEqual(income(s),[1,0,0,0,0]);
  assert.deepEqual(s.levels[0].map((_,j)=>isVisible(s,0,j)),[true,true,false,false,false,false]);
  s.balances[0]=100;
  assert.equal(buy(s,0,2),0);
  s.balances[0]=0;advance(s,12000);
  assert.equal(buy(s,0,1),1);
  assert.deepEqual(s.levels[0].map((_,j)=>isVisible(s,0,j)),[true,true,true,true,false,false]);
  assert.equal(income(s)[0],3);
  assert.equal(isVisible(s,1,0),true);
  assert.equal(isVisible(s,1,1),false);
});

test('buy one updates price; buy max charges the sum and respects the cap',()=>{
  const s=fresh(0);s.balances[0]=54;
  assert.deepEqual(quote(s,0,1),{level:0,max:5,next:12,quantity:2,total:31});
  assert.equal(buy(s,0,1),1);
  assert.deepEqual(quote(s,0,1),{level:1,max:5,next:19,quantity:1,total:19});
  assert.equal(buy(s,0,1,true),1);
  assert.equal(s.balances[0],23);
  s.balances[0]=1000;const expected=[2,3,4].reduce((sum,l)=>sum+price(0,1,l),0);
  assert.equal(buy(s,0,1,true),3);
  assert.equal(s.balances[0],1000-expected);
  assert.deepEqual(quote(s,0,1),{level:5,max:5,next:null,quantity:0,total:0});
  assert.equal(buy(s,0,1,true),0);
  assert.equal(income(s)[0],11);
});

test('exchange batches whole blocks, clears only its source, and hides the reset branches',()=>{
  const s=fresh(0);s.balances[0]=9999.99;
  assert.equal(convert(s,0),0);
  s.balances[0]=20125;assert.equal(buy(s,0,1),1);assert.equal(tradeYield(s,0),2);assert.equal(convert(s,0),2);
  assert.equal(s.tier,1);assert.deepEqual(s.balances,[0,2,0,0,0]);assert.deepEqual(s.levels[0],[0,0,0,0,0,0]);
  assert.equal(isVisible(s,0,2),false);assert.equal(income(s)[0],1.5);assert.equal(buy(s,1,1),1);assert.equal(income(s)[1],.3);
  s.balances[0]=765;assert.equal(buy(s,0,1),1);s.balances[1]=100;assert.equal(convert(s,1),1);
  assert.equal(s.levels[0][1],1);assert.equal(s.levels[1][1],0);assert.equal(income(s)[0],5.625);
  s.balances[2]=50;assert.equal(convert(s,2),1);s.balances[3]=30;assert.equal(convert(s,3),1);assert.equal(s.tier,4);
  assert.equal(buy(s,4,1),1);assert.equal(income(s)[4],.1);assert.equal(convert(s,4),0);
});

test('old saves migrate; invalid levels are filtered and offline earnings are capped',()=>{
  const s=restore({tier:1,balances:[10,3,100],bought:[[1,3,5],[1,4]],stamp:0},100);
  assert.deepEqual(s.levels.slice(0,2),[[0,1,0,1,0,0],[0,1,0,0,0,0]]);
  assert.equal(advance(s,1000*(offlineLimit+3600)),offlineLimit);
  assert.equal(s.balances[0],10+15*offlineLimit);
  assert.deepEqual(restore({tier:0,bought:[[2,4]]},100).levels[0],[0,1,1,0,1,0]);
  const current=restore({tier:0,levels:[[0,9,2,0,0,3]],stamp:0},100);
  assert.deepEqual(current.levels[0],[0,5,2,0,0,0]);
});
