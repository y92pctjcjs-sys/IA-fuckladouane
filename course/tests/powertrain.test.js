import test from 'node:test';
import assert from 'node:assert/strict';
import {FIXED_DT,createRace,configureRace,start,pause,resume,step,hit,createClock,emptyInput} from '../simulation.js';
import {specs,PORTAL_S,TRANSIT_RULES,advanceConditions} from '../powertrain.js';
import {LENGTH,BLOCKADES,warningDistance} from '../track.js';
import {driver} from '../tools/driver.mjs';

const models=['gt','civil','interceptor'];
function solo(model='gt',level=0,seed=96){
  const r=configureRace(createRace(undefined,seed),{model,level});
  return Object.assign(r,{state:'RACE',cops:[],traffic:[],obstacles:[]});
}
function ticks(r,n,controls={}){
  const input={...emptyInput(),...controls};
  for(let i=0;i<n;i++)step(r,FIXED_DT,input);
  return r;
}

test('Transit locks each bounded gearbox at launch and leaves legacy V4 unchanged',()=>{
  const classic=createRace();
  assert.equal(classic.drive,undefined);
  assert.throws(()=>specs('__proto__'),RangeError);
  assert.throws(()=>specs('civil',2),RangeError);
  assert.throws(()=>configureRace(solo()),/verrouillée/);
  const responses=models.map(model=>{
    const standard=ticks(solo(model),120),short=ticks(solo(model,1),120);
    assert.ok(Object.isFrozen(standard.drive));
    assert.ok(Math.abs(short.speed/standard.speed-1.15)<1e-8);
    assert.equal(ticks(short,650).speed,ticks(standard,650).speed-2);
    assert.equal(ticks(short,220,{nitro:true}).speed,ticks(standard,220,{nitro:true}).speed-1.5);
    const turn=ticks(Object.assign(solo(model),{speed:40}),48,{steer:.6});
    const brake=ticks(Object.assign(solo(model),{speed:40}),60,{brake:true});
    return [standard.drive.acceleration,brake.speed,turn.x];
  });
  for(let i=0;i<3;i++)assert.equal(new Set(responses.map(a=>a[i])).size,3);
  const vmax=Math.max(...models.map(model=>specs(model).boostSpeed));
  assert.ok(warningDistance(vmax)>3*vmax);
  assert.ok(BLOCKADES.every(b=>Math.abs(b.s-PORTAL_S)>warningDistance(vmax)));
});

test('same-frame portal retains momentum, steering, nitro, contacts and time exactly once',()=>{
  const r=Object.assign(solo(),{s:PORTAL_S-.1,speed:57,steer:.25,vx:.5,nitro:70});
  const reference=Object.assign(createRace(),{...r,drive:undefined,weather:undefined});
  for(const car of [r,reference])ticks(car,1,{steer:.3,nitro:true});
  for(const k of ['s','x','speed','vx','yaw','steer','nitro','boosting','health','time','hitSerial']){
    assert.equal(r[k],reference[k],k);
  }
  assert.equal(r.reality,'night');
  assert.equal(r.crossings,1);
  const edge=Object.assign(solo(),{s:PORTAL_S});
  advanceConditions(edge,PORTAL_S,FIXED_DT);
  advanceConditions(edge,PORTAL_S+.1,FIXED_DT);
  assert.equal(edge.reality,'day');
  ticks(edge,1);
  assert.equal(edge.reality,'night');
  for(let i=0;i<3;i++)advanceConditions(edge,PORTAL_S-.1,FIXED_DT);
  assert.equal(edge.crossings,1);
});

test('seeded storm fills, lengthens braking, softens drift and drains with pause-safe timing',()=>{
  const r=Object.assign(solo(),{s:2100});
  assert.notEqual(r.weather.intensity,solo('gt',0,1).weather.intensity);
  for(let i=0;i<1200;i++)advanceConditions(r,r.s,FIXED_DT);
  assert.ok(r.weather.rain===1&&r.weather.wetness>.8);
  pause(r);
  const frozen={...r.weather};
  ticks(r,60);assert.deepEqual(r.weather,frozen);
  resume(r);
  const approach=wetness=>{
    const car=Object.assign(solo(),{speed:40,s:2100});
    car.weather.wetness=wetness;
    return car;
  };
  assert.ok(ticks(approach(1),300,{brake:true}).distance>ticks(approach(0),300,{brake:true}).distance+4);
  const drift={steer:.7,drift:true};
  assert.ok(Math.abs(ticks(approach(1),45,drift).vx)<Math.abs(ticks(approach(0),45,drift).vx));
  r.s=6000;
  for(let i=0;i<1800;i++)advanceConditions(r,r.s,FIXED_DT);
  assert.equal(r.weather.rain,0);
  assert.equal(r.weather.wetness,0);
});

test('parallel contact costs less than striking slow traffic, with the same protection window',()=>{
  const brush=solo(),hard=solo();
  brush.speed=hard.speed=48;
  hit(brush,11,3,'vehicle',46);hit(hard,11,3,'vehicle',16);
  assert.ok(brush.health>hard.health&&brush.speed>hard.speed&&brush.impact<hard.impact);
  assert.equal(brush.invulnerable,hard.invulnerable);
  assert.equal(hit(brush,11,3,'vehicle',16),false);
});

function drive(model,level,seed,hz,steering=driver){
  let draws=0;
  const r=configureRace(createRace(()=>{draws++;return 'escape';},seed),{model,level});
  const clock=createClock(r,()=>steering(r));
  start(r);
  for(let i=0;i<hz*400&&!r.result;i++)clock.advance(1/hz);
  assert.ok(r.result);
  const result=r.result;
  assert.equal(draws,Number(result.won));
  assert.ok(Object.isFrozen(result.scoreBreakdown));
  assert.equal(result.score,Math.max(0,Object.values(result.scoreBreakdown).reduce((a,b)=>a+b)));
  assert.equal(result.rules,TRANSIT_RULES);
  return result;
}

test('Transit 13 km solo logic survives 30, 60 and 144 Hz on three configurations',()=>{
  for(const [model,level,seed] of [['gt',0,1],['civil',1,37],['interceptor',0,96]]){
    const baseline=drive(model,level,seed,60);
    assert.ok(baseline.won);
    assert.equal(baseline.crossings,1);
    assert.equal(baseline.controlled,true);
    assert.ok(baseline.cleanGates>0&&baseline.cleanGates<=BLOCKADES.length);
    assert.equal(baseline.distance,LENGTH);
    for(const hz of [30,144])assert.deepEqual(drive(model,level,seed,hz),baseline);
  }
});

test('unsteered driving ends in a real loss, with no victory draw or finish bonus',()=>{
  const result=drive('gt',0,37,60,emptyInput);
  assert.equal(result.won,false);
  assert.equal(result.controlled,false);
  assert.equal(result.scoreBreakdown.base,Math.round(result.progress));
  assert.equal(result.ending,'caught');
});

test('brake plus drift cannot launch a stopped car, drifting cannot refill active boost',()=>{
  assert.equal(ticks(solo(),120,{drift:true,brake:true}).distance,0);
  const car=Object.assign(solo(),{speed:40,nitro:70});
  ticks(car,120,{steer:.3,drift:true,nitro:true});
  assert.ok(car.drifting&&car.boosting);
  assert.ok(Math.abs(car.nitro-44)<1e-8);
  ticks(car,60,{nitro:true});
  assert.equal(car.drifts,1);
  assert.ok(Math.abs(car.nitro-31)<1e-8);
});

test('only the free lane counts, including when impact protection is on',()=>{
  const row=BLOCKADES[0];
  const pass=x=>ticks(Object.assign(solo(),{s:row.s-5,speed:45,x,invulnerable:2}),60);
  const clear=pass(row.gap),closed=pass(row.xs[0]);
  assert.equal(clear.cleanGates,1);
  assert.equal(closed.cleanGates,0);
  assert.equal(ticks(clear,60).cleanGates,1);
});
