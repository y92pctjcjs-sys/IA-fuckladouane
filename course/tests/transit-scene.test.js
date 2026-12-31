import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {configureRace,createRace} from '../simulation.js';
import {sample} from '../track.js';
import {PORTAL_S} from '../powertrain.js';
import {createRenderer} from '../renderer.js';
import {canvasSink} from '../tools/canvas-sink.mjs';

function harness(width,height,run){
  const globals={innerWidth:width,innerHeight:height,devicePixelRatio:1,
    document:{createElement:canvasSink},addEventListener(){},removeEventListener(){}};
  const backup=Object.fromEntries(Object.keys(globals).map(key=>[key,globalThis[key]]));
  Object.assign(globalThis,globals);
  const frames=[],canvas={dataset:{}};
  let view,target=null;
  const sink={info:{render:{calls:10,triangles:80}},dispose(){},setSize(){},setPixelRatio(){},
    getRenderTarget:()=>target,
    setRenderTarget(next){target=next;},
    render(scene,camera){
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      frames.push({scene,target,projection:new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
        day:scene.getObjectByName('MATIN / ZONE FRANCHE').visible,
        gate:scene.getObjectByName('GUICHET / NUIT').visible});
    }};
  try{
    view=createRenderer(canvas,false,()=>sink,'high',undefined,{oculaire:{loadModel:()=>new Promise(()=>{})}});
    run(view,frames,canvas);
  }finally{
    view?.dispose();
    for(const [key,value] of Object.entries(backup)){
      if(value===undefined)delete globalThis[key];else globalThis[key]=value;
    }
  }
}

for(const [width,height] of [[320,740],[844,390]]){
  test('Transit projection, clipping, replay and fallback '+width+'×'+height,()=>harness(width,height,(view,frames,canvas)=>{
    const r=configureRace(createRace());
    Object.assign(r,{state:'RACE',speed:52,s:PORTAL_S-45,time:23});
    const before=JSON.stringify(r);
    view.render(r);
    assert.equal(JSON.stringify(r),before);
    assert.equal(canvas.dataset.portal,'night-view');
    assert.equal(frames.length,2);
    assert.equal(view.metrics.calls,20);
    assert.equal(view.metrics.triangles,160);
    const [exit,entry]=frames;
    assert.ok(exit.target.isWebGLRenderTarget);
    assert.equal(Math.max(exit.target.width,exit.target.height),448);
    assert.equal(entry.target,null);
    assert.equal(exit.gate,false);
    assert.equal(entry.gate,true);
    assert.equal(exit.day,false);
    assert.equal(entry.day,true);
    for(const s of [PORTAL_S-10,PORTAL_S+10]){
      const p=sample(s,2);
      const project=frame=>new T.Vector3(p.x,p.y+1,p.z).applyMatrix4(frame.projection);
      const a=project(exit),b=project(entry);
      assert.ok(Math.abs(a.x-b.x)<1e-8 && Math.abs(a.y-b.y)<1e-8);
      assert.equal(a.z < -1,s<PORTAL_S);
      assert.ok(b.z>-1 && b.z<1);
    }
    let disposed=0;
    exit.target.addEventListener('dispose',()=>disposed++);
    r.state='PAUSE';view.render(r);
    assert.equal(frames.length,3,'paused preview reused');
    assert.equal(view.metrics.calls,10);
    Object.assign(r,{s:PORTAL_S+1,state:'RACE',time:24,reality:'night',crossings:1});
    view.render(r);
    assert.equal(canvas.dataset.portal,'off');
    assert.equal(disposed,1);
    assert.equal(frames.at(-1).day,false);
    view.reset();
    view.configure({quality:'eco',reduced:false});
    Object.assign(r,{s:PORTAL_S-45,time:23,reality:'day',crossings:0});
    view.render(r);
    assert.equal(canvas.dataset.portal,'glass');
    assert.equal(frames.length,5,'single-pass economy');
    assert.equal(frames.at(-1).day,true);
  }));
}

test('rain tracks wetness, freezes in pause and respects reduced motion',()=>harness(390,844,(view,frames)=>{
  const r=configureRace(createRace());
  Object.assign(r,{s:2350,time:45,state:'RACE',reality:'night',speed:50});
  view.render(r);
  const {scene}=frames[0], rain=scene.getObjectByName('PLUIE / TRANSIT');
  const road=scene.getObjectByName('TRONÇON / 2320').children.find(o=>o.material?.roughnessMap).material;
  assert.equal(rain.visible,false);
  const dry=road.roughness;
  r.weather.rain=.95;r.weather.wetness=.8;
  view.render(r);
  assert.ok(rain.visible && road.roughness<dry);
  assert.ok(rain.geometry.drawRange.count<=1920);
  const tick=rain.material.uniforms.time.value;
  r.state='PAUSE';view.render(r);
  assert.equal(rain.material.uniforms.time.value,tick);
  view.configure({quality:'eco',reduced:true});view.render(r);
  assert.equal(rain.visible,false);
  assert.equal(r.weather.wetness,.8);
}));

test('menu projects each actual equipped model and releases its off-axis framing at countdown',()=>harness(390,844,(view,frames,canvas)=>{
  for(const model of ['gt','interceptor','civil']){
    const r=configureRace(createRace(),{model});
    const appearance={model,paint:true,fld:'seraph',cop:'infernal'};
    view.setAppearance(appearance);
    view.render(r);
    assert.equal(canvas.dataset.model,model);
    const {projection,scene}=frames.at(-1);
    const player=scene.children.find(o=>o.userData.model===model);
    assert.equal(player.userData.wheels.length,4);
    assert.ok(player.userData.flame);
    assert.equal(player.userData.paint.roughness,.23);
    const p=new T.Vector3(0,.785,0).applyMatrix4(projection);
    assert.ok(Math.abs(p.x)<.08 && p.y>0 && p.y<.14);
    const bounds=new T.Box3();
    player.traverseVisible(o=>{
      if(!o.isMesh||o.userData.cpuTextureOnly)return;
      const vertices=o.geometry.attributes.position;
      const point=new T.Vector3();
      for(let i=0;i<vertices.count;i++){
        point.fromBufferAttribute(vertices,i).applyMatrix4(o.matrixWorld).applyMatrix4(projection);
        bounds.expandByPoint(point);
      }
    });
    assert.ok(bounds.min.x>-.98 && bounds.max.x<.98);
    assert.ok(bounds.min.y>-.23 && bounds.max.y<.38);
    r.state='COUNTDOWN';view.reset();view.render(r);
    const q=new T.Vector3(0,.785,0).applyMatrix4(frames.at(-1).projection);
    assert.ok(Math.abs(q.x)<.001 && q.y<0);
  }
}));
