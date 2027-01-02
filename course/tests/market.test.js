import test from 'node:test';
import assert from 'node:assert/strict';
import {market} from '../south/market.js';
import {start} from '../south/drive.js';

function local(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
}

test('Market • one UTC pack, no reset for missed days, no claim after clock reversal',()=>{
  let day=3;
  const store=local(),load=()=>market(undefined,store,()=>day*86400000);
  const a=load(),b=load();
  assert.ok(a.act(0,'daily'));
  assert.equal(b.act(0,'daily'),false);
  assert.equal(load().act(0,'daily'),false);
  day=15;assert.ok(load().act(0,'daily'));
  day=9;assert.equal(load().act(0,'daily'),false);
  assert.deepEqual(load().data.fleet.map(c=>c.cards),[8,4,2,2]);
});

test('Market • independent engine changes reach the car, first star requires four upgrades',()=>{
  const shop=market(undefined,local());
  const race=()=>start({...shop.car(),map:'climb'}).drive;
  for(const [j,key] of ['acceleration','speed','steering','boostSpeed'].entries()){
    const before=race();
    assert.equal(shop.data.fleet[0].stars,0);
    assert.ok(shop.act(0,j));assert.ok(race()[key]>before[key]);
    assert.notEqual(before.level,race().level);
  }
  assert.equal(shop.data.fleet[0].stars,1);
  assert.ok(!shop.act(0,'star'));
});

test('Market • Minuit XII requires 25 cards at unlock, 25 for second star and 50 for third',()=>{
  let day=0;
  const shop=market(undefined,local(),()=>day*86400000);
  const packs=n=>{for(let i=0;i<n;i++){day+=3;assert.ok(shop.act(0,'daily'))}};
  packs(24);assert.ok(!shop.act(3,'unlock'));assert.ok(!shop.act(3,'equip'));
  packs(1);assert.ok(shop.act(3,'unlock'));assert.ok(shop.act(3,'equip'));
  assert.equal(shop.car().name,'Minuit XII');
  assert.equal(shop.data.fleet[3].cards,0);
  for(let i=0;i<80;i++)shop.finish({state:'DONE'});
  for(let j=0;j<4;j++)assert.ok(shop.act(3,j));
  packs(24);assert.ok(!shop.act(3,'star'));
  packs(1);assert.ok(shop.act(3,'star'));
  for(let j=0;j<4;j++)assert.ok(shop.act(3,j));
  packs(49);assert.ok(!shop.act(3,'star'));
  packs(1);assert.ok(shop.act(3,'star'));assert.equal(shop.data.fleet[3].stars,3);
  assert.ok(!shop.act(3,'star'));
});

test('Market • receipt paid once with capped clean, jump, visa, spin and perfect bonuses',()=>{
  const shop=market(undefined,local());
  const r={state:'RACE',hitSerial:0,gap:'cleared',spins:500,perfects:500,seals:500};
  assert.equal(shop.finish(r),'');
  r.state='DONE';assert.equal(shop.finish(r),'+505 FL$');
  assert.equal(shop.finish(r),'');
  assert.equal(shop.data.cash,1005);
});

test('Market • legacy profile stays intact and broken saves are not overwritten',()=>{
  const store={getItem:()=>'{',setItem(){throw Error('invalid overwrite')}};
  const shop=market({model:'civil',level:1},store);
  assert.equal(shop.car().model,'civil');assert.equal(shop.car().level,1);
  assert.ok(shop.act(1,'equip'));
  const full=market(undefined,{getItem:()=>null,setItem(){throw Error('full')}});
  assert.equal(full.act(0,'buy'),false);assert.equal(full.data.cash,500);
});
