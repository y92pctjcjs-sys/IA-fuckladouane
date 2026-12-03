import * as T from '../vendor/three.module.min.js';
import {createDesignedVehicle} from '../vehicle-designs.js?v=fld-route-003';
import {setVehicleDetail} from '../vehicle-detail.js?v=fld-route-003';
import {patrolSkin, skinsFor} from '../vehicle-skins.js?v=fld-route-003';
import {environmentTexture, softTexture} from '../materials.js?v=fld-route-003';
import {setMasteryRims} from '../mastery-rims.js?v=motor-club-3';
import {createQuality} from '../quality.js?v=fld-route-003';
import {cityLandmark} from './architecture.js';
import {buildScenery} from './scenery.js?v=duel-89-1';
import {PLAYER_ID,RIVAL_ID} from './duel.js';
import {clamp, separation} from './track.js';

export function createScene(canvas, track, appearance, rims = false) {
  const renderer = new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
  // The canvas keeps its WebGL context when moving from one circuit to another.
  renderer.resetState();
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const {weather,duel} = track;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const circuit = track.kind === 'circuit';
  renderer.toneMappingExposure = weather.blackout ? .87 : duel ? 1.03 : 1.17;
  const scene = new T.Scene();
  const fogDensity = weather.fogDensity ?? (weather.wet ? .0077 : .0047);
  scene.fog = new T.FogExp2(track.fog,fogDensity);
  scene.environment = environmentTexture();
  const camera = new T.PerspectiveCamera(56,1,.28,680);
  const resources = new Set();
  let disposed = false;
  const own = resource => {
    if (disposed) resource.dispose();
    else resources.add(resource);
    return resource;
  };
  const quality = createQuality('auto');
  let mode = '', bufferRatio = 1, portrait = false, centered = false;
  const colors = {
    circuit:['#0d0f24','#402c47','#c6abff'],
    tunnel:['#16102a','#4d2e56','#e5b3ff'],
    rain:['#121d2b','#324955','#aadbff'],
    city:['#1a112e','#934862','#ffd2b8']
  };
  const [zenith,horizon,moonColor] = (weather.sky ?? colors[track.kind]).map(color => new T.Color(color));
  const backdrop = own(new T.DataTexture(new Uint8Array([0,0,0,255]),1,1));
  backdrop.needsUpdate = true;
  const sky = new T.Mesh(own(new T.SphereGeometry(630,22,14)),own(new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{zenith:{value:zenith},horizon:{value:horizon},moon:{value:moonColor},
      day:{value:Number(Boolean(weather.dawn))}, art:{value:backdrop}, artMix:{value:0},
      artAngle:{value:track.kind === 'city' ? .61 : .20}},
    vertexShader:`
      varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
    `,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 zenith,horizon,moon;
      uniform float day,artMix,artAngle;
      uniform sampler2D art;
      void main(){
        vec3 n=normalize(direction);
        float h=clamp(n.y,0.,1.);
        vec3 color=mix(horizon,zenith,smoothstep(-.12,.46,n.y));
        float haze=sin(n.x*14.+sin(n.z*10.)+n.y*50.)*sin(n.z*15.+n.y*19.);
        color+=horizon*max(0.,haze)*(1.-smoothstep(.03,.42,abs(h-.12)))*.24;
        float longitude=atan(n.x,n.z)/6.2831853;
        float v=.41+n.y*2.25;
        float band=smoothstep(.04,.21,v)*(1.-smoothstep(.66,.98,v));
        vec3 landscape=texture2D(art,vec2(longitude+artAngle,clamp(v,0.,1.))).rgb;
        landscape=landscape*(1.15+day*.45)+horizon*(.08+day*.32);
        color=mix(color,landscape,artMix*band);
        float d=distance(n,normalize(vec3(.32,mix(.23,.095,day),.91)));
        color+=moon*(1.-smoothstep(.020,.022,d))*.86+moon*exp(-d*19.)*.24;
        vec2 cell=floor(vec2(atan(n.x,n.z),n.y)*283.);
        float star=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
        color+=moon*step(.998,star)*smoothstep(.06,.32,h)*.60*(1.-day);
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }
    `
  })));
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.add(new T.HemisphereLight(weather.dawn ? '#ffd0aa' : '#d4d7ff','#373044',weather.blackout ? 1.55 : 2.4));
  const key = new T.DirectionalLight(weather.wet ? '#b1e4ff' : weather.dawn ? '#ffd9a1' : '#f9c4e6',weather.blackout ? 1.2 : 2.65);
  key.position.set(-80,110,-40);
  scene.add(key);
  const rim = new T.DirectionalLight('#7a91ff',1.25);
  rim.position.set(45,34,40);
  scene.add(rim);

  const horizonFile = track.kind === 'city' ? 'horizon-city.webp' : 'horizon-ridge.webp';
  const horizonReady = new T.TextureLoader().loadAsync(new URL('./assets/' + horizonFile,import.meta.url).href).then(texture => {
    own(texture);
    if (disposed) return;
    texture.colorSpace = T.SRGBColorSpace;
    texture.wrapS = T.MirroredRepeatWrapping;
    sky.material.uniforms.art.value = texture;
    sky.material.uniforms.artMix.value = weather.fogDensity ? .48 : .86;
  }).catch(() => { /* Keep the procedural sky available if the image cannot load. */ });

  const course = buildScenery(scene,track,own);
  const detailed = [];
  const drivers = duel ? [PLAYER_ID,RIVAL_ID] : Array.from({length:10},(_,i) => i);
  const liveries = skinsFor('fld');
  for (const i of drivers) {
    const rivalSkin = appearance.fld === 'cursed' ? 'seraph' : 'cursed';
    const chosen = i === PLAYER_ID ? appearance.fld : duel ? rivalSkin : liveries[i%liveries.length].id;
    const car = createDesignedVehicle('fld',0,chosen);
    if (i === PLAYER_ID && rims) setMasteryRims(car,true);
    car.visible = false;
    scene.add(car);
    detailed[i] = car;
  }
  const marked = Array.from({length:duel ? 1 : 2},(_,i) => {
    const patrol = createDesignedVehicle('cop',0,patrolSkin(appearance,i));
    patrol.visible = false;
    scene.add(patrol);
    return patrol;
  });
  const plane = own(new T.PlaneGeometry(1,1));
  const box = own(new T.BoxGeometry(1,1,1));
  const lowPaint = own(new T.MeshLambertMaterial());
  const lowGlass = own(new T.MeshLambertMaterial({color:'#1d2434'}));
  const tailMat = own(new T.MeshBasicMaterial({color:'#ff545f',toneMapped:false}));
  const darkWheel = own(new T.MeshLambertMaterial({color:'#151526'}));
  const shellColors = ['#9ca5c0','#a171b1','#c84c77','#6caac1','#d3865d','#9089ab'].map(color => new T.Color(color));
  const chassis = new T.Object3D();
  const partMatrix = new T.Matrix4();
  const coarse = [
    [lowPaint,0,.53,0,1.98,.49,4.0],[lowGlass,0,.91,-.12,1.44,.38,1.66],
    [darkWheel,-.86,.26,0,.26,.56,3.04],[darkWheel,.86,.26,0,.26,.56,3.04],
    [tailMat,-.61,.62,-2.015,.49,.063,.029],[tailMat,.61,.62,-2.015,.49,.063,.029]
  ].map(([material,x,y,z,w,h,d]) => {
    const mesh = own(new T.InstancedMesh(box,material,9));
    const local = new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z);
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return {mesh,local,colored:material === lowPaint};
  });

  function floorLight(color, opacity) {
    const mat = own(new T.MeshBasicMaterial({map:softTexture('glow'),color,opacity,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
    const m = new T.Mesh(plane,mat);
    scene.add(m);
    m.rotation.order = 'YXZ';
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  const headlights = [-1,1].map(side => {
    const light = floorLight('#e4e6ff',weather.blackout ? .63 : .32);
    light.scale.set(4.9,28,1);
    return {side,light};
  });
  const beacon = floorLight(duel ? '#a069ff' : '#677fff',.46);
  beacon.scale.set(15,18,1);
  const tailGlows = weather.wet ? Array.from({length:10},() => {
    const glow = floorLight('#ff3e59',.43);
    glow.scale.set(2.4,8.5,1);
    return glow;
  }) : [];

  let rain;
  if (weather.rain) {
    const n = Math.round(155*weather.rain), positions = new Float32Array(n*6);
    const drops = Array.from({length:n},(_,i) => ({
      x:(Math.sin(i*12.98)*226.2%1)*22,
      y:(Math.cos(i*8.771)*462.4%1+1)*8,
      z:(Math.sin(i*2.174)*272.1%1+1)*26,
      size:.21+(i%11)*.043
    }));
    const shape = own(new T.BufferGeometry());
    shape.setAttribute('position',new T.BufferAttribute(positions,3));
    const streaks = new T.LineSegments(shape,own(new T.LineBasicMaterial({color:'#b8d7f0',transparent:true,opacity:Math.min(.53,.38*weather.rain),depthWrite:false})));
    streaks.frustumCulled = false;
    scene.add(streaks);
    rain = {drops,positions,streaks};
  }

  let fireworks, cityShot;
  if (track.kind === 'city') {
    const direction = track.reverse ? -1 : 1;
    const overlook = track.sample(66*direction,-14*direction);
    const tower = track.sample(cityLandmark.s*direction,cityLandmark.x*direction);
    cityShot = {
      eye:new T.Vector3(overlook.x,overlook.y+11.3,overlook.z),
      focus:new T.Vector3(tower.x,tower.y+cityLandmark.focusHeight,tower.z)
    };
    const n = 220, position = new Float32Array(n*3), color = new Float32Array(n*3);
    const bursts = [[98,92,55,'#ffb56e'],[143,114,64,'#ff72c8'],[158,137,53,'#8bd9ff'],[105,111,65,'#f9d99d']];
    const sparks = Array.from({length:n},(_,i) => {
      const batch = i%bursts.length, [s,x,y,hex] = bursts[batch];
      new T.Color(hex).toArray(color,i*3);
      return {p:track.sample(s*direction,x*direction),y,delay:.9+batch*.59,speed:9 + i%13 * 1.2,
        a:i*2.39996,vertical:(i%37)/18-1};
    });
    const geometry = own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.BufferAttribute(position,3));
    geometry.setAttribute('color',new T.BufferAttribute(color,3));
    const particles = new T.Points(geometry,own(new T.PointsMaterial({vertexColors:true,
      map:softTexture('glow'),size:3.1,opacity:.95,transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false})));
    particles.frustumCulled = false;
    particles.visible = false;
    scene.add(particles);
    fireworks = {particles,position,sparks};
  }

  function resize(force = false) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    portrait = h > w;
    const pixelCap = mode === 'pixel' ? 350000 : mode === 'hd' ? 2550000 : 1400000;
    const intention = mode === 'pixel' ? Math.min(.58,475/Math.max(w,h)) : mode === 'hd' ? 2 : quality.ratio;
    const dpi = Math.min(window.devicePixelRatio || 1,intention,Math.sqrt(pixelCap/(w*h)));
    bufferRatio = dpi;
    if (force || Math.abs(canvas.width-w*dpi) > 1 || Math.abs(canvas.height-h*dpi) > 1) {
      renderer.setPixelRatio(dpi);
      renderer.setSize(w,h,false);
      camera.aspect = w/h;
      camera.fov = portrait ? 65 : 56;
      camera.updateProjectionMatrix();
    }
  }

  const target = new T.Vector3(), look = new T.Vector3();
  const gantries = track.structures.map(([node]) => track.nodes[node]);
  function draw(race, dt) {
    resize(quality.update(Math.min(dt,.15),race.state === 'RACE'));
    const reduced = reducedMotion.matches;
    const p = race.player, finish = cityShot && (race.state === 'ARRIVAL' || race.cinematic > 0);
    const reveal = finish && reduced ? 1 : finish ? T.MathUtils.smoothstep(race.cinematic,.50,2.38) : 0;
    const chaseFov = (portrait ? 65 : 56) + (reduced ? 0 : clamp((p.speed-32)/7,0,6));
    const fov = T.MathUtils.lerp(chaseFov,portrait ? 55 : 48,reveal);
    if (Math.abs(camera.fov-fov) > .3 || reveal === 1) {
      camera.fov += (fov-camera.fov)*Math.min(1,.22+dt);
      camera.updateProjectionMatrix();
    }
    const cameraSide = p.x * (duel ? .28 : .50);
    const back = (circuit ? (portrait ? (duel ? 13.2 : 10.8) : 9.5) : (portrait ? 13.7 : 12.7))
      + (reduced ? 1.8 : p.speed * .056);
    const cameraS = p.s-back;
    const rear = track.sample(cameraS,cameraSide);
    const ahead = track.sample(p.s+(portrait ? 34 : 40),cameraSide);
    const inside = track.inside(cameraS+31) || track.inside(cameraS-12);
    const gateDistance = Math.min(...gantries.map(s => Math.abs(separation(s,cameraS,track.length))));
    const clearance = inside ? 0 : T.MathUtils.smoothstep(gateDistance,12,52);
    const raised = portrait ? 7.4 : 6.2;
    const height = circuit ? T.MathUtils.lerp(3.35,portrait ? 5.3 : 4.65,clearance) : T.MathUtils.lerp(4.65,raised,clearance);
    target.set(rear.x,rear.y+height,rear.z);
    if (finish) target.lerp(cityShot.eye,reveal);
    const alpha = centered ? 1 - Math.exp(-Math.max(.011,dt)*12) : 1;
    camera.position.lerp(target,alpha);
    target.set(ahead.x,ahead.y+1.12,ahead.z);
    if (finish) target.lerp(cityShot.focus,reveal);
    look.lerp(target,alpha);
    camera.lookAt(look);
    centered = true;
    sky.position.copy(camera.position);
    scene.fog.density = T.MathUtils.lerp(fogDensity,Math.min(fogDensity,.0053),reveal);
    const compact = mode === 'pixel' || (mode === 'adaptive' && quality.level === 0);
    course.update(reveal > .5 ? 0 : p.s,compact,race.time,reduced);
    let coarseCount = 0;

    for (const car of race.pack) {
      const gap = separation(car.s,p.s,track.length);
      const far = car !== p && (Math.abs(gap) > (compact ? 15 : 48) || Math.abs(car.x-p.x) > track.width * 1.65);
      const visible = gap > -38 && gap < 264 && (!finish || car === p || gap > 7);
      const mesh = far ? chassis : detailed[car.id];
      detailed[car.id].visible = visible && !far;
      if (!visible) {
        if (tailGlows[car.id]) tailGlows[car.id].visible = false;
        continue;
      }
      if (!far) {
        setVehicleDetail(mesh,car !== p && (gap > 23 || compact));
        for (const wheel of mesh.userData.wheels) {
          wheel.rolling.rotation.x = (wheel.rolling.rotation.x+car.speed*dt/.363)%(Math.PI*2);
          if (wheel.front) wheel.steering.rotation.y = -car.steer*.27;
        }
        mesh.userData.flame.visible = car.boost && race.state === 'RACE';
      }
      const at = track.sample(car.s,car.x);
      mesh.position.set(at.x,at.y+.04,at.z);
      mesh.rotation.set(-at.pitch,at.angle-car.steer*.085-(car.drift || 0)*car.steer*.2,car.steer*.032,'YXZ');
      if (far) {
        chassis.updateMatrix();
        for (const part of coarse) {
          part.mesh.setMatrixAt(coarseCount,partMatrix.multiplyMatrices(chassis.matrix,part.local));
          if (part.colored) part.mesh.setColorAt(coarseCount,shellColors[car.id%shellColors.length]);
        }
        coarseCount++;
      }
      const reflection = tailGlows[car.id];
      if (reflection) {
        const surface = track.sample(car.s-5,car.x);
        reflection.visible = visible && car !== p && gap < 135;
        reflection.position.set(surface.x,surface.y+.056,surface.z);
        reflection.rotation.y = surface.angle;
        reflection.rotation.x = -Math.PI/2 - surface.pitch;
        reflection.material.opacity = car.braking ? .63 : .35;
      }
    }
    for (const part of coarse) {
      part.mesh.count = coarseCount;
      if (!coarseCount) continue;
      part.mesh.instanceMatrix.needsUpdate = true;
      if (part.colored) part.mesh.instanceColor.needsUpdate = true;
    }
    for (const {side,light} of headlights) {
      const head = track.sample(p.s+11,p.x*.90+side*1.14);
      light.position.set(head.x,head.y+.049,head.z);
      light.rotation.y = head.angle+side*.033;
      light.rotation.x = -Math.PI/2 - head.pitch;
    }
    marked.forEach((mesh,i) => {
      const patrol = race.patrols[i];
      const distance = p.s - patrol.s;
      mesh.visible = patrol.active && distance < 45 && !finish;
      if (!mesh.visible) return;
      const at = track.sample(patrol.s,patrol.x);
      mesh.position.set(at.x,at.y+.04,at.z);
      mesh.rotation.set(-at.pitch,at.angle,0,'YXZ');
      setVehicleDetail(mesh,compact || distance > 29);
      mesh.userData.blue.visible = reduced || Math.floor(race.time*9)%2 === 0;
      mesh.userData.red.visible = !mesh.userData.blue.visible;
    });
    const pressure = duel && race.state === 'COUNTDOWN' ? 65 : race.pressure;
    beacon.visible = !finish && pressure > 30;
    if (beacon.visible) {
      const spill = track.sample(p.s-5,p.x*.50);
      beacon.position.set(spill.x,spill.y+.058,spill.z);
      beacon.rotation.y = spill.angle;
      beacon.material.opacity = pressure/210*(reduced ? .64 : .55+.34*Math.sin(race.time*17)**2);
    }
    if (rain) {
      const count = compact || reduced ? Math.min(Math.round(62*weather.rain),rain.drops.length) : rain.drops.length;
      const origin = track.sample(p.s+20,p.x);
      for (let i=0;i<count;i++) {
        const {x,y,z,size} = rain.drops[i];
        const vx = (x*.92+race.time*.79)%22;
        const vy = (y+(10000-race.time)*10)%15;
        const vz = (z+(10000-race.time)*(5+p.speed*.2))%50;
        rain.positions.set([origin.x+vx,origin.y+vy,origin.z+vz,origin.x+vx+.12,origin.y+vy-size,origin.z+vz-.17],i*6);
      }
      rain.streaks.geometry.setDrawRange(0,count*2);
      rain.streaks.geometry.attributes.position.needsUpdate = true;
    }
    if (fireworks) {
      fireworks.particles.visible = finish && !reduced;
      if (finish && !reduced) {
        fireworks.sparks.forEach(({p,y,delay,speed,a,vertical},i) => {
          const t = race.cinematic-delay;
          const radius = Math.max(0,t)*speed;
          fireworks.position.set([p.x+Math.cos(a)*radius,
            t<0||t>1.8 ? -1000 : p.y+y+vertical*radius-4.3*t*t,
            p.z+Math.sin(a)*radius],i*3);
        });
        fireworks.particles.geometry.attributes.position.needsUpdate = true;
      }
    }
    renderer.render(scene,camera);
  }

  return {ready:Promise.all([course.ready,horizonReady]), draw, reset() {centered=false;}, setMode(value) {
    mode = value;
    canvas.classList.toggle('pixel',mode === 'pixel');
    quality.setMode(mode === 'adaptive' ? 'auto' : mode === 'pixel' ? 'eco' : 'high');
    resize(true);
  }, get stats() {
    return {fps:quality.fps, ratio:bufferRatio, draws:renderer.info.render.calls,
      triangles:renderer.info.render.triangles, geometries:renderer.info.memory.geometries, textures:renderer.info.memory.textures, width:canvas.width, height:canvas.height};
  }, dispose() {
    disposed = true;
    for (const resource of resources) resource.dispose();
    resources.clear();
    renderer.dispose();
  }};
}
