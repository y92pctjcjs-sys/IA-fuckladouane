import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,turns} from '../south/road.js';

test('Sud → Est • four continuous routes with physically consistent warnings',()=>{
  const distances=[];
  for(const picks of [[0,0],[1,0],[0,1],[1,1]]){
    const warnings=turns(picks);
    let distance=0;
    for(let s=0;s<2100;s+=.5){
      const road=sample(s,picks), before=sample(s-.01,picks), after=sample(s+.01,picks);
      const dx=(after.x-before.x)/.02, dy=(after.y-before.y)/.02;
      const ddx=(after.x+before.x-2*road.x)/.0001;
      assert.ok(Math.abs(road.scale-Math.hypot(1,dx,dy))<1e-6);
      assert.ok(Math.abs(road.k-ddx/(1+dx*dx)**1.5)<1e-6);
      assert.ok(Math.abs(dy)<.07 && Math.abs(dx)<.35 && road.width>=6);
      const i=s<1100?0:1, warning=warnings[i];
      assert.ok(Math.abs(road.k)<=Math.abs(warning.k)+1e-9);
      if(Math.abs(road.k)>.007)assert.ok(s>=warning.start && s<=warning.end);
      if(picks[i])assert.ok(Math.abs(road.k)<.006);
      distance+=road.scale*.5;
    }
    for(const cue of warnings){
      const apex=sample((cue.start+cue.end)/2,picks);
      assert.equal(cue.grip,apex.grip);
      assert.ok(Math.abs(cue.k-apex.k)<1e-9);
    }
    distances.push(distance);
  }
  assert.equal(new Set(distances.map(d=>d.toFixed(1))).size,4);
  assert.ok(distances[0]<distances[2] && distances[1]<distances[3]);
});

test('Sud → Est • lanes diverge in screen order and rejoin level',()=>{
  assert.deepEqual(turns([null,null]),turns([0,0]));
  for(const centre of [650,1550]){
    for(const s of [centre-250,centre+250]){
      assert.deepEqual(sample(s,[0,0]),sample(s,[1,1]));
      assert.equal(sample(s).scale,1);
    }
    for(let s=centre-249;s<centre+250;s++){
      const left=sample(s,[0,0]),right=sample(s,[1,1]);
      assert.ok(left.x<right.x);
      if(Math.abs(s-centre)<100)assert.ok(left.x+left.width<right.x-right.width);
    }
  }
  assert.equal(sample(650,[1,0]).y,8);
  assert.equal(sample(1550,[0,0]).grip,.85);
});
