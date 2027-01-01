import * as T from './vendor/three.module.min.js';
import {sample,HALF_WIDTH,LENGTH} from './track.js?v=fld-route-003';
import {PORTAL_S} from './powertrain.js?v=fld-route-003';

// One camera, three batched draws at most. Time, target and direction are
// supplied by the simulation. No frame counter, timers, or collision callbacks.
const clamp=T.MathUtils.clamp;
const smooth=T.MathUtils.smoothstep;
const lifetime=.82;
const sparkColors=['#ff8b23','#fff9be','#ed4711','#ffd041','#f5e4bd','#20202c','#878898'].map(hex=>new T.Color(hex));
const trails={
  perfect:{color:'#48cfff',length:2.1,width:.46},
  overdrive:{color:'#ff8425',length:2.8,width:.6},
  collapse:{color:'#c3ff40',length:4.7,width:.84}
};

function clearRoad(r){
  if(r.branch || Math.abs(r.x)>6.25 || r.capture>0 || r.impact>.2 || r.s>LENGTH-95)return false;
  const horizon=Math.max(42,r.speed*1.65);
  if(r.s<PORTAL_S+5 && r.s+horizon>PORTAL_S)return false;
  for(const obstacle of r.obstacles)if(obstacle.s>r.s-3 && obstacle.s<r.s+horizon)return false;
  for(const cars of [r.cops,r.traffic])for(const car of cars){
    if(!car.disabled && car.s>r.s-1 && car.s-r.s<9+Math.max(0,r.speed-car.speed)*.8)return false;
  }
  return true;
}

// The audit copy survives the patrol car. A folded, stamped form and two
// redactions share one vertex-coloured mesh, no image or font dependency.
function documentGeometry(){
  const vertices=[],colors=[];
  function strip(x,y,width,height,ink){
    const color=new T.Color(ink);
    for(const i of [0,1,2,2,1,3]){
      const u=x+(i%2)*width, v=y+(i>>1)*height;
      vertices.push(u,v,.28*Math.abs(u));
      colors.push(color.r,color.g,color.b);
    }
  }
  // Split at the ink boundaries so the printing never z-fights with the paper.
  const left='#fff8df',right='#c7c1aa';
  strip(-.5,-.7,.5,.96,left);
  strip(-.5,.26,.5,.15,'#21232c');
  strip(-.5,.41,.5,.29,left);
  strip(0,-.7,.5,.15,right);
  strip(0,-.55,.14,.26,right);
  strip(.14,-.55,.27,.26,'#e93919');
  strip(.41,-.55,.09,.26,right);
  strip(0,-.29,.5,.69,right);
  strip(0,.4,.5,.08,'#21232c');
  strip(0,.48,.5,.22,right);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}

// Exhaust leaves a torn optical receipt. Read along -Z from the two tailpipes.
function receiptTexture(){
  const width=32,height=96,data=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const u=Math.abs((2*x+1)/width-1),v=y/height;
    const edge=1-smooth(u,0,.96);
    const index=(y*width+x)*4;
    const core=1-smooth(u,.02,.28);
    const band=(y%17<2||y%23===9)&&v>.15? .24:1;
    data[index]=data[index+1]=data[index+2]=255;
    data[index+3]=255*(.8*core+.2*edge)*(1-v*v)*band;
  }
  const map=new T.DataTexture(data,width,height,T.RGBAFormat);
  map.needsUpdate=true;
  map.magFilter=map.minFilter=T.LinearFilter;
  return map;
}

export function createImpactView(scene){
  function pool(name,geometry,options,count){
    const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({toneMapped:false,...options}),count);
    mesh.name=name;mesh.visible=false;mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return mesh;
  }
  const fragments=pool('CHOC / ÉCLATS',new T.OctahedronGeometry(1),{},48);
  const papers=pool('CHOC / PIÈCES JOINTES',documentGeometry(),{side:T.DoubleSide,vertexColors:true},6);
  const jets=pool('NITRO / RÉCÉPISSÉ',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),{
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,map:receiptTexture()
  },2);
  const batches=[fragments,papers,jets];
  const dummy=new T.Object3D(),euler=new T.Euler(0,0,0,'YXZ');
  const flat=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
  const inverse=new T.Quaternion(),direction=new T.Vector3(),forward=new T.Vector3(0,0,1);
  const camera={slide:0,lift:0,fov:0,flare:0};
  const shadows=new Set();
  let shot=null,sequence=0,cooldown=-1;

  function restoreShadows(){
    for(const shadow of shadows){
      shadow.position.set(0,.012,0);
      shadow.quaternion.copy(flat);
    }
    shadows.clear();
  }

  function reset(){
    shot=null;sequence=0;cooldown=-1;
    camera.slide=camera.lift=camera.fov=camera.flare=0;
    for(const mesh of batches){mesh.count=0;mesh.visible=false;}
    restoreShadows();
  }

  function exhaust(player,mode,time,reduced,level){
    const jet=trails[mode];
    if(!jet||reduced)return;
    const length=jet.length*(level===0?.73:1)*(.975+.025*Math.sin(time*22));
    jets.material.color.set(jet.color);
    for(let i=0;i<2;i++){
      dummy.position.set((i?1:-1)*.62,player.userData.model==='civil'?.395:.27,-2.02-length/2);
      dummy.position.applyQuaternion(player.quaternion).add(player.position);
      dummy.quaternion.copy(player.quaternion);
      dummy.scale.set(jet.width,1,length);
      dummy.updateMatrix();
      jets.setMatrixAt(i,dummy.matrix);
    }
    jets.count=2;
  }

  // Analytic flight in the local road frame. Each subsequent burst spends only
  // the remaining pool budget. The trailing pieces are shorter and darker.
  function scatter(w,age,police,level){
    if(age>=.61)return;
    const p=sample(w.s+w.speed*age*(1.025-.72*age),w.x);
    const sn=Math.sin(p.angle),cs=Math.cos(p.angle);
    const limit=level===0?10:30,cap=level===0?14:48;
    for(let i=0;i<limit && fragments.count<cap;i++){
      const t=age-i%5*.014;
      if(t<0)continue;
      const shard=i%5===4;
      const side=w.side*(i%2===0?1:-1);
      const vx=side*(4+(i*17)%21),vy=3+(i*5)%9,vz=(i*13)%17-12;
      const x=.72*side+vx*t*(1-.85*t),z=-1.85+vz*t;
      const y=.68+t*(vy-22*t);
      if(y<0)continue;
      dummy.position.set(p.x+cs*x+sn*z,p.y+y,p.z-sn*x+cs*z);
      if(shard){
        dummy.rotation.set(t*(i+7),p.angle+i*3.59,t*22+i);
        dummy.scale.set(.095,.03,.16+i*.004);
      }else{
        const dx=vx*(1-1.7*t);
        direction.set(cs*dx+sn*vz,vy-44*t,-sn*dx+cs*vz).normalize();
        dummy.quaternion.setFromUnitVectors(forward,direction);
        dummy.scale.set(.027,.027,(.34+.035*(i%7))*(1-t/.61));
      }
      dummy.updateMatrix();
      fragments.setMatrixAt(fragments.count,dummy.matrix);
      fragments.setColorAt(fragments.count++,sparkColors[shard?5+i%2:i%5]);
    }
    if(!police||level===0)return;
    for(let i=0;i<3 && papers.count<6;i++){
      const x=w.side*(.65+age*(i*4.3-2.6)),z=-1.7-age*(i+1)*1.5;
      dummy.position.set(p.x+cs*x+sn*z,p.y+1.23+age*(9+i-15*age),p.z-sn*x+cs*z);
      dummy.rotation.set(age*9+i,p.angle+age*7-i,age*14-i);
      dummy.scale.setScalar(.29);
      dummy.updateMatrix();
      papers.setMatrixAt(papers.count++,dummy.matrix);
    }
  }

  function wreck(model,w,age,police,level,reduced){
    const u=age/lifetime;
    const offset=w.side*(reduced?3.7:4.55)*(1-(1-u)**2.4);
    const yaw=w.side*(1-(1-u)**1.85)*(reduced?.34:police?2.54:1.9);
    const limit=HALF_WIDTH-1.12-.98*Math.abs(Math.sin(yaw));
    const x=clamp(w.x+offset,-limit,limit);
    const s=w.s+w.speed*age*(1.06-.55*age);
    const p=sample(s,x);
    const rock=reduced?0:Math.sin(u*Math.PI*2)*Math.exp(-u*2.7);
    const roll=-w.side*rock*.77,pitch=rock*.14;
    const lift=Math.abs(Math.sin(roll))+.2*Math.abs(rock)+Math.abs(Math.sin(pitch))*2;
    model.visible=true;
    model.position.set(p.x,p.y+lift,p.z);
    model.quaternion.setFromEuler(euler.set(pitch,p.angle+yaw,roll));
    if(police)model.userData.blue.visible=model.userData.red.visible=false;
    // Keep the baked contact patch horizontal while the shell rolls over it.
    inverse.copy(model.quaternion).invert();
    for(const child of model.children)if(child.userData.cpuTextureOnly){
      shadows.add(child);
      child.position.set(0,.012-lift,0).applyQuaternion(inverse);
      child.quaternion.copy(inverse).multiply(dummy.quaternion.setFromEuler(euler.set(0,p.angle+yaw,0))).multiply(flat);
    }
    if(!reduced)scatter(w,age,police,level);
  }

  function update(r,player,cops,traffic,level,reduced,aspect){
    restoreShadows();
    for(const mesh of batches)mesh.count=0;
    camera.slide=camera.lift=camera.fov=camera.flare=0;
    const active=r.drive && (r.state==='RACE'||(r.state==='PAUSE'&&r.previous==='RACE'));
    const mode=active&&r.boosting&&r.propulsion?.mode;
    exhaust(player,mode,r.time,reduced,level);
    let pick=null,patrol=false;
    for(let group=0;group<2;group++){
      const vehicles=group?r.traffic:r.cops,models=group?traffic:cops;
      for(let i=0;i<models.length;i++){
        const car=vehicles[i];
        if(!car.disabled)continue;
        const model=models[i],w=car.wreck;
        model.visible=false;
        if(!active||!w)continue;
        const age=r.time-w.time;
        if(age<0||age>=lifetime)continue;
        wreck(model,w,age,group===0,level,reduced);
        if(!pick||pick.time<w.time){pick=w;patrol=group===0;}
      }
    }
    for(const batch of batches){
      batch.visible=batch.count>0;
      if(batch.visible)batch.instanceMatrix.needsUpdate=true;
    }
    if(fragments.visible)fragments.instanceColor.needsUpdate=true;

    // Never queue a shot to play after a danger, pause or reduced-motion switch.
    if(sequence!==r.takedownSerial){
      sequence=r.takedownSerial;
      if(pick&&!reduced&&r.time-pick.time<.27&&pick.time>=cooldown&&clearRoad(r)){
        shot={start:pick.time,side:pick.side,duration:patrol?.64:.52};
        cooldown=pick.time+1.85;
      }
    }
    if(shot&&(!active||reduced||r.time-shot.start>=shot.duration||!clearRoad(r)))shot=null;
    if(shot){
      const t=(r.time-shot.start)/shot.duration;
      const pulse=smooth(t,0,.21)*(1-smooth(t,.23,1));
      const narrow=clamp(aspect/.8,.44,1);
      camera.slide=shot.side*pulse*1.85*narrow*(1-smooth(Math.abs(r.x),3.7,6.25));
      camera.lift=pulse*.52;
      camera.fov=pulse*3;
      camera.flare=1-smooth(t,.035,.36);
    }
    if(!reduced&&mode==='collapse')camera.fov+=3;
    return camera;
  }

  return {update,reset,dispose(){
    reset();
    for(const mesh of batches){
      mesh.removeFromParent();mesh.dispose();
      mesh.geometry.dispose();mesh.material.map?.dispose();mesh.material.dispose();
    }
  }};
}
