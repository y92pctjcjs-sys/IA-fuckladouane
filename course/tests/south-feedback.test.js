import test from 'node:test';
import assert from 'node:assert/strict';
import {feedback} from '../south/feedback.js';
import {start} from '../south/drive.js';

function setup(){
  const nodes=[],bus={};
  const link=()=>({connect(to){this.target=to},disconnect(){this.target=null}});
  const ctx={sampleRate:48000,state:'running',currentTime:0,
    createBuffer(ch,len,rate){
      const data=new Float32Array(len);
      return {rate,getChannelData:()=>data};
    },
    createStereoPanner:()=>({...link(),pan:{}}),
    createBufferSource:()=>({...link(),start(){nodes.push(this)},stop(){this.stopped=true}})};
  const r=start({map:'climb',traffic:false}),update=feedback(ctx,bus);
  update(r);
  return {nodes,ctx,bus,r,update};
}

test('FX • spin, payment and landing use one bounded voice and reuse buffers',()=>{
  const {nodes,bus,r,update}=setup();
  r.spin={direction:-1};update(r);update(r);
  assert.equal(nodes.length,1);assert.equal(nodes[0].target.target,bus);
  r.spin=null;r.spins=1;update(r);update(r);
  assert.equal(nodes.length,2);assert.ok(nodes[0].stopped);
  r.landTime=3;update(r);update(r);
  r.spin={direction:1};update(r);
  assert.equal(nodes[0].buffer,nodes[3].buffer);
  r.landTime=5;r.spin=null;r.spins=2;update(r);update(r);
  assert.equal(nodes.length,5);
  for(const n of nodes){
    const data=n.buffer.getChannelData(0);
    assert.ok(data.length<=n.buffer.rate*.33);
    assert.ok(data.some(v=>Math.abs(v)>.03));
    assert.ok(data.every(v=>Number.isFinite(v)&&Math.abs(v)<.26));
    assert.equal(data[0],0);assert.equal(data.at(-1),0);
  }
  nodes.at(-1).onended();assert.equal(nodes.at(-1).target,null);
});
test('FX • one panned warning per approach, no speed chatter, reset on replay',()=>{
  const {r,nodes,update}=setup();
  const turns=r.route.turns();
  for(const [i,t] of turns.entries()){
    r.s=t.start-30;r.speed=50;update(r);
    assert.equal(nodes.length,i+1);
    assert.equal(Math.sign(nodes.at(-1).target.pan.value),Math.sign(t.k));
    for(const speed of [15,25,40,52,30]){r.speed=speed;update(r)}
    assert.equal(nodes.length,i+1);
  }
  const next=start({map:'climb'});next.s=turns[0].start-20;
  update(next);assert.equal(nodes.length,turns.length+1);
});
test('FX • suspension, mute and crash consume edges and cancel remaining sound',()=>{
  const {ctx,r,nodes,update}=setup();
  r.spin={direction:1};update(r);update.stop();assert.ok(nodes[0].stopped);
  ctx.state='suspended';r.spin=null;r.spins=1;update(r);
  ctx.state='running';update(r);
  r.landTime=6;update(r,false);update(r);
  r.phase='WRECK';r.spin={direction:1};update(r);
  r.phase='DRIVE';update(r);assert.equal(nodes.length,1);
});
