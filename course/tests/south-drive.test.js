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
