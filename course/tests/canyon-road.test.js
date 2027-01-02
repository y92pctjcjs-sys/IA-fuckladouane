import test from 'node:test';
import assert from 'node:assert/strict';
import {sample,turns,finish,forks} from '../south/canyon.js';

test('Canyon • huit itinéraires, pentes, courbure et annonces',()=>{
  const distances=new Set();
  for(let n=0;n<8;n++){
    const picks=forks.map((_,i)=>(n>>i)&1);
    const cues=turns(picks);
    assert.deepEqual(cues.map(w=>w.start+26),[325,910,1370,1860,2250,2710]);
    for(const cue of cues){
      assert.equal(cue.end-cue.start,52);
      const apex=sample(cue.start+26,picks);
      assert.ok(Math.abs(apex.k-cue.k)<1e-10);
      assert.equal(apex.grip,cue.grip);
    }
    let distance=0;
    for(let s=0;s<finish;s+=.5){
      const road=sample(s,picks), a=sample(s-.01,picks), b=sample(s+.01,picks);
      const dx=(b.x-a.x)/.02, dy=(b.y-a.y)/.02;
      const ddx=(a.x+b.x-2*road.x)/.0001;
      assert.ok(Math.abs(road.scale-Math.hypot(1,dx,dy))<1e-6);
      assert.ok(Math.abs(road.k-ddx/(1+dx*dx)**1.5)<1e-6);
      assert.ok(Math.abs(dy)<=.08&&Math.abs(dx)<.25);
      assert.ok(road.grip>=.9&&road.grip<=1&&road.width>=6);
      if(Math.abs(road.k)>.006){
        const cue=cues.find(w=>w.start<=s&&s<=w.end);
        assert.ok(cue&&road.k/cue.k>0&&road.k/cue.k<=1.00001);
      }
      distance+=.5*road.scale;
    }
    distances.add(distance.toFixed(3));
  }
  assert.equal(distances.size,8);
});

test('Canyon • raccords à niveau et séparation des trois embranchements',()=>{
  const left=[0,0,0],right=[1,1,1];
  assert.deepEqual(turns([null,null,null]),turns(left));
  for(const start of forks){
    for(const s of [start,start+500]){
      assert.deepEqual(sample(s,left),sample(s,right));
      assert.equal(sample(s).scale,1);
    }
    for(let s=start+1;s<start+500;s++){
      const l=sample(s,left),r=sample(s,right);
      assert.ok(l.x<r.x);
      if(Math.abs(s-start-250)<80)assert.ok(l.x+l.width<r.x-r.width);
    }
    assert.ok(Math.abs(sample(start+250,left).y-sample(start+250,right).y)>=9);
  }
  assert.deepEqual(sample(0),sample(finish));
});
