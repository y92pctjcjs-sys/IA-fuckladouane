import test from 'node:test';
import assert from 'node:assert/strict';
import {start,dt,tick,advice} from '../south/drive.js';
import {motor,steerTo} from '../south/motor.js';
import {duel,recordPose,opponent} from '../south/duel.js';
import {queueNitro} from '../propulsion.js';
import {beginSpin} from '../south/spin.js';

const car=()=>start({map:'climb',traffic:false});
test('Ascension • gravity, full throttle, braking and steering act on speed and line',()=>{
  const r=car(),d=r.drive;
  const speed=(grade,pedal,brake=false)=>{
    r.speed=d.speed;r.pedal=pedal;
    for(let i=0;i<960;i++)r.speed+=dt*motor(r,{grade,grip:1},brake,null,1,0);
    return r.speed;
  };
  assert.equal(speed(0,1),d.speed);
  assert.ok(speed(.11,1)<d.speed);
  assert.ok(speed(-.11,1)>d.speed);
  assert.ok(speed(0,.64)<speed(0,1));
  assert.ok(motor(r,{grade:-.11,grip:1},true,null,1,0)<0);
  const a=car(),b=car();b.speed=78;
  for(const p of [a,b]){steerTo(p,4.35);for(let i=0;i<45;i++)tick(p)}
  assert.ok(a.x>b.x&&b.x>0);
});
function pilot(r,step){
  let fired=false,spin=false;
  while(r.state==='RACE'&&r.time<140){
    for(let i=0;i<step&&r.state==='RACE';i++){
      if(r.s>=1700&&r.s<1840)steerTo(r,-3.4);
      if(!fired&&r.s>=1790){queueNitro(r,r.time*1000);fired=true}
      if(!spin&&r.airborne)spin=beginSpin(r);
      tick(r,!!advice(r)?.now);recordPose(r);
    }
  }
  assert.equal(r.state,'DONE');assert.equal(r.airSpins,1);
}
test('Ascension • same flight and 360 in frames batched for 30 or 60 Hz and second driver',()=>{
  const a=car(),b=car();pilot(a,4);
  assert.ok(duel(a,b));pilot(b,2);
  assert.equal(a.time,b.time);assert.deepEqual(a.frames,b.frames);
  const i=a.frames.findIndex(p=>p.height>4&&p.spin);
  assert.ok(i>0);assert.deepEqual(opponent({...b,time:(i+1)/30}),a.frames[i]);
  assert.equal(opponent({...b,time:a.time+1}),null);
  const changed=car();changed.drive={...changed.drive,speed:55};
  assert.equal(duel(a,changed),false);
});
