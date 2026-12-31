import * as T from './vendor/three.module.min.js';
import {PORTAL_S} from './powertrain.js?v=fld-route-003';
import {sample} from './track.js?v=fld-route-003';

// A seamless 16.2 m tile spans the carriageway. Coarse damp patches,
// smoothed wheel tracks and aggregate are baked once; only the wetness
// multiplier changes per frame. Trilinear mipmaps keep the horizon stable.
function roadFinish(){
  const n=256, texels=new Uint8Array(n*n*4);
  let seed=127;
  const noise=Float32Array.from({length:n*n},()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  });
  const fade=x=>x*x*(3-2*x);
  function field(x,y,scale){
    const u=x*scale/n, v=y*scale/n;
    const a=Math.floor(u), b=Math.floor(v), c=(a+1)%scale, d=(b+1)%scale;
    const fx=fade(u-a), fy=fade(v-b);
    return (noise[a+b*n]*(1-fx)+noise[c+b*n]*fx)*(1-fy)
          +(noise[a+d*n]*(1-fx)+noise[c+d*n]*fx)*fy;
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=x+y*n, lateral=Math.abs(((x/n*3)%1-.5)*5.4);
    const track=1-T.MathUtils.smoothstep(Math.abs(lateral-.86),.08,.38);
    const coarse=field(x,y,5), cracks=field(x,y,34);
    const pool=T.MathUtils.smoothstep(.57*coarse+.24*field(x,y,12)+.19*cracks,.46,.78);
    const rough=211+28*(noise[i]-.5)-55*pool-21*track;
    texels.set([rough,rough,rough,255],i*4);
  }
  const map=new T.DataTexture(texels,n,n,T.RGBAFormat);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.repeat.setScalar(3/16.2);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

// Both worlds use the same road frame, including elevation and road-local X.
// Only the near clipping plane changes: points beyond the threshold retain
// precisely the same projected X/Y as in the main view.
function makePortalCamera(camera, gate) {
  const view = camera.clone();
  const normal = new T.Vector3(0,0,1).applyQuaternion(gate.quaternion);
  const cut = new T.Plane().setFromNormalAndCoplanarPoint(normal, gate.position);
  const local = new T.Plane(), row = new T.Vector4(), far = new T.Vector4();
  return () => {
    view.position.copy(camera.position);
    view.quaternion.copy(camera.quaternion);
    view.updateMatrixWorld(true);
    local.copy(cut).applyMatrix4(view.matrixWorldInverse);
    const n = local.normal;
    row.set(n.x, n.y, n.z, local.constant);
    far.set(Math.sign(n.x), Math.sign(n.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    const dot = row.dot(far);
    if (dot <= 1e-5 || local.constant >= -.3) return null;
    row.multiplyScalar(2 / dot);
    const p = view.projectionMatrix.copy(camera.projectionMatrix).elements;
    p[2]=row.x; p[6]=row.y; p[10]=row.z+1; p[14]=row.w;
    view.projectionMatrixInverse.copy(view.projectionMatrix).invert();
    return view;
  };
}

function morningSky() {
  const mat = new T.ShaderMaterial({
    side:T.BackSide, depthWrite:false,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        float h=max(0.,d.y);
        float sun=max(0.,dot(d,normalize(vec3(.48,.27,.87))));
        vec3 color=mix(vec3(.74,.67,.54),vec3(.12,.28,.52),smoothstep(.0,.62,h));
        color+=vec3(.95,.60,.25)*(.5*pow(sun,14.)+2.*pow(sun,300.));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const mesh = new T.Mesh(new T.SphereGeometry(2900,24,12),mat);
  mesh.name='MATIN / ZONE FRANCHE';
  mesh.renderOrder=10;
  return mesh;
}

// A deterministic rain volume wraps around the camera. Both endpoints share the
// same world-space seed. Projected length reflects fall speed and forward motion.
function rainVolume() {
  const data = new Float32Array(6 * 960);
  for(let i=0;i<960;i++){
    const x=(i*.618033989)%1, y=(i*.754877666)%1, z=(i*.569840296)%1;
    data.set([x,y,z,x,y,z],i*6);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(data,3));
  const tail=new Float32Array(1920);
  for(let i=1;i<tail.length;i+=2)tail[i]=1;
  geo.setAttribute('tail',new T.BufferAttribute(tail,1));
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{time:{value:0},speed:{value:0},amount:{value:0}},
    vertexShader:`
      uniform float time,speed,amount;
      attribute float tail;
      varying float opacity;
      void main(){
        vec3 volume=vec3(42.,18.,42.);
        vec3 wind=vec3(2.,-13.-6.*position.x,0.);
        vec3 rel=mod(position*volume+wind*time-cameraPosition,volume)-volume*.5;
        vec3 p=mat3(viewMatrix)*(rel-wind*tail*.017);
        p.z-=speed*.012*tail;
        opacity=(1.-tail*.8)*(.12+amount*.23)*smoothstep(1.4,4.,-p.z)*(1.-smoothstep(11.,20.,-p.z));
        gl_Position=projectionMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying float opacity;
      void main(){
        gl_FragColor=vec4(.74,.87,1.,opacity);
      }`
  });
  const mesh=new T.LineSegments(geo,mat);
  mesh.name='PLUIE / TRANSIT';
  mesh.frustumCulled=false;
  return mesh;
}

// Soft chassis occlusion and tyre contacts in one draw. Keep the shadow
// horizontal through body roll, mounted to the road tangent, not the camera.
function underbody(){
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{axle:{value:1.26}},
    vertexShader:`
      varying vec2 ground;
      void main(){
        ground=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float axle;
      varying vec2 ground;
      void main(){
        vec2 p=abs(ground);
        float body=length(max(p-vec2(.73,1.66),vec2(0.)));
        float tyre=length((p-vec2(.86,axle))*vec2(1.,.75));
        float shade=.68*(1.-smoothstep(.0,.68,body));
        shade+=.34*(1.-smoothstep(.03,.31,tyre));
        gl_FragColor=vec4(.008,.009,.017,min(1.,shade));
      }`
  });
  const group=new T.Group(),contact=new T.Mesh(new T.PlaneGeometry(3,5),mat);
  group.name='CONTACT / SOL';
  contact.rotation.x=-Math.PI/2;
  group.add(contact);
  return {group,contact};
}

function makeGate(scene,cube,plate,batch) {
  const at=sample(PORTAL_S), frame=new T.Group();
  frame.name='GUICHET / NUIT';
  frame.position.set(at.x,at.y,at.z);
  frame.rotation.y=at.angle;
  scene.add(frame);
  for(const sign of [-1,1]){
    cube(frame,sign*9,5,0,1,10,1.3,'#222c35');
    cube(frame,sign*8.46,4.8,-.4,.11,9.6,.6,'#ddff8b',true);
    for(let i=0;i<7;i++){
      cube(frame,sign*9,.7+1.25*i,-.69,.98,.44,.08,'#f59638',true).rotation.z=sign*.33;
    }
  }
  cube(frame,0,10.1,0,19,1.7,1.4,'#1b2432');
  cube(frame,0,9.21,-.3,17,.1,.7,'#ddff8b',true);
  for(const x of [-5,0,5]){
    for(const sign of [-1,1]){
      cube(frame,x+.29*sign,8.48,-.4,.88,.17,.12,'#ccff55',true).rotation.z=sign*.72;
    }
  }
  plate(frame,'NUIT / 24 H SUR 24',0,10.1,-.73,11.6,1.45,'#ddff8b','#10171e').rotation.y=Math.PI;
  batch(frame);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{image:{value:null},live:{value:false},silver:{value:1}},
    vertexShader:`
      varying vec2 panel;
      varying vec4 projected;
      void main(){
        panel=uv;
        projected=projectionMatrix*modelViewMatrix*vec4(position,1.);
        gl_Position=projected;
      }`,
    fragmentShader:`
      uniform sampler2D image;
      uniform bool live;
      uniform float silver;
      varying vec2 panel;
      varying vec4 projected;
      void main(){
        vec2 screen=.5+.5*projected.xy/projected.w;
        vec3 night=live ? texture2D(image,screen).rgb : vec3(.014,.019,.08);
        float sheen=smoothstep(.33,.51,panel.y+.2*panel.x);
        vec3 foil=mix(vec3(.17,.21,.23),vec3(.68,.77,.89),sheen);
        float seam=.14*(1.-smoothstep(.0,.016,abs(fract(panel.x*6.+.5)-.5)));
        float coat=silver*smoothstep(.08,.38,panel.y);
        vec3 color=mix(night,foil-seam,coat);
        gl_FragColor=vec4(color,live?1.:mix(.24,.94,coat));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const pane=new T.Mesh(new T.PlaneGeometry(16.95,9.3),material);
  pane.name='MIROIR / SEUIL';
  pane.position.y=4.62;
  pane.rotation.y=Math.PI;
  pane.renderOrder=1;
  frame.add(pane);
  return {frame,pane};
}

export function createTransitScene({scene,camera,renderer,sky,moon,hemi,key,road,cube,plate,batch,player}){
  const sun=morningSky(), rain=rainVolume();
  const finish=roadFinish(), legacyFinish=road.roughnessMap;
  const {group,contact}=underbody();
  scene.add(sun,rain,group);
  const {frame,pane}=makeGate(scene,cube,plate,batch);
  const uniforms=pane.material.uniforms;
  const portalCamera=makePortalCamera(camera,frame);
  const nightFog=new T.Color('#181329'),dayFog=new T.Color('#dbd1c0');
  const counts=[260,540,960];
  let target=null, failed=false, lastPreview=-Infinity, calls=0, triangles=0;
  function lighting(day){
    sun.visible=day;
    sky.mesh.visible=moon.visible=!day;
    hemi.color.set(day?'#dceaff':'#b7c0ed');
    hemi.groundColor.set(day?'#a08067':'#252033');
    hemi.intensity=day?2.85:2.5;
    key.color.set(day?'#ffdab2':'#bbb3ff');
    key.intensity=day?3.4:1.7;
  }
  function releaseTarget(){
    target?.dispose();
    target=null;
    uniforms.image.value=null;
    lastPreview=-Infinity;
  }
  function preview(r,level,distance){
    if(level<2 || failed || !renderer.setRenderTarget || !renderer.getRenderTarget) return false;
    const view=portalCamera();
    if(!view)return false;
    const width=Math.round(448*Math.min(camera.aspect,1));
    const height=Math.round(448*Math.min(1/camera.aspect,1));
    if(!target)target=new T.WebGLRenderTarget(width,height,{generateMipmaps:false});
    else if(target.width!==width||target.height!==height){
      target.setSize(width,height);
      lastPreview=-Infinity;
    }
    // A single non-recursive destination view. No second update of the game,
    // vehicle animation, camera smoothing, particles or simulation clock.
    if(r.time>=lastPreview && r.time-lastPreview<(distance>65 ? .05 : 1/60-.001))return true;
    const previous=renderer.getRenderTarget();
    try{
      frame.visible=false;
      lighting(false);
      scene.fog.color.copy(nightFog);
      scene.background.copy(nightFog).multiplyScalar(.43);
      renderer.setRenderTarget(target);
      renderer.render(scene,view);
      calls=renderer.info.render?.calls??0;
      triangles=renderer.info.render?.triangles??0;
      uniforms.image.value=target.texture;
      lastPreview=r.time;
      return true;
    } catch(error){
      failed=true;
      console.warn('Vue de nuit indisponible, passage en verre teinté.',error);
      releaseTarget();
      return false;
    } finally{
      renderer.setRenderTarget(previous);
      frame.visible=true;
      lighting(true);
      scene.fog.color.copy(dayFog);
      scene.background.copy(dayFog);
    }
  }
  return {
    get calls(){return calls;},
    get triangles(){return triangles;},
    update(r,level,reduced){
      calls=triangles=0;
      group.visible=!!r.drive&&player.visible;
      if(group.visible){
        group.position.copy(player.position);
        group.rotation.set(player.rotation.x,player.rotation.y,0);
        contact.material.uniforms.axle.value=player.userData.wheelbase*.5;
      }
      const day=r.reality==='day', distance=PORTAL_S-r.s;
      const wet=r.weather?.wetness??0, amount=r.weather?.rain??0;
      road.roughnessMap=r.drive?finish:legacyFinish;
      road.roughness=r.drive ? .97-.59*wet : .74;
      road.color.set(day?'#ccd5e2':'#a3a5b3').multiplyScalar(1-.38*wet);
      road.envMapIntensity=1+wet*1.65;
      rain.visible=amount>0&&!reduced;
      if(rain.visible){
        const u=rain.material.uniforms;
        u.time.value=r.time;u.speed.value=r.speed;u.amount.value=amount;
        rain.geometry.setDrawRange(0,2*Math.floor(counts[level]*amount));
      }
      lighting(day);
      if(day){
        scene.fog.color.copy(dayFog);
        scene.background.copy(dayFog);
        sun.position.copy(camera.position);
      }else if(r.reality==='night' && distance>-60){
        scene.fog.color.copy(nightFog);
        scene.background.copy(nightFog).multiplyScalar(.43);
      }
      scene.fog.density+=amount*.0008;
      frame.visible=!!r.drive && distance<275 && distance>-45;
      pane.visible=day && distance>0;
      uniforms.silver.value=T.MathUtils.smoothstep(distance,58,150);
      uniforms.live.value=frame.visible && pane.visible && distance<145 && preview(r,level,distance);
      if(target&&!uniforms.live.value)releaseTarget();
      return !frame.visible||!pane.visible?'off':uniforms.live.value?'night-view':'glass';
    },
    dispose(){
      releaseTarget();
      frame.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
      group.removeFromParent();
      for(const m of [sun,rain,pane,contact]){m.removeFromParent();m.geometry.dispose();m.material.dispose();}
      frame.removeFromParent();finish.dispose();
    }
  };
}
