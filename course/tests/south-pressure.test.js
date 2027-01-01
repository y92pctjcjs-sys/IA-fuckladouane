import test from 'node:test';
import assert from 'node:assert/strict';
import {start,choose,tick,advice,dt} from '../south/drive.js';
import {controls} from '../south/controls.js';
import {queueNitro,boostTick} from '../propulsion.js';
import {indicator} from '../nitro-hud.js';

function attempt(action){
  const r=start();
  let signal,checking=0;
  while(r.state==='RACE'&&r.time<65){
    if(r.inspection.phase==='reading'){
      signal??=r.time;
      if(r.time-signal>=.35&&action){
        action(r);action=null;
      }
    }
    tick(r,!!advice(r)?.now);
    if(r.inspection.phase==='checking')checking+=dt;
  }
  assert.equal(r.state,'DONE');assert.ok(signal>0);
  return {r,checking};
}
test('An announced inspection costs real time, with lane and throttle escapes',()=>{
  const base=attempt(null),left=attempt(r=>choose(r,0)),boost=attempt(r=>queueNitro(r,r.time*1000));
  assert.equal(base.r.inspection.stops,1);
  assert.ok(Math.abs(base.checking-1.2)<.01);
  for(const {r,checking} of [left,boost]){
    assert.equal(checking,0);assert.equal(r.inspection.phase,'evaded');
    assert.equal(r.inspection.stops,0);assert.ok(r.time<base.r.time);
    assert.equal(r.wrecks,0);
  }
  assert.equal(left.r.nitroSerial,0);
});
test('Police cannot tag a vehicle on a different fork',()=>{
  const r=start();r.picks=[0,0];r.s=1320;
  r.cops[0].s=1315;r.cops[0].picks=[0,1];
  while(r.s<1700)tick(r,!!advice(r)?.now);
  assert.equal(r.inspection.phase,'clear');assert.equal(r.inspection.stops,0);
});
test('A single overlap at a physical split cannot generate repeated hits',()=>{
  const r=start({traffic:false});r.s=1350;r.picks=[0,0];r.speed=48;
  r.cars.push({type:'truck',x:-3.6,s:1350,speed:45,picks:[0,1]});
  for(let n=0;n<80;n++)tick(r);
  assert.equal(r.hitSerial,1);assert.ok(r.speed>40);
});
test('Two thumbs • second tap and HUD use press time, not brake release time',()=>{
  for(const [delta,mode] of [[145,'collapse'],[500,'perfect'],[810,'standard']]){
    const r=start(),keys=controls();r.drifting=true;r.earned=14;
    keys.set(1,true,1);keys.tap(20);keys.set(1,false,120);keys.tap(20+delta);
    for(let n=1;n<=110;n++){
      const now=n*dt*1000,brake=keys.sample(r,now);
      boostTick(r,dt,{brake},now);
      if(n===54&&delta>420)assert.equal(indicator(r).key,'window');
    }
    assert.equal(r.propulsion.mode,mode);
  }
});
