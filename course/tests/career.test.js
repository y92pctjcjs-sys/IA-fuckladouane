import test from 'node:test';
import assert from 'node:assert/strict';
import {createCareer,CAREER_KEY,recordKey,reward} from '../career.js';
import {createRace,configureRace,start,step,FIXED_DT} from '../simulation.js';
import {driver} from '../tools/driver.mjs';

function local(){
  const map=new Map([['fld.course.v4','old bytes']]);
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
function run(session,seed=1){
  const r=configureRace(createRace(()=> 'escape',seed),session);
  start(r);
  for(let i=0;i<420/FIXED_DT&&!r.result;i++)step(r,FIXED_DT,driver(r));
  assert.ok(r.result?.won);
  return r.result;
}
test('real 13 km finish funds a purchase once, stale tabs, ownership, tuning, paint, history and records',async()=>{
  const storage=local(),a=createCareer(storage),b=createCareer(storage),uid=a.data.id;
  assert.equal((await a.rename('<script>')).ok,false);
  assert.ok((await a.rename('Zoé-78')).ok);
  for(const [action,car] of [['buy','civil'],['equip','civil'],['upgrade','civil'],['buy','prototype'],['equip','__proto__']])
    assert.equal((await b.act(action,car)).ok,false);
  const {session}=await a.begin(),r=run(session);
  assert.equal((await a.finish(session.id,{...r,score:r.score+10000})).ok,false);
  const results=await Promise.all([a.finish(session.id,r),b.finish(session.id,r)]);
  assert.equal(results.filter(x=>x.ok).length,1);
  const buys=await Promise.all([a.act('buy','civil'),b.act('buy','civil')]);
  assert.equal(buys.filter(x=>x.ok).length,1);
  assert.equal(b.refresh().balance,reward(r).total-1200);
  assert.equal(b.data.rare,1);assert.equal(b.data.model,'civil');
  const next=await b.begin(),second=run(next.session);
  assert.ok((await b.finish(next.session.id,second)).ok);
  for(const action of ['upgrade','paint']){
    assert.ok((await a.act(action,'civil')).ok);
    assert.equal((await b.act(action,'civil')).ok,false);
  }
  const reloaded=createCareer(storage),p=reloaded.data;
  assert.equal(p.id,uid);assert.equal(p.username,'Zoé-78');
  assert.equal(p.balance,reward(r).total+reward(second).total-2200);
  assert.equal(p.rare,2);assert.equal(p.cars.civil.level,1);
  assert.ok(p.cars.civil.paint);assert.ok(p.cars.gt.metres>=12999);
  assert.equal(p.records[recordKey(session)].score,r.score);
  assert.equal(p.records[recordKey(next.session)].time,second.time);
  assert.equal(p.records[recordKey((await reloaded.begin()).session)],undefined);
  assert.equal((await reloaded.finish(session.id,r)).ok,false);
  assert.equal(storage.getItem('fld.course.v4'),'old bytes');
  assert.ok((await reloaded.act('toggle','civil')).ok);
  assert.equal(reloaded.data.cars.civil.paint,false);
});
test('blocked, malformed or full storage never silently overwrites a profile',async()=>{
  const storage=local();storage.setItem(CAREER_KEY,'bad');
  const c=createCareer(storage);
  assert.equal(c.persistent,false);assert.ok((await c.begin()).ok);
  assert.equal(storage.getItem(CAREER_KEY),'bad');
  const good=local(),d=createCareer(good);
  good.setItem=()=>{throw Error('quota');};
  assert.equal((await d.rename('Volant')).ok,false);
  assert.equal(d.data.username,'Invité');
  assert.equal(createCareer(null).persistent,false);
});
test('a ticket is spent once, even after 24 newer entries, and a first loss without progress pays nothing',async()=>{
  const career=createCareer(local()),first=(await career.begin()).session;
  const r=configureRace(createRace(),first);start(r);r.health=0;
  for(let i=0;i<500&&!r.result;i++)step(r,FIXED_DT,{steer:0});
  assert.equal(r.result.won,false);
  for(let i=0;i<26;i++){
    const s=i?(await career.begin()).session:first;
    assert.ok((await career.finish(s.id,r.result)).ok);
  }
  assert.equal(career.data.history.length,24);
  assert.equal(career.data.balance,0);
  assert.equal((await career.finish(first.id,r.result)).ok,false);
});
