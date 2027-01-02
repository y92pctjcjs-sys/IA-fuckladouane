import test from 'node:test';
import assert from 'node:assert/strict';
import {controls} from '../south/controls.js';
import {start,dt,tick,contact} from '../south/drive.js';

function setup(){
  const r=start({traffic:false,passiveRate:0});
  r.speed=50;r.nitro=0;
  return r;
}
function combo(r,delay=160,hold=50,cancel=false){
  const k=controls(),ms=r.time*1000;
  const edges=[[1,true,ms],[1,false,ms+hold,cancel],
    [1,false,ms+hold,true], // lostpointercapture after pointerup
    [2,true,ms+delay],[2,false,ms+delay+44]];
  for(const e of edges.sort((a,b)=>a[2]-b[2]))k.set(...e);
  return k;
}
function roll(r,k,n){
  for(let i=0;i<n;i++){
    const t=(r.time+dt)*1000;
    tick(r,k.sample(r,t),t);
  }
}
test('360 • short double brake costs speed, pays once, then cools down',()=>{
  const r=setup(),k=combo(r);
  roll(r,k,70);
  assert.ok(r.spin.angle>Math.PI&&r.spin.angle<2*Math.PI);
  assert.equal(r.nitro,0);
  roll(r,k,46);
  assert.equal(r.spins,1);
  assert.equal(r.spinGain,42);assert.equal(r.nitro,42);
  assert.ok(r.speed>39&&r.speed<50);
  roll(r,combo(r),140);assert.equal(r.spins,1);
  roll(r,k,240);
  roll(r,combo(r),140);assert.equal(r.spins,2);assert.equal(r.nitro,84);
});
test('360 • the double window excludes bounce, hold, overlap and cancellation',()=>{
  for(const [gap,duration,cancel,ok] of [[64,30,false,false],[65,30,false,true],[260,45,false,true],[261,45,false,false],[175,158,false,false],[100,130,false,false],[190,64,true,false]]){
    const r=setup();roll(r,combo(r,gap,duration,cancel),150);
    assert.equal(!!r.spins,ok,String(gap));
  }
  const r=setup(),k=combo(r);
  roll(r,k,12);k.reset(r);k.set(2,true,160);k.set(2,false,180);
  roll(r,k,135);assert.equal(r.nitro,0);
});
test('360 • no reward through a collision or after a wreck, no tank overflow',()=>{
  for(const impact of [2,8,14]){
    const r=setup(),k=combo(r);
    roll(r,k,74);contact(r,impact);
    roll(r,k,160);assert.ok(!r.spins);assert.equal(r.nitro,0);
  }
  const r=setup();r.nitro=87;
  roll(r,combo(r),135);assert.equal(r.nitro,100);assert.equal(r.spinGain,13);
});
test('360 • ballistic trajectory preserved, award held until safe landing',()=>{
  const r=setup();
  Object.assign(r,{s:1889.7,ramp:'climb',rampSelected:true,x:-3.4,lane:-1,speed:57,picks:[0,0],exits:[{},{}]});
  tick(r);assert.ok(r.airborne);
  const control=structuredClone({...r,route:null});control.route=r.route;
  const k=combo(r,105);
  for(let n=0;n<260&&r.airborne;n++){
    assert.equal(r.nitro,0);
    tick(control);roll(r,k,1);
    assert.equal(r.s,control.s);assert.equal(r.height,control.height);
  }
  assert.equal(r.ramp,'landed');assert.equal(r.airSpins,1);
  assert.equal(r.nitro-control.nitro,42);
});
