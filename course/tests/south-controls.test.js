import test from 'node:test';
import assert from 'node:assert/strict';
import {controls} from '../south/controls.js';
import {start,advice,tick,dt} from '../south/drive.js';

test('Short braking events survive between frames and ownership is independent',()=>{
  const keys=controls(),r=start();
  keys.set(1,true,1);keys.set(1,false,6);
  assert.equal(keys.sample(r,8),true);
  assert.equal(keys.sample(r,16),false);
  keys.set(1,true,18);keys.set(2,true,19);keys.set(2,false,20,true);
  assert.equal(keys.sample(r,25),true);assert.ok(keys.braking);
  keys.reset(r);assert.equal(keys.sample(r,35),false);
});

test('Two thumbs • tolerate short overlap on earned drift only',()=>{
  for(const [lead,cancel,earned,allowed] of [[85,false,16,true],[120,false,16,true],[121,false,16,false],[65,true,16,false],[50,false,0,false]]){
    const keys=controls(),r=start();
    r.earned=earned;r.drifting=!!earned;
    keys.set(1,true,0);keys.tap(80);keys.set(1,false,80+lead,cancel);
    keys.sample(r,100);
    assert.equal(r.propulsion.edges.length,0);
    keys.sample(r,250);assert.equal(r.propulsion.edges.length,Number(allowed));
  }
});
test('Interrupted brake and queued boost cannot leak on resume',()=>{
 const keys=controls(),r=start();
 keys.set('key',true,1);keys.tap(6);keys.reset(r);
 assert.equal(keys.sample(r,25),false);assert.equal(r.propulsion.edges.length,0);
});

function trial(index,delay){
 const r=start({traffic:false,passiveRate:0});
 r.s=index?1305:420;r.speed=48;r.nitro=0;r.picks=[0,0];if(index)r.exits.push({});
 let onset,release;
 while(r.time<15&&r.exits.length===index){
   const a=advice(r);
   if(a?.now)onset??=r.time;
   if(r.drifting&&a?.gap< -28)release??=r.time;
   tick(r,r.time>=onset+delay&&!(r.time>=release+.17));
 }
 return r;
}
test('Both bends reward precise release over a one-second delayed response',()=>{
 for(const index of [0,1]){
  const early=trial(index,.24),late=trial(index,1);
  assert.equal(early.hitSerial,0);assert.ok(early.exits[index].precise);
  assert.ok(!late.exits[index].precise);
  assert.ok(early.nitro>late.nitro&&early.speed>late.speed);
  assert.ok(early.exitPush>0);
 }
});
test('Timed brake and double boost give identical fixed ticks at variable render rates',()=>{
 function race(pattern){
   const r=start({traffic:false}),keys=controls();
   const events=[[9,'key',true],[42,'key',false],[133],[313],[788,'key',true],[967,'key',false]];
   let now=0,t=0,f=0;
   while(t<300){
     now+=pattern[f++%pattern.length];
     while(events.length&&events[0][0]<=now){
       const [at,id,on]=events.shift();if(id)keys.set(id,on,at);else keys.tap(at);
     }
     while(t<300&&(t+1)*dt*1000<=now){
       const stamp=++t*dt*1000;tick(r,keys.sample(r,stamp),stamp);
     }
   }
   return [r.speed,r.s,r.nitro,r.collapses,r.boosting];
 }
 const expected=race([1000/120]);assert.equal(expected[3],1);assert.equal(expected[4],false);
 for(const pattern of [[1000/30],[1000/60],[1000/144],[13,72,5,121]])assert.deepEqual(race(pattern),expected);
});
