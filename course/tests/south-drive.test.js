import test from 'node:test';
import assert from 'node:assert/strict';
import {start,dt,contact,tick,readGarage,junction,choose,advice} from '../south/drive.js';
import {queueNitro,interruptGesture} from '../propulsion.js';
import {indicator} from '../nitro-hud.js';
import {createCareer} from '../career.js';

function powered(fuel,delay){
  const r=start({traffic:false});r.nitro=fuel;
  queueNitro(r,0);if(delay)queueNitro(r,delay);
  for(let i=0;i<80;i++)tick(r);
  return r;
}
test('South • four modes, graduated costs, impulse independent from reserve',()=>{
 const cars=[powered(70),powered(70,490),powered(70,145),powered(100,145)];
 assert.deepEqual(cars.map(r=>r.propulsion.mode),['standard','perfect','overdrive','collapse']);
 for(let i=1;i<4;i++)assert.ok(cars[i].speed>cars[i-1].speed);
 const [s,p,o,c]=cars;assert.ok(p.nitro>s.nitro&&s.nitro>o.nitro&&o.nitro>0);
 assert.equal(c.nitro,0);assert.equal(indicator(c).key,'collapse');
 while(c.boosting)tick(c);
 assert.ok(Math.abs(c.time-.145-1.85)<dt*2);assert.equal(c.nitro,0);
 const b=powered(100,145);tick(b,true);assert.equal(b.nitro,0);assert.ok(!b.boosting);
});
test('South • interrupted gestures, wrong time and rapid repeat never promote',()=>{
 const r=start();queueNitro(r,0);tick(r);interruptGesture(r);queueNitro(r,110);
 for(let i=0;i<20;i++)tick(r);
 assert.equal(r.propulsion.mode,'standard');
 assert.equal(powered(100,330).propulsion.mode,'standard');
 assert.equal(powered(100,40).propulsion.mode,'standard');
});
test('South • wall beats every mode, recovery stays on course and traffic advances',()=>{
 for(const r of [powered(70),powered(70,490),powered(70,145),powered(100,145)]){
  r.cars.push({s:r.s+12,x:0,speed:19,type:'truck'});
  const s=r.s,time=r.time;contact(r,12);assert.equal(r.phase,'WRECK');assert.ok(!r.boosting);
  while(r.phase==='WRECK')tick(r);
  assert.equal(r.phase,'RECOVER');
  while(r.phase==='RECOVER')tick(r);
  assert.ok(r.cars[0].s>s+30&&r.time>time+1&&r.speed<=20&&r.s===s);
  tick(r);assert.ok(r.s>s);assert.equal(r.wrecks,1);
 }
 const r=start();contact(r,2);assert.equal(r.phase,'DRIVE');assert.ok(r.speed>30);
});
test('South • immutable profile view including malformed storage',()=>{
 let data=null,writes=0;
 const storage={getItem:()=>data,setItem:(k,v)=>{writes++;data=v}};
 createCareer(storage);assert.equal(writes,1);
 for(const raw of [data,null,'{',JSON.stringify({model:'other'})]){
   data=raw;assert.deepEqual(readGarage(storage),{model:'gt',level:0});assert.equal(writes,1);
 }
});
test('South • all routes without boost, default unassisted hits both rails',()=>{
 for(const p of [[0,0],[1,0],[0,1],[1,1]])for(const manual of [false,true]){
   const r=start();
   while(r.state==='RACE'&&r.time<65){
     const i=junction(r);if(i>=0)choose(r,p[i]);
     tick(r,manual&&advice(r)?.now);
   }
   assert.deepEqual(r.picks,p);assert.equal(r.state,'DONE');assert.equal(r.exits.length,2);
   assert.equal(r.wrecks,manual?0:2-p[0]-p[1]);assert.equal(r.nitroSerial,0);
 }
});

import {createSplits} from '../south/timing.js';
test('South • identical route comparison never imports a different car or fork',()=>{
 const records=createSplits(),r=start();
 assert.throws(()=>records.finish(r));
 while(r.state==='RACE')tick(r);
 assert.equal(records.finish(r),null);assert.equal(r.splits.length,21);
 assert.equal(records.gap(r),0);r.time+=1;assert.equal(records.finish(r),1);
 r.picks[1]=1;assert.equal(records.gap(r),null);
});
test('South • fresh air, dirty overtakes and separated decks pay nothing',()=>{
 const r=start({traffic:false,passiveRate:0});
 r.nitro=0;r.s=650;r.picks[0]=0;
 r.cars.push({type:'truck',x:0,s:670,speed:14,picks:[1,0]});
 for(let i=0;i<200;i++)tick(r,true);
 assert.equal(r.nitro,0);assert.equal(r.hitSerial,0);
 const a=start({traffic:false,passiveRate:0});a.nitro=0;
 a.cars.push({type:'truck',x:0,s:41,speed:26});
 for(let i=0;i<240;i++)tick(a);
 assert.equal(a.nitro,9);
 for(let i=0;i<240;i++)tick(a);
 assert.equal(a.passes,0);assert.equal(a.nitro,9);
});
test('South • clean drift earns once on release and cannot farm the straight',()=>{
 const r=start({passiveRate:0,traffic:false});r.nitro=0;
 let held=false;
 while(r.s<710){
   const a=advice(r);
   if(a.now&&a.gap>0)held=true;
   if(a.gap< -38||a.gap>200)held=false;
   tick(r,held);
 }
 assert.equal(r.exits.length,1);assert.ok(r.nitro>=10&&r.nitro<=24);
 const reserve=r.nitro;
 for(let i=0;i<60;i++)tick(r,true);
 assert.equal(r.nitro,reserve);assert.equal(r.drifting,false);
});

test('South • manual ramp, aerial obstacle and missed launch never skip a split',()=>{
 for(const mode of ['road','boost','slow']){
  const r=start();let fired=false,peak=0,misses=0;
  while(r.time<65&&r.state==='RACE'){
    if(r.s>=1640&&r.s<1700&&mode!=='road')choose(r,0);
    if(mode==='boost'&&r.s>=1760&&!fired){queueNitro(r,r.time*1000);fired=true}
    const was=r.phase;
    tick(r,!!advice(r)?.now);
    if(r.phase==='WRECK'&&was!=='WRECK')misses++;
    peak=Math.max(peak,r.height);
  }
  assert.equal(r.state,'DONE');assert.equal(r.splits.length,21);
  assert.equal(misses,mode==='slow'?1:0);
  assert.equal(r.ramp,mode==='boost'?'landed':mode==='slow'?'missed':'ground');
  assert.equal(peak>4,mode==='boost');assert.equal(r.height,0);
 }
});

test('South • patrol cannot jump between decks after choosing an exit',()=>{
 const r=start(),cop=r.cops[0];r.s=240;cop.s=324;
 choose(r,1);tick(r);assert.equal(cop.picks[0],1);
 choose(r,0);assert.equal(r.picks[0],0);
 while(r.s<670)tick(r,!!advice(r)?.now);
 assert.equal(cop.picks[0],1);assert.equal(r.hitSerial,0);
});
