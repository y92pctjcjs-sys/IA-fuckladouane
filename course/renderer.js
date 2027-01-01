import * as T from './vendor/three.module.min.js';
import {victoryPose,victoryShot,victorySample,createVictoryTail} from './victory-drive.js?v=oculaire-victory-006';
import {createVictoryRoad} from './victory-road.js?v=oculaire-victory-006';
import {sample, LENGTH, BLOCKADES, STAGES, stageAt, sectorAt} from './track.js?v=fld-route-003';
import {setMasteryRims} from './mastery-rims.js?v=motor-club-3';
import {createTransitScene} from './transit-scene.js?v=fld-route-003';
import {createFleetVehicle} from './fleet.js?v=fld-route-003';
import {createVehicle,animateVehicle} from './models.js?v=fld-route-003';
import {asphaltMaterial,industrialMaterial,facadeMaterial,surface,environmentTexture,softTexture} from './materials.js?v=fld-route-003';
import {createDrivingEffects} from './effects.js?v=fld-route-003';
import {createImpactView} from './impact-view.js?v=genesis-7a';
import {industrialDetail,tunnelDetail,lightPool,borderDetail,openDetail,controlDetail} from './scenery.js?v=fld-route-003';
import {createDigitalSky} from './sky.js?v=fld-route-003';
import {createQuality} from './quality.js?v=fld-route-003';
import {addRoadPosters} from './posters.js?v=fld-route-003';
import {patrolSkin} from './vehicle-skins.js?v=fld-route-003';
import {setVehicleDetail} from './vehicle-detail.js?v=fld-route-003';
import {resetRoadPrototype} from './road-vehicles.js?v=fld-route-003';
import {industrialPrototype} from './design-scenery.js?v=fld-route-003';
import {createOculaire} from './oculaire.js?v=fld-route-003';
import {landscapeChunk,setLandscapeDetail,curvedRails} from './world-landscape.js?v=fld-route-003';
import {addWorldLandmarks} from './world-landmarks.js?v=fld-route-003';
import {SHORTCUT,driveSample,distanceToShortcut} from './route-options.js?v=fld-route-003';
import {createShortcutScenery,createDebrisScenery} from './route-assets.js?v=fld-route-003';
const box = new T.BoxGeometry(1, 1, 1);
const planeGeometry=new T.PlaneGeometry(1,1);
const mats = new Map();
function material(color, glow = false) {
  const key = color + ':' + glow;
  if (!mats.has(key)) mats.set(key, glow ? new T.MeshBasicMaterial({color,toneMapped:false}) : new T.MeshLambertMaterial({color}));
  return mats.get(key);
}
function cube(parent, x, y, z, w, h, d, color, glow = false) {
  const mesh = new T.Mesh(box, material(color, glow));
  mesh.position.set(x, y, z); mesh.scale.set(w, h, d); parent.add(mesh); return mesh;
}
const labelCache = new Map();
function label(text, color = '#d4ff4f', bg = '#151121') {
  const key = text + color + bg;
  if (!labelCache.has(key)) {
    const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
    const c = canvas.getContext('2d'); c.fillStyle = bg; c.fillRect(0, 0, 512, 128);
    c.strokeStyle = color; c.lineWidth = 5; c.strokeRect(3, 3, 506, 122);
    c.fillStyle = color; c.font = '900 50px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 256, 66, 480);
    const tex = new T.CanvasTexture(canvas); tex.colorSpace = T.SRGBColorSpace;
    labelCache.set(key, new T.MeshBasicMaterial({map: tex, side: T.DoubleSide}));
  }
  return labelCache.get(key);
}
function plate(parent, text, x, y, z, w, h, color, bg) {
  const m = new T.Mesh(planeGeometry, label(text, color, bg));
  m.scale.set(w,h,1);m.position.set(x, y, z); parent.add(m); return m;
}
// Bake repeated static meshes into shared instanced draws; moving lights stay separate.
function batch(root, exclude = new Set()) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert(), buckets = new Map();
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || exclude.has(mesh)) return;
    const key = mesh.geometry.uuid + mesh.material.uuid;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(mesh);
  });
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const instanced = new T.InstancedMesh(meshes[0].geometry, meshes[0].material, meshes.length);
    meshes.forEach((mesh, i) => { instanced.setMatrixAt(i, inverse.clone().multiply(mesh.matrixWorld)); mesh.removeFromParent(); });
    instanced.instanceMatrix.needsUpdate = true;
    root.add(instanced);
  }
}
function car(kind='fld',variant=0,skin='') {
  return batchVehicle(createVehicle(kind,variant,skin));
}
function batchVehicle(vehicle){
  if(vehicle.userData.staticBatched)return vehicle;
  const exclude=new Set([vehicle.userData.flame,vehicle.userData.blue,vehicle.userData.red]);
  for(const signal of [vehicle.userData.blue,vehicle.userData.red]){if(signal?.isGroup)batch(signal);signal?.traverse(n=>exclude.add(n));}
  for(const wheel of vehicle.userData.wheels)wheel.steering.traverse(n=>exclude.add(n));
  batch(vehicle,exclude);return vehicle;
}
function positionOn(object, s, lateral = 0, height = 0, yaw = 0, branch = null) {
  const p = driveSample(s, lateral,branch); object.position.set(p.x, p.y + height, p.z); object.rotation.y = p.angle + yaw; object.rotation.x=-Math.atan((driveSample(s+2,0,branch).y-driveSample(Math.max(0,s-2),0,branch).y)/(4*(branch?SHORTCUT.length/(SHORTCUT.exit-SHORTCUT.entry):1)));
}
function ribbon(start,end,l,r,height,color){
  const vertices=[],indices=[],uvs=[],columns=r-l>100&&start>2800&&start<4720?12:1;
  let row=0;
  for(let s=start;s<=end+.01;s+=4,row++)for(let col=0;col<=columns;col++){
    const lateral=l+(r-l)*col/columns,p=sample(s,lateral);vertices.push(p.x,p.y+height,p.z);uvs.push((lateral-l)/3,s/3);
    if(row&&col){
      if(columns>1){const centre=sample(s-2,l+(r-l)*(col-.5)/columns);if(distanceToShortcut(centre.x,centre.z)<16)continue;}
      const a=(row-1)*(columns+1)+col-1,b=a+1,c=a+columns+1,d=c+1;indices.push(a,c,b,b,c,d);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.computeVertexNormals();geo.userData.chunkOwned=true;
  const mesh=new T.Mesh(geo,typeof color==='string'?material(color):color);mesh.material.side=T.DoubleSide;return mesh;
}
function wallRibbon(start,end,lateral,bottom,top,mat){
 const vertices=[],indices=[],uvs=[];let i=0;
 for(let s=start;s<=end;s+=4){const p=sample(s,lateral);vertices.push(p.x,p.y+bottom,p.z,p.x,p.y+top,p.z);uvs.push(s/8,0,s/8,(top-bottom)/8);if(i)indices.push(i-2,i,i-1,i-1,i,i+1);i+=2;}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geo.computeVertexNormals();geo.userData.chunkOwned=true;mat.side=T.DoubleSide;return new T.Mesh(geo,mat);
}
function person(parent,x,z,jacket) {
  const g=new T.Group();parent.add(g);g.position.set(x,0,z);
  const sleeve=new T.CapsuleGeometry(.12,.4,2,7),leg=new T.CapsuleGeometry(.115,.6,2,7);
  for(const side of[-1,1]){
    const l=new T.Mesh(leg,surface('#252433',.9));l.position.set(side*.14,.52,0);g.add(l);
    cube(g,side*.14,.09,.05,.23,.16,.4,'#161721');
    const arm=new T.Mesh(sleeve,surface(jacket,.95));arm.position.set(side*.37,1.21,0);arm.rotation.z=side*.08;g.add(arm);
    const hand=new T.Mesh(new T.SphereGeometry(.078,8,6),surface('#c69982',.96));hand.position.set(side*.40,.87,.01);g.add(hand);
  }
  const torso=new T.Mesh(new T.CylinderGeometry(.28,.31,.65,8),surface(jacket,.93));torso.position.y=1.23;torso.scale.z=.68;g.add(torso);
  const head=new T.Mesh(new T.SphereGeometry(.20,12,8),surface('#d1a389',.96));head.position.y=1.78;head.scale.z=.91;g.add(head);
  const hair=new T.Mesh(new T.SphereGeometry(.205,12,6,0,Math.PI*2,0,Math.PI*.48),surface('#29222c',.95));hair.position.y=1.8;g.add(hair);
  for(const side of[-1,1])cube(g,side*.065,1.80,.177,.027,.023,.015,'#332b33');
  return g;
}
export function createRenderer(canvas, reduced = false, makeRenderer = options => new T.WebGLRenderer(options), qualityMode='auto', appearance={fld:'nightrunner',cop:'mixed'}, assets={}) {
  const quality=createQuality(qualityMode);
  const renderer = makeRenderer({canvas, antialias: false, powerPreference: 'default'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1,quality.ratio)); renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
  const scene = new T.Scene(); scene.background = new T.Color('#0b0a1c'); scene.fog = new T.FogExp2('#17162b', .004); scene.environment=environmentTexture();
  const camera = new T.PerspectiveCamera(62, 1, .3, 4200);
  const inspectionCamera=camera.clone();let inspectionAngle=null;
  const sky=createDigitalSky(scene,reduced);
  const hemi=new T.HemisphereLight('#b7c0ed', '#252033', 2.5);
  scene.add(hemi);
  const moonLight = new T.DirectionalLight('#bbb3ff', 1.7); moonLight.position.set(-80, 120, 20); scene.add(moonLight);
  const moon = new T.Mesh(new T.SphereGeometry(21, 16, 12), material('#d6cdeb', true)); moon.position.set(-190, 180, 500); scene.add(moon);
  // One material instance per scene. Its texture maps are shared, its weather
  // is not. The chassis straddles s=0 at rest, so extend the actual road behind it.
  const road=asphaltMaterial().clone();
  const apron=new T.Group();scene.add(apron);
  const approach=new T.PlaneGeometry(16.2,32);
  const uv=approach.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*5.4,(uv.getY(i)-1)*32/3);
  const runway=new T.Mesh(approach,road);
  runway.rotation.x=-Math.PI/2;runway.position.z=-16;apron.add(runway);
  for(const side of [-1,1]){
    cube(apron,side*7.77,.02,-16,.25,.03,32,'#c7b5d1');
    for(let i=0;i<3;i++)cube(apron,side*2.65,.04,-1-i*12,.14,.025,i===0?2:4,'#a8a7ad');
  }
  batch(apron);
  const CHUNK_SIZE=80,CHUNK_COUNT=10;
  const chunks=Array.from({length:CHUNK_COUNT},()=>{const g=new T.Group();scene.add(g);return {s:-Infinity,g};});
  function releaseChunk(g){
    const geometries=new Set();g.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry?.userData.chunkOwned)geometries.add(o.geometry);});
    for(const geometry of geometries)geometry.dispose();g.clear();
  }
  function fillChunk(chunk,s){
    releaseChunk(chunk.g);chunk.s=s;const g=chunk.g;g.userData.chunkStart=s;g.name='TRONÇON / '+s;
    g.add(ribbon(s, s + 80, -120, 120, -.22, '#171624'));
    g.add(ribbon(s, s + 80, -8.1, 8.1, 0, road));
    g.add(ribbon(s, s + 80, -7.9, -7.65, .035, '#c7b5d1'));
    g.add(ribbon(s, s + 80, 7.65, 7.9, .035, '#c7b5d1'));
    for (let d = s; d < s + 80; d += 12) {
      for (const lateral of [-2.65, 2.65]) { const mark = new T.Group(); g.add(mark); positionOn(mark, d, lateral, .045); cube(mark, 0, 0, 0, .14, .025, 4, '#a8a7ad'); }
    }
    curvedRails(g,s);
    for (const side of [-1, 1]) {
      if (side === 1 && s >= LENGTH) continue; // Open station access beyond the border.
      for (let d = 0; d < 80; d += 20) {
        const p = new T.Group(); g.add(p); positionOn(p, s + d, side * 9.3);
        cube(p, 0, .75, 0, .15, 1.5, .2, '#393346'); cube(p, 0, 1.35, 0, .16, .19, .3, side < 0 ? '#b88fff' : '#d0f46b', true);
      }
    }
    const stage=stageAt(Math.min(LENGTH-1,s+40));
    const tunnel=stage.kind==='tunnel';
    // The final OMERTA boundary is inside an 80 m chunk: keep its actual 7.4 km end.
    const tunnelStage=STAGES.find(x=>x.kind==='tunnel'),tunnelFrom=Math.max(s,tunnelStage.start),tunnelTo=Math.min(s+80,tunnelStage.end);
    if(tunnelFrom<tunnelTo){
      g.add(wallRibbon(tunnelFrom,tunnelTo,-10.1,.1,8.3,industrialMaterial('concrete')));
      g.add(wallRibbon(tunnelFrom,tunnelTo,10.1,.1,8.3,industrialMaterial('concrete')));
      const roof=ribbon(tunnelFrom,tunnelTo,-10.3,10.3,8.3,industrialMaterial('concrete'));roof.name='OMERTA / TOIT';g.add(roof);
    }
    if (tunnel) {
      const arch = new T.Group(); g.add(arch); positionOn(arch, s + 40);
      tunnelDetail(g,s,cube,positionOn);
      for(const offset of[10,30,50,70]){
        const local=new T.Group();g.add(local);positionOn(local,s+offset);
        cube(local,0,7.7,0,19.7,.08,.16,'#b97cff',true);
        cube(local,-9.6,2.2,0,.08,.16,11,'#b97cff',true);cube(local,9.6,2.2,0,.08,.16,11,'#b97cff',true);
        lightPool(local,'#a86cff',19,18);
      }
    } else {
      openDetail(g,s,stage.kind,cube,positionOn);
      if(stage.kind==='control')controlDetail(g,s,cube,positionOn);
      for (const side of [-1, 1]) {
        const p = new T.Group(); g.add(p); positionOn(p, s + 35, side * 13);
        if(stage.kind!=='open'||s%320===0){
         cube(p, 0, 5.5, 0, .23, 11, .23, '#666076'); cube(p, -side * 1.7, 11, 0, 3.5, .2, .35, '#827a91');
         cube(p, -side * 3, 10.8, 0, 1.4, .08, .6, '#f0e9b9', true);
         const pool=lightPool(p,stage.kind==='open'?(side<0?'#a7b8ce':'#d7d0a1'):(side<0?'#af7aff':'#cfd5ac'),12,22);pool.position.x=-side*8;
        }
        if (stage.kind==='industrial') {
         if(s===0&&side===-1){industrialPrototype(p,side);}else{
          industrialDetail(p,s,side,cube);
          const h = 5 + ((s / 80 + (side + 1) * 3) % 5) * 2;
          cube(p, side * 17, h / 2, 8, 22, h, 30, side < 0 ? '#353145' : '#2b3448').material=industrialMaterial('steel');
          cube(p, side * 17, h + .3, 8, 23, .5, 31, '#5a4d68');
          for (let k = 0; k < 4; k++) cube(p, side * 17 + (k - 1.5) * 4, 3.8, -7.05, 2, 1, .05, '#b99e58', true);
          for (let k = 0; k < 2; k++) cube(p, side * 7, 1.6 + k * 3.1, -10, 6, 3, 12, k ? '#5a365d' : '#354757').material=industrialMaterial(k?'purple':'steel');
         }
        }
      }
    }
    landscapeChunk(g,s);
    addWorldLandmarks(g,s);
    const inscriptions={0:'SWAGISTAN NETWORK',8:'SAV / 6 H À 6 H 20',19:'BUREAU DES ORIGINES DOUTEUSES',36:'FROM ELSEWHERE',64:'OMERTA',77:'RIEN À DÉCLARER',108:'CONTRÔLE DU SWAG',142:'MADE IN SWAGISTAN'};
    const text=inscriptions[s/80];
    if(text){const sign=new T.Group();g.add(sign);positionOn(sign,s+30,stage.kind==='tunnel'?-9.55:-18,stage.kind==='tunnel'?3.5:5);const p=plate(sign,text,0,0,0,stage.kind==='tunnel'?5:12,1.4);p.rotation.y=Math.PI;}
    addRoadPosters(g,s,cube,positionOn);
    batch(g);
  }
  function stream(s){
    const first=Math.max(0,Math.floor((s-120)/CHUNK_SIZE)*CHUNK_SIZE);
    const wanted=Array.from({length:CHUNK_COUNT},(_,i)=>first+i*CHUNK_SIZE).filter(n=>n<LENGTH+320);
    for(const chunk of chunks)chunk.g.visible=wanted.includes(chunk.s);
    for(const start of wanted){
      if(chunks.some(chunk=>chunk.s===start))continue;
      const chunk=chunks.find(chunk=>!wanted.includes(chunk.s));
      fillChunk(chunk,start);chunk.g.visible=true;
    }
  }
  stream(0);
  const barriers = [];
  for (const row of BLOCKADES) {
    for (const x of row.xs) {
      const g = new T.Group(); scene.add(g); positionOn(g, row.s, x);
      cube(g, 0, .55, 0, 3.3, 1.1, 1, '#b7b3bd');
      for (const dx of [-1.2, 0, 1.2]) { const stripe = cube(g, dx, .7, -.53, .42, .8, .04, '#bc6eff', true); stripe.rotation.z = -.3; }
      cube(g, 0, 1.25, 0, .35, .35, .3, '#ffb84f', true); g.userData.s=row.s;barriers.push(g);
    }
    const warning = new T.Group(); scene.add(warning); positionOn(warning, row.s - 260, -10.8);
    const p = plate(warning, 'CONTRÔLE / OUVERTURE', 0, 2.8, 0, 5, 1.3, '#ffbf76'); p.rotation.y = Math.PI;
    cube(warning, 0, 1.3, 0, .16, 2.6, .16, '#777080');warning.userData.s=row.s-260;barriers.push(warning);
  }
  const overpass=new T.Group();scene.add(overpass);positionOn(overpass,8200);
  cube(overpass,0,6.6,0,74,.6,8,'#454451').material=industrialMaterial('concrete');
  cube(overpass,0,7,0,74,.12,7,'#252630');
  for(const side of[-1,1]){
    cube(overpass,side*16,3.1,0,1.2,6.2,5.5,'#545461').material=industrialMaterial('concrete');
    for(const z of[-3.8,3.8])cube(overpass,side*18,7.7,z,36,.65,.16,'#747285');
    cube(overpass,side*12,6.1,0,4,.05,6,'#b785ec',true);
  }
  batch(overpass);
  const finishGate = new T.Group(); scene.add(finishGate); positionOn(finishGate, LENGTH);
  cube(finishGate, -11, 4, 0, 4, 8, 8, '#524159'); cube(finishGate, 11, 4, 0, 4, 8, 8, '#524159');
  cube(finishGate, 0, 7.5, 0, 22, 1.6, 1.5, '#291e3e');
  borderDetail(finishGate,cube);batch(finishGate);
  const banner = plate(finishGate, 'SWAGISTAN / VOUS ÊTES PASSÉ', 0, 7.5, -.8, 19, 1.3); banner.rotation.y = Math.PI;
  const destination=new T.Group();scene.add(destination);positionOn(destination,LENGTH+200);
  const destinationMaterials=Array.from({length:3},(_,i)=>{const m=facadeMaterial(i).clone();m.fog=false;return m;});
  for(let i=0;i<17;i++){
    const side=i%2?-1:1,height=16+(i*13%43),x=side*(22+(i%9)*11);
    cube(destination,x,height/2,45+(i*23%100),8+i%4*2,height,12,'#45405e').material=destinationMaterials[i%3];
    cube(destination,x,height+.25,45+(i*23%100),8+i%4*2,.15,12,'#b996df',true);
  }
  const origin=plate(destination,'MADE IN SWAGISTAN',0,31,15,42,4,'#e5d6ff');origin.rotation.y=Math.PI;batch(destination);
  const station = new T.Group(); scene.add(station); positionOn(station, LENGTH + 65, 20);
  cube(station, 0, -.05, 0, 38, .2, 45, '#3c3942');
  cube(station, 8, 2, 5, 9, 4, 8, '#62606b'); cube(station, 8, 2, .9, 7, 2, .04, '#f2d8a5', true);
  for (const x of [-7, 5]) cube(station, x, 2.7, -5, .35, 5.4, .35, '#85808b');
  cube(station, -1, 5.5, -5, 19, .6, 10, '#c2b2c9'); cube(station, -1, 5.15, -9.9, 18, .16, .1, '#cfaaff', true);
  for (const x of [-5, 2]) { cube(station, x, 1.1, -5, .9, 2.2, .7, '#b6aab8'); cube(station, x, 1.6, -5.4, .6, .5, .05, '#223d32'); }
  for(const x of[-5,2]){const display=plate(station,'0.00 €',x,1.6,-5.42,.65,.25,'#bfff72');display.rotation.y=Math.PI;}
  for(const x of[-7.6,6.1])cube(station,x,.12,-5,.25,.24,9,'#86808d');
  cube(station,8,1.9,.82,.15,3.8,.1,'#9a849e');
  cube(station,5.5,.6,-1,2.8,.15,.65,'#776276');for(const x of[4.5,6.5])cube(station,x,.3,-1,.12,.6,.5,'#4a4556');
  const warmPool=lightPool(station,'#edc18c',23,24);warmPool.position.set(-2,.04,-5);
  const stationSign = plate(station, 'DERNIÈRE STATION / fld®', 0, 5.6, -10.1, 17, 1); stationSign.rotation.y = Math.PI;
  const waitingCar = batchVehicle(createFleetVehicle(appearance)); waitingCar.position.set(-3, .1, -1); waitingCar.rotation.y = Math.PI * .68; station.add(waitingCar);
  const stranger = person(station, -2, -1, '#b7a0d7'); stranger.rotation.y = -Math.PI / 2;
  const playerPerson = person(station, -8, -1, '#22202d'); playerPerson.rotation.y = Math.PI / 2; playerPerson.visible = false;
  const warm = new T.PointLight('#f4ca94', 22, 30, 2); warm.position.set(-2, 4.5, -6); station.add(warm);
  const movingStation=new Set();for(const object of[waitingCar,stranger,playerPerson])object.traverse(n=>movingStation.add(n));batch(station,movingStation);
  const player = batchVehicle(createFleetVehicle(appearance)); scene.add(player);
  const transit=createTransitScene({scene,camera,renderer,sky,moon,hemi,key:moonLight,road,cube,plate,batch,player});
  const victoryRoad=createVictoryRoad(scene),victoryTail=createVictoryTail();let victoryInspection=null;
  const oculaire = createOculaire(scene, {...assets.oculaire, report(status) {
    if (canvas.dataset) {canvas.dataset.oculaire = status.state; canvas.dataset.oculaireError = status.error || '';}
  }});
  if (canvas.dataset) canvas.dataset.oculaire = 'loading';
  oculaire.setReduced(reduced);
  const cops = Array.from({length: 3}, (_,i) => { const c = car(i?'undercover':'cop',i,i?'':patrolSkin(appearance,0));  scene.add(c); return c; });
  let trafficVariant=0;
  const traffic = Array.from({length: 7}, () => { const c = car('traffic',Math.floor(trafficVariant++)); scene.add(c); return c; });
  const effects=createDrivingEffects(scene,reduced);
  const impacts=createImpactView(scene);
  const shortcutScenery=createShortcutScenery(scene),debrisScenery=createDebrisScenery(scene);
  let initialized=false, showroom=false;
  const glow=new T.PointLight('#956bf1',10,12,2);scene.add(glow);
  const headPool=new T.Group();scene.add(headPool);const headWash=lightPool(headPool,'#dce7ff',5,13);headWash.material.opacity=.2;
  const aim = new T.Vector3(), desired = new T.Vector3();
  const flashPosition=new T.Vector3(),flashColor=new T.Color('#ff9f3c');
  function resize() { const w = globalThis.visualViewport?.width||innerWidth, h = globalThis.visualViewport?.height||innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  addEventListener('resize', resize);globalThis.visualViewport?.addEventListener('resize',resize); resize();
  function reportAppearance(){if(canvas.dataset){canvas.dataset.vehicle=player.userData.skin;canvas.dataset.model=player.userData.model;canvas.dataset.patrols=cops.map(c=>c.userData.skin||c.userData.kind).join(',');}}
  reportAppearance();
  return {
    render(r, elapsed = 1 / 60) {
      const renderDelta=r.state==='PAUSE'?0:Math.min(.1,Math.max(0,elapsed));
      const tail=victoryTail.update(r,reduced?0:renderDelta),drive=victoryPose(r,tail),carShot=victoryShot(r,camera.aspect,reduced,tail);
      const love = r.result?.ending === 'love' && ['ARRIVAL', 'RESULTS', 'PAUSE'].includes(r.state);
      const ending = r.result && r.state !== 'RACE';
      let s = r.s, lateral = r.x, yaw = r.yaw;
      if(drive){s=drive.s;lateral=drive.lateral;yaw=drive.yaw;}victoryRoad.setVisible(Boolean(drive));
      if(quality.update(elapsed,r.state==='RACE')){renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality.ratio));resize();}
      apron.visible=!!r.drive&&s<45;
      stream(s);destination.visible=s>STAGES[4].start-300;
      overpass.visible=Math.abs(s-8200)<430;station.visible=s>LENGTH-300;finishGate.visible=s>LENGTH-380;
      positionOn(player, s, lateral, .015, yaw,r.branch);
      if(drive){const p=drive.position,back=victorySample(s-2),ahead=victorySample(s+2);player.position.set(p.x,p.y+.015,p.z);player.rotation.set(-Math.atan((ahead.y-back.y)/4),p.angle+yaw,0);}
      animateVehicle(player,drive?{...r,speed:drive.speed,steer:drive.yaw,boosting:false}:r,r.state==='RACE'?Math.min(elapsed,.05):0);
      if(drive)for(const wheel of player.userData.wheels){wheel.rolling.rotation.x=drive.wheelDistance/(player.userData.wheelRadius||.33)%(Math.PI*2);}
      player.userData.flame.visible = r.boosting && r.state === 'RACE';
      player.userData.flame.scale.z=reduced?1:.8+Math.sin(r.time*40)*.25;
      for (let i = 0; i < cops.length; i++) {
        const c = r.cops[i], m = cops[i]; m.visible = (c.active||c.undercover) && c.s>0 && c.s-r.s<300 && c.s-r.s>-100 && (!ending||r.result.won&&r.cinematic<3);
        positionOn(m, Math.max(0,c.s+(ending?Math.min(r.cinematic,2)*c.speed*.3:0)), c.x);
        animateVehicle(m,{...r,speed:c.speed,steer:c.steer,boosting:false},r.state==='RACE'?Math.min(elapsed,.05):0);
        if(m.visible&&m.userData.staticBatched)setVehicleDetail(m,Math.abs(c.s-r.s)>(quality.level===0?55:85));
        m.userData.blue.visible = c.active&&(reduced || Math.sin(r.time * 6 + i) > 0); m.userData.red.visible = c.active&&(reduced || !m.userData.blue.visible);
      }
      for (let i = 0; i < traffic.length; i++) { const t = r.traffic[i]; traffic[i].visible = t.s > r.s - 70 && t.s < r.s + 300 && !ending; positionOn(traffic[i], t.s, t.x);animateVehicle(traffic[i],{...r,speed:t.speed,steer:t.steer,boosting:false},r.state==='RACE'?Math.min(elapsed,.05):0);if(traffic[i].visible&&traffic[i].userData.prototype)setVehicleDetail(traffic[i],Math.abs(t.s-r.s)>(quality.level===0?55:85)); }
      const impact=impacts.update(r,player,cops,traffic,quality.level,reduced,camera.aspect);
      for (const {s:start,g} of chunks){g.visible=start>s-160&&start<s+(quality.level===0?300:380);if(g.visible)setLandscapeDetail(g,start,s,quality.level===0);}
      barriers.forEach(g => { g.visible = Math.abs(g.userData.s-s)<(quality.level===0?300:450) && !ending; });
      shortcutScenery.update(r,quality.level===0);debrisScenery.update(r);
      const routeScale=r.branch?(SHORTCUT.exit-SHORTCUT.entry)/SHORTCUT.length:1;
      const chase=!!r.drive&&!ending;
      const chaseDistance=chase?9.6+Math.min(1,r.speed/64):10.5+Math.min(2,r.speed/34)+(r.boosting?1:0);
      const behind = driveSample(Math.max(0, s-chaseDistance*routeScale), lateral*.62+impact.slide,r.branch);
      desired.set(behind.x, behind.y + 4.3+impact.lift, behind.z);
      const ahead = driveSample(s + 24*routeScale, lateral * .7+impact.slide*.26,r.branch); aim.set(ahead.x, ahead.y + 1.1, ahead.z);
      // At the starting line the mathematical road starts at zero: extend behind it.
      if (s < 15) { const start = sample(0); desired.set(player.position.x - Math.sin(start.angle) * 10.5, player.position.y + 4.3, player.position.z - Math.cos(start.angle) * 10.5); }
      if (love && r.cinematic > 5) {
        const p = sample(LENGTH + 65, 20); const t = Math.min(1, (r.cinematic - 5) / 4);
        stranger.position.set(-2 - t * 4, 0, -1 - t * .8);
        playerPerson.visible = !drive?.departing||drive.elapsed<.7; playerPerson.position.set(-8 + t, 0, -1 - t * .8);
        desired.set(p.x - 14, p.y + 5, p.z - 16); aim.set(p.x - 5, p.y + 1.3, p.z - 5);
      } else playerPerson.visible = false;
      stranger.visible=!love||!drive?.departing||drive.elapsed<.7;
      const celestialShot=oculaire.shot(r);
      if(celestialShot){desired.lerp(celestialShot.position,celestialShot.blend);aim.lerp(celestialShot.target,celestialShot.blend);}
      if(carShot){desired.lerp(new T.Vector3().fromArray(carShot.position),carShot.blend);aim.lerp(new T.Vector3().fromArray(carShot.target),carShot.blend);}
      const menu=!!r.drive&&r.state==='MENU';
      if(menu){
        // Fixed off-axis framing leaves the touch targets outside the silhouette.
        const wide=camera.aspect>1, short=wide && innerHeight<=530, fov=36;
        const span=wide ? Math.min(short ? .345 : .465,.95/camera.aspect) : Math.min(.82,.48/camera.aspect);
        const distance=(wide?4.6:3.64)/(2*span*camera.aspect*Math.tan(fov*Math.PI/360));
        aim.copy(player.position);aim.y+=.77;
        desired.set(wide?1:.69,.23,-1.15).normalize().multiplyScalar(distance).add(aim);
        camera.fov=fov;camera.updateProjectionMatrix();
        const projection=camera.projectionMatrix;
        projection.elements[8]=wide ? (short ? -.52 : -.39) : .064;
        projection.elements[9]=wide ? 0 : -.11;
        camera.projectionMatrixInverse.copy(projection).invert();
        camera.position.copy(desired);
      }else if(showroom){
        camera.fov=62;camera.updateProjectionMatrix();
        initialized=false;
      }
      showroom=menu;
      if (!initialized) { camera.position.copy(desired); initialized = true; }
      if(carShot&&r.state!=='PAUSE')camera.position.copy(desired);else camera.position.lerp(desired, 1 - Math.exp(-renderDelta * (chase?11:5)));
      if (!reduced && r.state === 'RACE') camera.position.x += Math.sin(r.time * 70) * r.impact * .12;
      camera.lookAt(aim);
      const speedFov=chase&&!reduced?T.MathUtils.lerp(58,64,Math.min(1,r.speed/64)):62;
      const targetFov=carShot?62+(carShot.fov-62)*carShot.blend:speedFov+(r.boosting&&!reduced?4:0)+impact.fov;
      const fov=carShot&&r.state!=='PAUSE'?targetFov:camera.fov+(targetFov-camera.fov)*(1-Math.exp(-renderDelta*4));
      if (!menu && camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      player.visible=!drive||player.position.distanceTo(camera.position)<1800;
      victoryInspection=drive?{...drive,logoFocus:carShot?.logoFocus||0,camera:camera.position.toArray(),target:aim.toArray(),fov:camera.fov,wheels:player.userData.wheels.map(w=>w.rolling.rotation.x),visible:player.visible}:null;
      const welcoming=r.result?.won||r.s>12000;
      scene.fog.color.lerp(new T.Color(welcoming?'#433443':stageAt(r.s).fog),.04);scene.background.copy(scene.fog.color).multiplyScalar(.43);
      scene.fog.density=stageAt(r.s).kind==='tunnel'?.005:.0033;
      sky.update(r,camera,quality.level);
      const front=driveSample(s+7*routeScale,lateral,r.branch);headPool.position.set(front.x,front.y+.018,front.z);headPool.rotation.y=front.angle;
      const logoLight=carShot?.logoFocus||0;glow.position.copy(player.position);glow.position.y+=1.5;glow.position.x-=Math.cos(player.rotation.y)*3*logoLight;glow.position.z+=Math.sin(player.rotation.y)*3*logoLight;glow.intensity=10+12*logoLight;glow.color.set(logoLight?'#e2dcff':drive?.departing?'#c0b0ff':love&&r.cinematic>5?'#e8b992':'#956bf1');
      if(r.reality==='day'){
        glow.color.set('#deeaff');
        glow.intensity=menu?7:4;
      }
      if(chase&&r.boosting&&r.propulsion?.mode==='collapse'){
        glow.position.copy(player.position);glow.position.y+=.86;
        glow.position.x-=Math.sin(player.rotation.y)*2.65;
        glow.position.z-=Math.cos(player.rotation.y)*2.65;
        glow.intensity=reduced?10:21;
        glow.color.set('#c3ff40');
      }
      if(impact.flare>0){
        // Redirect the existing point light. No extra light or shader variant.
        flashPosition.set(impact.slide,.95,2.1).applyQuaternion(player.quaternion).add(player.position);
        glow.position.lerp(flashPosition,impact.flare);
        glow.intensity+=impact.flare*25;
        glow.color.lerp(flashColor,impact.flare);
      }
      moon.position.set(camera.position.x-190,camera.position.y+180,camera.position.z+500);
      effects.setReduced(reduced||quality.level===0);effects.update(r,camera);
      const headRace=r.branch?{...r,cops:r.cops.filter(c=>{const p=sample(c.s,c.x);return Math.hypot(p.x-player.position.x,p.z-player.position.z)<90;})}:r;
      oculaire.update(headRace,player,camera);
      if(inspectionAngle!==null){
        const offset=new T.Vector3(Math.sin(inspectionAngle)*64,2,Math.cos(inspectionAngle)*64).multiplyScalar(oculaire.status.growth).applyQuaternion(oculaire.root.quaternion);
        inspectionCamera.position.copy(oculaire.root.position).add(offset);inspectionCamera.aspect=camera.aspect;inspectionCamera.updateProjectionMatrix();inspectionCamera.lookAt(oculaire.root.position);
      }
      const portal=transit.update(r,quality.level,reduced);
      if(canvas.dataset && canvas.dataset.portal!==portal)canvas.dataset.portal=portal;
      renderer.render(scene, inspectionAngle===null?camera:inspectionCamera);
    },
    setAppearance(next,seed=0){
      const marked=patrolSkin(next,seed>>>0);
      const changed=next.model!==appearance.model||next.paint!==appearance.paint||
        next.fld!==appearance.fld||(next.model==='interceptor'&&next.cop!==appearance.cop);
      function replace(target,source){
        target.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
        target.clear();target.add(...source.children.slice());target.userData=source.userData;target.name=source.name;
      }
      if(changed){
        replace(player,batchVehicle(createFleetVehicle(next)));
        replace(waitingCar,batchVehicle(createFleetVehicle(next)));
      }
      if(marked!==cops[0].userData.skin)replace(cops[0],car('cop',0,marked));
      appearance={...next};reportAppearance();
    },
    setRims(enabled) {setMasteryRims(player,enabled);setMasteryRims(waitingCar,enabled);},
    reset() { initialized = false; effects.clear();impacts.reset();oculaire.reset();victoryTail.reset();victoryInspection=null;victoryRoad.setVisible(false);player.visible=true;stranger.visible=true;for(const vehicle of [...traffic,...cops])resetRoadPrototype(vehicle);stranger.position.set(-2,0,-1);playerPerson.visible=false; },
    configure(settings) {reduced=settings.reduced;sky.setReduced(reduced);oculaire.setReduced(reduced);quality.setMode(settings.quality);renderer.setPixelRatio(Math.min(devicePixelRatio||1,quality.ratio));resize();},
    get metrics(){
      const draw=renderer.info.render;
      return {fps:quality.fps===null?null:Math.round(quality.fps),level:quality.level,
        ratio:Math.min(devicePixelRatio||1,quality.ratio),chunks:chunks.filter(c=>Number.isFinite(c.s)).length,
        calls:draw?draw.calls+transit.calls:null,triangles:draw?draw.triangles+transit.triangles:null,
        portalCalls:transit.calls,portalTriangles:transit.triangles,geometries:renderer.info.memory?.geometries??null};
    },
    get oculaireStatus() {return oculaire.status;},
    inspectHead(angle=null){inspectionAngle=Number.isFinite(angle)?angle:null;},
    inspectOculaire() {return oculaire.inspect(inspectionAngle===null?camera:inspectionCamera);},
    inspectVictory(){return victoryInspection?structuredClone(victoryInspection):null;},
    dispose() { removeEventListener('resize', resize);globalThis.visualViewport?.removeEventListener('resize',resize);for(const chunk of chunks)releaseChunk(chunk.g);transit.dispose();approach.dispose();road.dispose();apron.traverse(o=>{if(o.isInstancedMesh)o.dispose();});sky.dispose();effects.dispose();impacts.dispose();shortcutScenery.dispose();debrisScenery.dispose();victoryRoad.dispose();oculaire.dispose();renderer.dispose(); },
    info: renderer.info
  };
}
