import test from 'node:test';
import assert from 'node:assert/strict';
import {gap,gapTick,gapHint} from '../south/gap.js';
import {climb} from '../south/climb.js';
import {beginSpin,spinTick,cancelSpin} from '../south/spin.js';
import {start,tick,advice} from '../south/drive.js';
import {steerTo} from '../south/motor.js';
import {installPropulsion,queueNitro} from '../propulsion.js';

function flight(speed,x,{step=1/120,spin=false}={}){
  const r={state:'RACE',phase:'DRIVE',s:gap.entry-1,time:0,speed,x,vx:0,ramp:'landed',
    height:0,airborne:false,nitro:0,splits:Array(30).fill(1)};
  installPropulsion(r);
  let peak=0,air=0;
  while(r.s<3400&&r.time<25){
    const before=r.s;
    r.time+=step;r.s+=speed*step/climb.sample(before).scale;
    const event=gapTick(r,before,step);
    if(event==='wreck'){
      cancelSpin(r);break;
    }
    if(r.airborne){
      if(spin&&!air)assert.equal(beginSpin(r),true);
      air+=step;
    }
    spinTick(r,step);
    peak=Math.max(peak,r.height);
    if(r.gap==='cleared')break;
  }
  return {r,air,peak};
}

test('Breach • centre and left stay open independent of the summit ramp',()=>{
  for(const x of [0,-3.4,1.9]){
    const {r,air}=flight(22,x);
    assert.equal(r.gap,'bypass');assert.equal(air,0);assert.equal(r.x,x);
  }
  const r={s:3040,x:3.4,gap:'bypass'};
  assert.equal(gapTick(r,3039,1/120),'wreck');
  assert.equal(r.line,0);
});
test('Breach • threshold holds across swept landing ticks, even with an airborne spin',()=>{
  for(const step of [1/30,1/60,1/120,1/240]){
    const {r,air}=flight(gap.min,3.4,{step,spin:true});
    assert.equal(r.gap,'cleared');assert.equal(r.ramp,'landed');
    assert.equal(r.airborne,false);assert.equal(r.pitch,0);assert.equal(r.height,0);
    assert.ok(air>1);assert.equal(r.airSpins,1);assert.equal(r.nitro,42);
    const failed=flight(gap.min-.01,3.4,{step,spin:true}).r;
    assert.equal(failed.gap,'missed');assert.equal(failed.ramp,'missed');
    assert.ok(failed.s<gap.entry);assert.equal(failed.splits.length,29);
    assert.equal(failed.airborne,false);assert.equal(failed.nitro,0);
    assert.equal(failed.x,0);assert.equal(failed.spin,null);
  }
});
test('Breach • repeatable arc changes with launch speed and signage announces the minimum',()=>{
  const slower=flight(56,5),faster=flight(70,5);
  assert.deepEqual(faster,flight(70,5));
  assert.ok(faster.peak>slower.peak&&faster.air>slower.air&&faster.r.s>slower.r.s);
  const approach={s:2950,phase:'DRIVE',x:3.4,speed:45};
  assert.match(gapHint(approach),/198 KM/);
  assert.match(gapHint({...approach,x:0}),/DROITE/);
  assert.equal(gapHint({...approach,s:3210}),'');
});

test('Breach • complete Ascension with traffic, boost on approach and land an airborne rotation',()=>{
  const r=start({map:'climb'});
  let fired=false,spin=false;
  while(r.time<150&&r.state==='RACE'){
    if(r.s>=2925&&!r.gap)steerTo(r,3.4);
    if(r.s>=2980&&!fired){queueNitro(r,r.time*1000);fired=true}
    if(r.gap==='flight'&&!spin)spin=beginSpin(r);
    tick(r,!!advice(r)?.now);
  }
  assert.equal(r.state,'DONE');assert.equal(r.gap,'cleared');
  assert.equal(r.airSpins,1);assert.equal(r.wrecks,0);
});
