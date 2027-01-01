import test from 'node:test';
import assert from 'node:assert/strict';
import {configureRace,createRace,step,FIXED_DT,hit,overlaps} from '../simulation.js';
import {sweptContact,startMotion,resolveContacts} from '../contacts.js';
import {SHORTCUT} from '../route-options.js';

function setup(){
  const r=configureRace(createRace());
  return Object.assign(r,{state:'RACE',s:250,speed:45,cops:[],obstacles:[],traffic:[]});
}
test('sweep needs overlap on both axes at the same instant, in either direction',()=>{
  assert.equal(sweptContact(-10,0,10,0,3,1),true);
  assert.equal(sweptContact(10,0,-10,0,3,1),true);
  assert.equal(sweptContact(-10,0,10,12,3,1),false);
  assert.equal(sweptContact(-10,1,10,1,3,1),false);
  assert.equal(sweptContact(0,-2,0,2,3,1),true);
});
test('parallel brush is free and prolonged contact cannot hit on invulnerability expiry',()=>{
  const r=setup(),c={id:'c1',type:'cop',x:.5,s:r.s,speed:44,active:true};
  r.cops=[c];
  function check(){startMotion(r);resolveContacts(r,FIXED_DT,hit,overlaps);}
  check();assert.equal(r.health,100);assert.equal(r.hitSerial,0);
  c.speed=10;check();assert.equal(r.hitSerial,0);
  c.x=6;check();c.x=0;check();assert.equal(r.hitSerial,1);
  r.invulnerable=0;check();assert.equal(r.hitSerial,1);
  c.s-=30;check();c.s=r.s;r.invulnerable=.5;check();
  r.invulnerable=0;check();assert.equal(r.hitSerial,1);
});
test('branch and distant respawn do not create phantom impacts',()=>{
  const r=setup(),t={id:'t0',type:'traffic',s:r.s-111,x:0,speed:25,cruiseSpeed:25};
  r.traffic=[t];step(r,FIXED_DT);assert.equal(r.health,100);assert.ok(t.s>r.s+450);
  Object.assign(r,{branch:SHORTCUT.id,s:3800});t.s=3800;step(r,FIXED_DT);
  assert.equal(r.hitSerial,0);
});
test('a simultaneous structural and vehicle hit uses the structural response once',()=>{
  const r=setup();
  r.obstacles=[{id:'gate',type:'barrier',x:0,s:r.s}];
  r.traffic=[{id:'t0',type:'traffic',s:r.s,x:0,speed:12,cruiseSpeed:25}];
  step(r,FIXED_DT);
  assert.equal(r.impactKind,'barrier');assert.equal(r.health,83);
  assert.equal(r.hitSerial,1);assert.equal(r.nearMisses,0);
});
