import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {createImpactView} from '../impact-view.js';
import {createRenderer} from '../renderer.js';
import {createRace,configureRace} from '../simulation.js';
import {sample} from '../track.js';
import {canvasSink} from '../tools/canvas-sink.mjs';

function fixture(){
  const scene=new T.Scene(),player=new T.Group();
  const view=createImpactView(scene);
  const r={state:'RACE',drive:{model:'gt'},propulsion:{mode:'idle'},speed:65,s:120,time:5,
    x:0,impact:0,capture:0,obstacles:[],takedownSerial:0,cops:[],traffic:[]};
  const cops=[],traffic=[];
  function takeDown(police=true,side=1){
    const model=new T.Group(),shadow=new T.Group();
    shadow.userData.cpuTextureOnly=true;shadow.position.y=.012;shadow.rotation.x=-Math.PI/2;
    model.add(shadow);model.userData.red=new T.Group();model.userData.blue=new T.Group();
    const wreck={time:r.time,s:r.s+3.9,x:r.x,side,speed:r.speed};
    const car={disabled:true,wreck,s:wreck.s,x:wreck.x,speed:0};
    (police?cops:traffic).push(model);
    (police?r.cops:r.traffic).push(car);
    r.takedownSerial++;
    return {model,car,shadow};
  }
  function frame(level=2,reduced=false,aspect=.46){
    return {...view.update(r,player,cops,traffic,level,reduced,aspect)};
  }
  return {r,scene,view,frame,takeDown,particles:scene.children[0],forms:scene.children[1],trails:scene.children[2]};
}

test('confirmed impact is a read-only pose in simulation time, with a grounded contact shadow',()=>{
  const {r,view,frame,takeDown,particles,forms}=fixture();
  const {car,model,shadow}=takeDown();
  r.time+=.15;
  const before=structuredClone(r),camera=frame();
  assert.deepEqual(r,before);
  assert.ok(camera.slide>0&&camera.lift>0&&camera.fov>0);
  assert.ok(particles.visible&&forms.count===3);
  assert.ok(model.visible&&model.position.x>car.x+1&&model.position.y>1);
  assert.ok(!model.userData.red.visible&&!model.userData.blue.visible);
  const up=new T.Vector3(0,0,1).applyQuaternion(shadow.getWorldQuaternion(new T.Quaternion()));
  assert.ok(up.y>.999);
  const pose=model.matrixWorld.clone(),positions=particles.instanceMatrix.array.slice();
  r.state='PAUSE';r.previous='RACE';
  for(let n=0;n<12;n++)assert.deepEqual(frame(),camera);
  model.updateMatrixWorld(true);
  assert.deepEqual(model.matrixWorld,pose);
  assert.deepEqual(particles.instanceMatrix.array,positions);
  r.state='RACE';r.time+=.7;
  assert.equal(frame().slide,0);
  assert.ok(!model.visible&&!particles.visible&&!forms.visible);
  assert.equal(shadow.position.y,.012);
  assert.ok(car.disabled);
  view.dispose();
});

test('one shot at a time, no delayed camera on obstructions, another vehicle or a branch',()=>{
  const {r,view,frame,takeDown}=fixture();
  takeDown(false,-1);r.time+=.15;
  assert.ok(frame().slide<0);
  r.time+=.56;takeDown(true);r.time+=.1;
  assert.equal(frame().slide,0,'shot cooldown');
  r.time+=2;takeDown();r.time+=.12;
  assert.ok(frame().slide>0);
  r.obstacles.push({s:r.s+60,type:'barrier'});
  assert.equal(frame().slide,0,'abort for a blockade');
  r.obstacles=[];assert.equal(frame().slide,0,'do not replay a missed cue');
  for(const kind of ['debris','portal','branch','traffic']){
    r.time+=2;
    if(kind==='debris')r.obstacles=[{s:r.s+12,type:kind}];
    if(kind==='portal')r.s=1400;
    if(kind==='branch')r.branch='forest-cut';
    if(kind==='traffic')r.traffic.push({s:r.s+20,speed:10});
    takeDown();r.time+=.12;
    assert.equal(frame().slide,0,kind);
    r.obstacles=[];r.branch=null;r.s=120;
    if(kind==='traffic')r.traffic.pop();
  }
  view.dispose();
});

test('simultaneous wrecks reuse a fixed pool, reduced motion removes particles, camera and trails',()=>{
  const {r,scene,view,frame,takeDown,particles,forms,trails}=fixture();
  r.boosting=true;r.propulsion.mode='collapse';
  const original=scene.children.slice();
  for(let i=0;i<10;i++)takeDown(i<3,i%2?1:-1);
  r.time+=.13;
  for(let i=0;i<24;i++){
    frame();
    assert.equal(particles.count,48);
    assert.ok(forms.count===6&&trails.count===2);
    for(const mesh of original)assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    assert.deepEqual(scene.children,original);
  }
  frame(0);assert.ok(particles.count>0&&particles.count<=14&&forms.count===0);
  const quiet=frame(2,true);
  assert.deepEqual(quiet,{slide:0,lift:0,fov:0,flare:0});
  assert.ok(scene.children.every(mesh=>!mesh.visible));
  r.time+=1;
  const lengths=[],colors=new Set();
  for(const mode of ['perfect','overdrive','collapse']){
    r.propulsion.mode=mode;frame();
    const m=new T.Matrix4();trails.getMatrixAt(0,m);
    lengths.push(new T.Vector3().setFromMatrixScale(m).z);
    colors.add(trails.material.color.getHex());
  }
  assert.ok(lengths[0]<lengths[1]&&lengths[1]<lengths[2]&&colors.size===3);
  view.reset();
  assert.ok(scene.children.every(mesh=>!mesh.visible));
  view.dispose();assert.equal(scene.children.length,0);
});

test('actual chase projection keeps the player on screen through the arc on both axes',()=>{
  const globals={innerWidth:320,innerHeight:740,devicePixelRatio:1,
    document:{createElement:canvasSink},addEventListener(){},removeEventListener(){}};
  const prior=Object.fromEntries(Object.keys(globals).map(key=>[key,globalThis[key]]));
  Object.assign(globalThis,globals);
  let view,camera,scene;
  try{
    const sink={info:{},dispose(){},setSize(){},setPixelRatio(){},
      render(s,c){scene=s;camera=c;camera.updateMatrixWorld(true);}};
    view=createRenderer({},false,()=>sink,'high',undefined,{oculaire:{loadModel:()=>new Promise(()=>{})}});
    for(const [width,height,side] of [[320,740,-1],[844,390,1]]){
      globalThis.innerWidth=width;globalThis.innerHeight=height;
      view.reset();view.configure({quality:'high',reduced:false});
      const r=configureRace(createRace());
      Object.assign(r,{s:105,state:'RACE',time:4,speed:72,boosting:true,propulsion:{mode:'collapse'},takedownSerial:0});
      const unit=r.cops[0];
      Object.assign(unit,{s:109,x:0,active:true});
      view.render(r);
      Object.assign(unit,{active:false,disabled:true,wreck:{time:r.time,s:unit.s,x:0,side,speed:r.speed}});
      r.takedownSerial++;
      for(let i=1;i<=54;i++){
        r.time+=1/60;r.s+=r.speed/60;
        const before=JSON.stringify(r);
        view.render(r,1/60);
        assert.equal(JSON.stringify(r),before);
        const point=sample(r.s,r.x);
        const player=new T.Vector3(point.x,point.y+.72,point.z).project(camera);
        assert.ok(Math.abs(player.x)<.45 && player.y>-.85 && player.y<.15);
        assert.ok(camera.fov<=74&&camera.fov>=58);
        if(i===9){
          assert.equal(scene.getObjectByName('CHOC / PIÈCES JOINTES').count,3);
          assert.equal(Math.sign(camera.position.x),side);
        }
      }
      assert.equal(scene.getObjectByName('CHOC / ÉCLATS').visible,false);
    }
  }finally{
    view?.dispose();
    for(const key of Object.keys(globals)){
      if(prior[key]===undefined)delete globalThis[key];else globalThis[key]=prior[key];
    }
  }
});
