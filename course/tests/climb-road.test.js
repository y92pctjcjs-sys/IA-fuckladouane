import test from 'node:test';
import assert from 'node:assert/strict';
import {climb} from '../south/climb.js';

test('Ascension • signed road grade, arc length and altitude agree throughout the pass',()=>{
  let metres=0,peak=0,fall=0;
  for(let i=0;i<climb.finish;i++){
    const a=climb.sample(i),b=climb.sample(i+1),mid=climb.sample(i+.5);
    const horizontal=Math.hypot(1,b.x-a.x);
    metres+=Math.hypot(horizontal,b.y-a.y);
    assert.ok(Math.abs((b.y-a.y)/horizontal-mid.grade)<1e-5);
    assert.ok(Math.abs(climb.distanceAt(i+1)-metres)<.01);
    assert.ok(mid.width>=8&&mid.grip>.9);
    peak=Math.max(peak,mid.grade);fall=Math.min(fall,mid.grade);
  }
  assert.ok(peak>.1&&fall<-.1);
  assert.ok(climb.length>climb.finish);
  assert.equal(climb.distanceAt(-1),0);
  assert.equal(climb.distanceAt(climb.finish+1),climb.length);
  assert.equal(climb.sample(0).y,climb.sample(climb.finish).y);
});

test('Ascension • every bend reads in the indicated direction 120 m before turn-in',()=>{
  assert.equal(climb.forks.length,0);
  assert.equal(climb.turns().length,6);
  for(const turn of climb.turns()){
    // Same 13 m camera tangent and 390 px portrait projection as view.js.
    const s=turn.start-120,x=climb.sample(s).x,tangent=(climb.sample(s+13).x-x)/13;
    const focal=390*1.27,z=focal/(390*.174);
    const offset=(climb.sample(s+200).x-x-200*tangent)*focal/(200+z);
    assert.ok(offset*Math.sign(turn.k)>45&&Math.abs(offset)<150);
    for(let i=turn.start;i<=turn.end;i++)
      assert.equal(Math.sign(climb.sample(i).k),Math.sign(turn.k));
  }
});

test('Ascension • full approach and flight are level, with clear terrain beyond the lip',()=>{
  const entry=climb.sample(1840);
  assert.equal(entry.y,151);
  for(let s=1650;s<=2140;s+=2){
    const road=climb.sample(s);
    assert.equal(road.scale,1);
    assert.equal(road.x,entry.x);
    assert.equal(road.y,entry.y);
  }
  const fleet=climb.traffic();
  fleet[0].s=0;
  assert.notEqual(climb.traffic()[0].s,0);
});
