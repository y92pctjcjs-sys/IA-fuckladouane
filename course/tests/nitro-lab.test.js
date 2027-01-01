import test from 'node:test';
import assert from 'node:assert/strict';
import {configureRace,createRace,createClock,step,pause,resume,emptyInput,FIXED_DT} from '../simulation.js';
import {queueNitro,interruptGesture,MODES,TIMING} from '../propulsion.js';

function setup(nitro=100){
  const r=configureRace(createRace());
  return Object.assign(r,{nitro,state:'RACE',cops:[],obstacles:[],traffic:[]});
}
function timed(stamps,nitro=100,hz=60){
  const r=setup(nitro),clock=createClock(r,emptyInput);
  let i=0;
  for(let f=1;f<=hz;f++){
    while(i<stamps.length&&stamps[i]<=f*1000/hz)queueNitro(r,stamps[i++]);
    clock.advance(1/hz,f*1000/hz);
  }
  return r;
}
test('tap, deliberate double, mistimed tap, perfect edges and full-at-arm rule',()=>{
  for(const [ms,mode] of [[30,'standard'],[65,'collapse'],[260,'collapse'],[261,'standard'],[419,'standard'],[420,'perfect'],[760,'perfect'],[761,'standard']]){
    const r=timed([0,ms]);
    assert.equal(r.propulsion.mode,mode,String(ms));
  }
  assert.equal(timed([0,150],99.8).propulsion.mode,'overdrive');
  assert.equal(timed([0,300,550]).propulsion.mode,'standard');
  assert.equal(timed([0,120,570]).collapses,1);
  assert.equal(timed([0,450],50).nitroCue,'perfect');
  assert.equal(timed([0]).nitroCue,'window');
  assert.equal(timed([0],5).boosting,false);
});
test('input edges between frames and fixed steps agree from 5 through 144 Hz',()=>{
  for(const pair of [[42,170],[7,427],[0,760],[10,271],[80,630]]){
    const sample=hz=>{
      const r=timed(pair,100,hz);
      return [r.speed,r.s,r.nitro,r.nitroSerial,r.propulsion.mode,r.heatKick];
    };
    for(const hz of [5,30,60,144])assert.deepEqual(sample(hz),sample(120));
  }
});
test('pause, cancel, brake and long hold cannot create a second activation',()=>{
  const r=setup();
  queueNitro(r,0);step(r,FIXED_DT);
  queueNitro(r,120);pause(r);step(r,FIXED_DT);resume(r);queueNitro(r,150);step(r,FIXED_DT);
  assert.equal(r.propulsion.mode,'standard');
  step(r,FIXED_DT,{...emptyInput(),brake:true});assert.equal(r.boosting,false);
  const c=setup();queueNitro(c,0);interruptGesture(c);step(c,FIXED_DT);assert.equal(c.boosting,false);
  const held=setup(),modes=new Set();
  for(let i=0;i<3200;i++){
    step(held,FIXED_DT,{...emptyInput(),nitro:true});modes.add(held.propulsion.mode);
  }
  assert.deepEqual([...modes],['standard','depleted','recovery','idle']);
  assert.equal(held.nitro,100);assert.equal(held.boosting,false);
  assert.equal(held.nitroSerial,2);assert.ok(TIMING.open>TIMING.double);
});
test('each choice has a cost, a speed ceiling and a bounded lifetime',()=>{
  const perfect=timed([0,500]),plain=timed([0]),max=timed([0,150]),over=timed([0,150],95);
  assert.ok(plain.speed<perfect.speed&&perfect.speed<over.speed&&over.speed<max.speed);
  assert.ok(perfect.nitro>plain.nitro&&max.nitro<plain.nitro);
  for(const r of [perfect,plain,max,over]){
    const profile=MODES[r.propulsion.mode];
    for(let i=0;i<700;i++){step(r,FIXED_DT);assert.ok(r.speed<=r.drive.boostSpeed+profile.extra&&r.nitro>=0&&r.nitro<=100);}
    assert.equal(r.boosting,false);
  }
});
import {start} from '../simulation.js';
import {reward} from '../career.js';
test('each gearbox clears the opening patrol on a full double tap, once, then keeps driving',()=>{
  for(const model of ['gt','civil','interceptor'])for(const level of [0,1]){
    const r=configureRace(createRace(),{model,level});start(r);
    while(r.state==='COUNTDOWN')step(r,FIXED_DT);
    queueNitro(r,0);queueNitro(r,150);
    for(let i=1;i<=280;i++)step(r,FIXED_DT,emptyInput(),i*1000/120);
    assert.ok(r.cops[0].wreck);assert.equal(r.health,100);assert.equal(r.customsDown,1);
    for(let i=0;i<470;i++)step(r,FIXED_DT);
    assert.equal(r.takedownSerial,1);assert.equal(r.state,'RACE');assert.equal(r.cops[0].wreck,null);
  }
});
test('Collapse respects barriers and cannot farm civilian collisions or extend itself',()=>{
  const r=timed([0,140]);
  r.traffic=[0,1].map(i=>({type:'traffic',id:'t'+i,s:r.s+2,x:r.x,speed:30,cruiseSpeed:30}));
  const fuel=r.nitro;step(r,FIXED_DT);
  assert.equal(r.health,100);assert.equal(r.takedownSerial,2);assert.equal(r.customsDown,0);
  assert.equal(r.propulsion.bank,0);assert.ok(r.nitro<fuel);
  r.obstacles=[{type:'barrier',id:'b',s:r.s+1,x:r.x}];step(r,FIXED_DT);
  assert.equal(r.health,83);assert.equal(r.boosting,false);
  const a={controlled:true,cleanGates:1,escapes:0,drifts:0,nearMisses:0};
  assert.equal(reward({...a,customsDown:8}).skill,120);
  assert.equal(reward({...a,customsDown:0}).skill,0);
});
test('rolling over the line without steering never awards a win or a souvenir',()=>{
  const r=setup();r.s=12999.9;r.speed=46;
  step(r,FIXED_DT);
  assert.equal(r.result.won,false);assert.equal(r.result.reason,'TRAJET SANS PILOTE');
  assert.equal(reward(r.result).total,0);
});
