import test from 'node:test';
import assert from 'node:assert/strict';
import {fresh,restore,income,advance,upgradeState,buy,tradeYield,convert,offlineLimit} from './economy.mjs';

test('Cash starts at exactly $1/sec and cash upgrades have costs and prerequisites',()=>{
  const state=fresh(0);
  assert.deepEqual(income(state),[1,0,0,0,0]);
  assert.equal(upgradeState(state,0,1),'saving');
  assert.equal(upgradeState(state,0,3),'locked');
  assert.equal(upgradeState(state,1,1),'undiscovered');
  advance(state,12000);
  assert.equal(state.balances[0],12);
  assert.equal(buy(state,0,3),false);
  assert.equal(buy(state,0,1),true);
  assert.equal(buy(state,0,1),false);
  assert.equal(state.balances[0],0);
  assert.equal(income(state)[0],3);
  advance(state,32000);
  assert.equal(state.balances[0],60);
  assert.equal(buy(state,0,3),true);
  assert.equal(income(state)[0],10);
});

test('exchange needs a whole threshold, batches whole blocks, and only resets its source',()=>{
  const state=fresh(0);
  state.balances[0]=9999.99;
  assert.equal(convert(state,0),0);
  assert.equal(state.balances[0],9999.99);
  state.balances[0]=20125;
  assert.equal(buy(state,0,1),true);
  assert.equal(tradeYield(state,0),2);
  assert.equal(convert(state,0),2);
  assert.equal(state.tier,1);
  assert.deepEqual(state.balances,[0,2,0,0,0]);
  assert.deepEqual(state.bought[0],[]);
  assert.equal(income(state)[0],1.5);
  assert.equal(buy(state,1,1),true);
  assert.equal(income(state)[1],.3);
  state.balances[0]=765;
  state.bought[0]=[1];
  state.balances[1]=100;
  assert.equal(convert(state,1),1);
  assert.deepEqual(state.balances,[765,0,1,0,0]);
  assert.deepEqual(state.bought[0],[1]);
  assert.deepEqual(state.bought[1],[]);
  assert.equal(income(state)[0],5.625);
});

test('emerald, diamond and amethyst have their own production, boosts and exchange rules',()=>{
  const state=fresh(0);
  state.balances[0]=10000;convert(state,0);
  state.balances[1]=100;convert(state,1);
  assert.equal(buy(state,2,1),true);
  assert.equal(income(state)[2],.2);
  state.balances[2]=50;assert.equal(convert(state,2),1);
  assert.equal(buy(state,3,1),true);
  assert.equal(income(state)[3],.15);
  state.balances[3]=30;assert.equal(convert(state,3),1);
  assert.equal(state.tier,4);
  assert.equal(buy(state,4,1),true);
  state.balances[4]=2;
  assert.equal(buy(state,4,2),true);
  assert.equal(income(state)[0],5.625);
  assert.equal(income(state)[4],.1);
  assert.equal(convert(state,4),0);
});

test('persisted saves restore valid progress and cap offline earnings',()=>{
  const state=restore({tier:1,balances:[10,3,100],bought:[[1,3,5],[1,4]],stamp:0},100);
  assert.deepEqual(state.balances,[10,3,0,0,0]);
  assert.deepEqual(state.bought,[[1,3],[1],[],[],[]]);
  assert.equal(advance(state,1000*(offlineLimit+3600)),offlineLimit);
  assert.equal(state.balances[0],10+15*offlineLimit);
  assert.equal(state.balances[1],3+.3*offlineLimit);
  assert.deepEqual(restore({tier:99},100),fresh(100));
});
