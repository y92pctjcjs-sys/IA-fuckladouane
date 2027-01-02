import {cutBoost,interruptGesture,recharge} from '../propulsion.js';

// Rotation is a brake gesture, independent of the ordinary cornering reward.
// Do not alter the launch velocity on the rail or in flight.
export function beginSpin(r){
  if(r.state!=='RACE'||r.phase!=='DRIVE'||r.speed<20||r.spin||r.time<r.spinReady)return false;
  cutBoost(r);interruptGesture(r);
  const direction=Math.sign(r.vx)||Math.sign(r.yaw)||Math.sign(r.lane)||1;
  r.spin={direction,progress:0,angle:0,air:r.airborne,flight:0,loss:r.speed*.055};
  r.spinReady=r.time+3.6;
  return true;
}
export function cancelSpin(r){
  if(r.spin)r.spin=null;
}
export function spinTick(r,dt){
  const spin=r.spin;
  if(!spin)return;
  if(r.phase!=='DRIVE'||r.state!=='RACE')return cancelSpin(r);
  if(r.airborne){spin.air=true;spin.flight+=dt}
  // Carry momentum through the broadside, then straighten the wheels.
  const prev=spin.progress;
  const u=spin.progress=Math.min(1,prev+dt/.8);
  spin.angle=spin.direction*2*Math.PI*(u-Math.sin(u*2*Math.PI)*.52/(2*Math.PI));
  if(!r.airborne&&r.ramp!=='climb')r.speed=Math.max(12,r.speed-(u-prev)*spin.loss);
  // A full rotation above the barrier only pays out after landing.
  if(u<1-1e-8||r.airborne||r.ramp==='climb')return;
  r.lastAirSpin=spin.flight>=.30;
  r.spins=(r.spins??0)+1;
  if(r.lastAirSpin)r.airSpins=(r.airSpins??0)+1;
  const before=r.nitro;
  recharge(r,42);
  r.spinGain=r.nitro-before;r.spinAt=r.time;
  r.spin=null;
}
