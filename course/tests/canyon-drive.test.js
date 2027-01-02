import test from 'node:test';
import assert from 'node:assert/strict';
import {start, choose, junction, advice, rampWindow, tick} from '../south/drive.js';
import {readers, zone, canyonCue} from '../south/routes.js';
import {createSplits} from '../south/timing.js';

function run(code,{collect=true,traffic=true}={}){
  const r=start({map:'canyon',traffic});
  const visited=new Set(),offers=new Set();
  let tunnel=false;
  while(r.state==='RACE'&&r.time<150){
    const j=junction(r);
    if(j>=0&&r.picks[j]===null){
      choose(r,Number(code[j]));
      visited.add(j);
    }
    const i=r.checks.length,post=readers[i];
    if(post&&r.picks[i]===post.branch&&r.s>post.s-100&&r.s<post.s-95&&canyonCue(r))
      offers.add(i);
    // Wait for the patrol to pass before crossing into the marked lane.
    if(collect&&offers.has(i)&&post.s-r.s<=35&&r.lane!==post.lane)
      choose(r,Number(post.lane>0));
    // Stay right across the final merge instead of following the centre truck.
    if(collect&&i===3&&r.lane===0)choose(r,1);
    tick(r,!!advice(r)?.now);
    tunnel||=r.inTunnel;
    assert.equal(rampWindow(r),false);
  }
  assert.equal(r.state,'DONE',code);
  assert.equal(r.s,3200);
  assert.deepEqual([...visited],[0,1,2]);
  assert.equal(r.picks.join(''),code);
  assert.equal(r.exits.length,6);
  assert.equal(r.checks.length,3);
  assert.equal(tunnel,code[1]==='0');
  assert.equal(r.splits.length,32);
  assert.ok(r.splits.every((t,i)=>Number.isFinite(t)&&t>(r.splits[i-1]??0)));
  assert.equal(r.form,null);
  assert.equal(r.stamp,null);
  assert.equal(r.inspection.stops,0);
  assert.equal(r.airTime,0);
  assert.equal(r.nitroSerial,0);
  return r;
}

test('Canyon • all eight GT routes are finishable without nitro or a structural crash',()=>{
  for(let n=0;n<8;n++){
    const code=n.toString(2).padStart(3,'0'),r=run(code);
    const available=[code[0]==='0',code[1]==='1',code[2]==='0'];
    assert.equal(r.wrecks,0,code);
    assert.deepEqual(r.checks.map(c=>c.active),available,code);
    assert.deepEqual(r.checks.map(c=>c.ok),available,code);
    assert.equal(r.seals,available.filter(Boolean).length,code);
  }
});

test('Canyon • Corniche, Col, Faille with three clean readings and traffic',()=>{
  const r=run('010');
  assert.equal(r.hitSerial,0);
  assert.equal(r.seals,3);
  assert.equal(run('010',{collect:false}).seals,0);
  const time=r.time;
  for(let i=0;i<120;i++){choose(r,1);tick(r)}
  assert.equal(r.seals,3);
  assert.equal(r.checks.length,3);
  assert.equal(r.time,time);
});

test('Canyon • replay records are separated by track and choices, with no inherited readings',()=>{
  const best=createSplits(),r=run('010',{traffic:false});
  assert.equal(best.finish(r),null);
  assert.equal(best.gap(r),0);
  // Same splits and choices isolate the map key from route length differences.
  const port=start({map:'south'});
  assert.equal(zone(port),'PORT SUD');
  assert.equal(port.route.finish,2100);
  assert.equal(best.gap({...r,route:port.route}),null);
  assert.equal(best.gap({...r,picks:[0,0,0]}),null);
  const retry=start({map:'canyon'});
  assert.equal(zone(retry),'DÉFILÉ');
  assert.equal(retry.seals,0);
  assert.deepEqual(retry.checks,[]);
  assert.deepEqual(retry.picks,[null,null,null]);
});
