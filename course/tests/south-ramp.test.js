import test from 'node:test';
import assert from 'node:assert/strict';
import {rampTick,rampHeight} from '../south/ramp.js';

function run(speed,lane=-1,x=lane*3.4,hz=120,braking=false){
  const r={s:1839,speed,lane,x,vx:0};
  let peak=0,clearance=0;
  for(let n=0;n<20*hz&&r.s<2060;n++){
    const prev=r.s;
    if(braking&&r.airborne)r.speed=Math.max(12,r.speed-27/hz);
    r.s+=r.speed/hz;
    const outcome=rampTick(r,prev,1/hz);
    assert.ok(r.height>=0&&Number.isFinite(r.pitch));
    peak=Math.max(peak,r.height);
    if(prev<1935&&r.s>=1935)clearance=r.height;
    if(outcome||r.ramp==='landed')return {r,outcome,peak,clearance};
  }
  return {r,peak,clearance};
}
test('Rampe • seuil inclus, sortie balistique puis réception avant le dernier panneau',()=>{
  assert.equal(rampHeight(1840),0);
  assert.equal(rampHeight(1890),3.5);
  for(const speed of [52,60,68,85,87]){
    for(const hz of [30,60,120,144]){
      const {r,peak,clearance}=run(speed,-1,-2,hz);
      assert.equal(r.ramp,'landed');
      assert.ok(r.s>1935&&r.s<2060);
      assert.ok(peak>4.8&&clearance>=2.6);
      assert.equal(r.x,-3.4);assert.equal(r.pitch,0);
      assert.equal(r.height,0);assert.equal(r.airborne,false);
    }
  }
});
test('Rampe • deux voies libres, engagement volontaire uniquement',()=>{
  for(const lane of [0,1]){
    const {r,peak}=run(48,lane);
    assert.equal(r.ramp,'ground');assert.equal(peak,0);
  }
  assert.equal(run(70,-1,-1.8).peak,0);
  assert.equal(run(70,0,-3.4).peak,0);
  assert.equal(run(70,0,-3.4).outcome,'wreck');
});
test('Rampe • vitesse insuffisante ou perte de hauteur, reprise sans boucle',()=>{
  for(const {r,outcome} of [run(51.99),run(52,-1,-3.4,120,true)]){
    assert.equal(outcome,'wreck');
    assert.equal(r.s,1840);assert.equal(r.x,0);assert.equal(r.lane,0);
    assert.equal(r.airborne,false);assert.equal(r.height,0);
    while(r.s<2100){
      const prev=r.s;r.s+=.4;
      assert.equal(rampTick(r,prev,1/120),undefined);
    }
    assert.equal(r.ramp,'missed');
  }
});
