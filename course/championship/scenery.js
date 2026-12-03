import {actAt} from './story.js';
import * as T from '../vendor/three.module.min.js';
import {facadeMaterial, industrialMaterial, softTexture} from '../materials.js?v=fld-route-003';
import {clamp} from './track.js?v=la-copie-1';
import {pineGeometry, raceAsphalt, rockGeometry, sampleNoise, wetReflection} from './art-materials.js';
import {cityLandmark, cliff, customsIslands, floodlight, pitLane, tunnelRing} from './architecture.js';

const palette = {
  ground:'#202436', concrete:'#353847', navy:'#232941', rail:'#5c6280', shoulder:'#222739',
  white:'#c7d6e8', paint:'#a4abc0', amber:'#ffd294', pink:'#ff74c7', violet:'#b684ff', cyan:'#87d5ff',
  red:'#ff4265', cream:'#ffde9b', black:'#181b2d',
  base:'#252530', metal:'#565868', rib:'#737885', standSeat:'#6a333a', backSeat:'#3a202d',
  stone:'#424051', gravel:'#353547', grass:'#313d3b', silver:'#bdc1cc'
};
const lights = new Set(['amber','pink','violet','cyan','red','cream']);
const rng = n => {
  const x = Math.sin(n * 97.31 + 1.4) * 43758.5453;
  return x - Math.floor(x);
};

export function buildScenery(scene, track, own) {
  const {kind, width, weather, poster} = track;
  const {wet, blackout} = weather;
  const lamps = weather.lamps ?? (wet ? 'cyan' : 'amber');
  const concrete = industrialMaterial(kind === 'tunnel' ? 'purple' : 'concrete');
  const paint = new Map(Object.entries(palette).map(([name, color]) => [name, own(lights.has(name)
    ? new T.MeshBasicMaterial({color,toneMapped:false})
    : new T.MeshLambertMaterial({color,side:T.DoubleSide}))]));
  const damp = wet || kind === 'circuit';
  const asphalt = raceAsphalt(own,wet,kind === 'circuit');
  const steel = industrialMaterial('steel');
  const glass = own(new T.MeshStandardMaterial({color:'#3e6474', roughness:.32, metalness:.26,
    emissive:'#344d63',emissiveIntensity:.20,transparent:true,opacity:.58,depthWrite:false}));
  const q = new T.Quaternion(), matrix = new T.Matrix4(), position = new T.Vector3(), scale = new T.Vector3();
  const euler = new T.Euler(0,0,0,'YXZ');
  const box = own(new T.BoxGeometry(1,1,1));
  const pine = pineGeometry(own), rock = rockGeometry(own);
  const branches = own(new T.MeshLambertMaterial({vertexColors:true}));
  const plane = own(new T.PlaneGeometry(1,1));
  const glow = own(new T.MeshBasicMaterial({map:softTexture('glow'),color:track.accent,transparent:true,
    opacity:wet ? .29 : blackout ? .13 : .26,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  const reflectionMap = damp ? wetReflection(own) : null;
  const reflections = new Map(damp ? [['cyan','#a5d7fb',.64],['amber','#ffe0a3',.64],['red','#ff3854',.89]]
    .map(([name,color,opacity]) => [name,own(new T.MeshBasicMaterial({map:reflectionMap,color,opacity:wet ? opacity : opacity*.47,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}))]) : []);
  const lampHalo = own(new T.MeshBasicMaterial({map:softTexture('glow'),color:wet ? '#bce6ff' : '#ffe4ba',
    transparent:true,opacity:.61,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
  const roofMaterial = concrete.clone();
  roofMaterial.side = T.DoubleSide;
  own(roofMaterial);

  let fence;
  if (kind === 'circuit') {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const c = canvas.getContext('2d');
    c.strokeStyle = '#b0b0c6';
    c.lineWidth = 2.8;
    c.beginPath();
    for (let x=-64;x<=128;x+=16) {
      c.moveTo(x,0);
      c.lineTo(x+64,64);
      c.moveTo(x,0);
      c.lineTo(x-64,64);
    }
    c.stroke();
    fence = own(new T.MeshBasicMaterial({map:own(new T.CanvasTexture(canvas)),color:'#818198',
      alphaTest:.39,side:T.DoubleSide}));
  }


  function batch(group) {
    const byMaterial = new Map();
    function add(geometry, material, s, lateral, y, w, h, d, rotate = 0, flat = false, roll = 0, upright = false) {
      const key = geometry.id + '/' + material.id;
      if (!byMaterial.has(key)) byMaterial.set(key,{geometry,material,transforms:[]});
      const p = track.sample(s,lateral);
      position.set(p.x,p.y+y,p.z);
      scale.set(w,h,d);
      q.setFromEuler(euler.set(upright ? 0 : (flat ? -Math.PI / 2 : 0)-p.pitch, p.angle + rotate, roll));
      byMaterial.get(key).transforms.push(matrix.compose(position,q,scale).clone());
    }
    return {
      block:(color,...args) => add(box,paint.get(color) ?? color,...args),
      building:(material,s,x,y,w,h,d,yaw) => add(box,paint.get(material) ?? material,s,x,y,w,h,d,yaw,false,0,true),
      tree:(...args) => add(pine,branches,...args),
      rock:(...args) => add(rock,paint.get('stone'),...args),
      fencing:(s,x,y,length,height) => add(plane,fence,s,x,y,length,height,1,Math.PI/2),
      halo:(s,x,y,diameter) => add(plane,lampHalo,s,x,y,diameter,diameter,1,Math.PI),
      beam(color,s,[x1,y1],[x2,y2],thickness,depth) {
        const height = Math.hypot(x2-x1,y2-y1);
        add(box,paint.get(color) ?? color,s,(x1+x2)/2,(y1+y2)/2,thickness,height,depth,0,false,Math.atan2(x2-x1,y2-y1));
      },
      pool:(s, x, w, length) => add(plane,glow,s,x,.047,w,length,1,0,true),
      reflection:(hue,s,x,w,length) => add(plane,reflections.get(hue),s,x,.048,w,length,1,0,true),
      mount() {
        for (const {geometry, material, transforms} of byMaterial.values()) {
          const meshes = own(new T.InstancedMesh(geometry,material,transforms.length));
          transforms.forEach((transform, i) => meshes.setMatrixAt(i,transform));
          meshes.computeBoundingSphere();
          group.add(meshes);
        }
      }
    };
  }

  function ribbon(group, start, end, left, right, bottom, top, material) {
    if (end <= start) return;
    const count = Math.ceil((end-start)/3.3), positions = [], uv = [], indices = [];
    for (let i=0; i<=count; i++) {
      const s = start + i / count * (end-start);
      const a = track.sample(s,left), b = track.sample(s,right);
      positions.push(a.x,a.y+bottom,a.z,b.x,b.y+top,b.z);
      uv.push(left/4,s/4,right/4,s/4);
      if (i) {
        const n = 2*i;
        indices.push(n-2,n-1,n,n-1,n+1,n);
      }
    }
    const geometry = own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    group.add(new T.Mesh(geometry,material));
  }

  const signs = new Map();
  function textPlate(group, label, s, offset, y, w, h, style = 'board') {
    const key = label + style;
    if (!signs.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = style === 'board' ? 128 : 512;
      canvas.height = 128;
      const c = canvas.getContext('2d');
      c.fillStyle = style === 'board' ? '#e2e7dd' : '#151a2a';
      c.fillRect(0,0,canvas.width,128);
      c.fillStyle = style === 'board' ? '#d2835f' : track.accent;
      c.fillRect(0,0,canvas.width,style === 'board' ? 16 : 7);
      c.fillStyle = style === 'board' ? '#181e2d' : '#f1eadf';
      c.font = (style === 'board' ? 'bold 61px' : '900 57px') + ' monospace';
      c.textBaseline = 'middle';
      c.textAlign = 'center';
      c.fillText(label,canvas.width/2,70,canvas.width-16);
      const tex = own(new T.CanvasTexture(canvas));
      tex.colorSpace = T.SRGBColorSpace;
      signs.set(key,own(new T.MeshBasicMaterial({map:tex,side:T.DoubleSide,toneMapped:false})));
    }
    return placePlate(group, signs.get(key), s, offset, y, w, h);
  }

  function placePlate(group, material, s, offset, y, w, h) {
    const m = new T.Mesh(plane,material);
    const p = track.sample(s,offset);
    m.position.set(p.x,p.y+y,p.z);
    m.rotation.y = p.angle + Math.PI;
    m.scale.set(w,h,1);
    group.add(m);
    return m;
  }

  const assets = [], artwork = new Map();
  function emblem(group, file, s, offset, y, w, h, {round = false, posterInk = false} = {}) {
    const material = own(new T.MeshStandardMaterial({color:posterInk ? '#a49bbc' : '#d8c8ed',roughness:round ? .37 : .81,
      metalness:round ? .45 : .07,alphaTest:.31,side:T.DoubleSide,emissive:posterInk ? '#c1b2ce' : '#6d3b88',emissiveIntensity:round ? .51 : posterInk ? .38 : .24}));
    const plaque = placePlate(group,material,s,offset,y,w,h);
    plaque.visible = false;
    if (!artwork.has(file)) {
      const loaded = new T.TextureLoader().loadAsync(new URL('./assets/' + file,import.meta.url).href).then(texture => {
        own(texture);
        texture.colorSpace = T.SRGBColorSpace;
        return texture;
      });
      artwork.set(file,loaded);
    }
    assets.push(artwork.get(file).then(texture => {
      material.map = texture;
      material.emissiveMap = texture;
      material.needsUpdate = true;
      plaque.visible = true;
    }).catch(() => { /* Keep the mounting surface usable if its artwork cannot load. */ }));
    return plaque;
  }

  const chunkSize = 100;
  const chunks = [];
  for (let from = 0; from < track.length; from += chunkSize) {
    const to = Math.min(from + chunkSize,track.length);
    const group = new T.Group();
    scene.add(group);
    const smaller = new T.Group();
    group.add(smaller);
    chunks.push({group,smaller,center:(from+to)/2});
    const props = batch(group), detail = batch(smaller);
    ribbon(group,from,to,-width-2.7,width+2.7,-.045,-.045,paint.get('shoulder'));
    ribbon(group,from,to,-width,width,0,0,asphalt);
    if (kind === 'circuit' && from < 148) {
      ribbon(group,from,Math.min(to,148),-width-3.1,-width-2.7,-.035,-.035,paint.get('concrete'));
      for (let s=13+Math.max(0,Math.ceil((from-13)/10))*10;s<Math.min(to,146);s+=10) {
        pitLane(props,detail,s,width,concrete,steel,lamps);
        const edge = width+1.23;
        props.block('metal',s-5,edge,1.81,.11,1.82,.13);
        props.block('metal',s,edge,2.54,.12,.08,9.98);
        props.fencing(s,edge,1.79,9.98,1.5);
      }
    }
    for (const side of [-1,1]) {
      ribbon(group,from,to,side*(width-.32),side*(width-.19),.022,.022,paint.get('white'));
      ribbon(group,from,to,side*(width+1.24),side*(width+1.18),.64,.94,paint.get('rail'));
      const hill = kind === 'city' || kind === 'tunnel';
      const verge = side*(width+2.7), slope = side*(width+30), low = side*(width+82);
      ribbon(group,from,to,verge,slope,-.15,hill ? -5.8 : -.24,paint.get(kind === 'rain' ? 'gravel' : 'grass'));
      ribbon(group,from,to,slope,low,hill ? -5.8 : -.24,hill ? -30 : -7,paint.get('ground'));
    }
    for (let s = from+5; s < to; s += 10) {
      const here = track.guideAt(s);
      for (const side of [-1,1]) {
        props.block('paint',s,side * width / 3,.028,.105,.018,3.8);
        props.block('navy',s,side*(width+1.24),.4,.15,.8,.2);
        if (!here.passing || s % 20 < 10) {
          props.block(blackout && track.inside(s) ? 'red' : here.passing ? lamps : 'amber',s,side*(width+.93),.88,.16,.12,.17);
        }
        if (!track.inside(s) && Math.abs(here.curve)>.0019 && Math.sign(here.curve)===-side) {
          props.block('base',s,side*(width+.56),.03,1.1,.10,8.7);
          for (let i=-2;i<=2;i++) {
            props.block(i%2 ? 'cream' : 'red',s+i*1.72,side*(width+.53),.09,1,.04,1.67);
          }
        }
        if (!track.inside(s) && kind !== 'tunnel') {
          detail.block('silver',s,side*(width+1.20),1.01,.07,.07,9.96);
        }
      }
    }

    if (track.tunnel) {
      const a = Math.max(from,track.nodes[track.tunnel[0]]);
      const b = Math.min(to,track.nodes[track.tunnel[1]]);
      ribbon(group,a,b,-width-.51,width+.51,6.6,6.6,roofMaterial);
      for (const side of [-1,1]) ribbon(group,a,b,side*(width+.55),side*(width+.55),-.06,6.62,roofMaterial);
    }

    if (track.tunnel) {
      for (let s=from+5;s<to;s+=10) {
        if (!track.inside(s)) continue;
        tunnelRing(props,detail,s,width,track.acts ? {...weather,lamps:'violet'} : weather,steel);
        if (Math.floor(s/10)%3 === 0 && !blackout) props.pool(s,0,width*1.58,13);
      }
    }
    for (let s=from+13;s<to;s+=26) {
      if (track.inside(s)) continue;
      const seed = Math.floor(s);
      const roadsideLight = track.acts ? actAt(track,s).light : lamps;
      for (const side of [-1,1]) {
        const x = side*(width+2.9);
        props.block('navy',s,x,3,.19,6,.22);
        props.block('rail',s,x-side*.87,5.96,1.9,.13,.23);
        props.block(roadsideLight,s,x-side*1.72,5.88,1,.10,.36);
        detail.halo(s-.24,x-side*1.72,5.85,2.1);
        if (wet) props.reflection(lamps,s-4,side*(width-1.25),2.25,14);
        else props.pool(s,side*(width-1.6),7.4,12);
      }
      const pit = kind === 'circuit' && (s < 155 || s > track.length-80);
      if (kind !== 'rain' && !pit) {
        for (let i=0;i<6;i++) {
          const side = i%2 ? -1 : 1, height = 4+sampleNoise(seed,i)*10;
          const x = side*(width+5+sampleNoise(seed,i+41)*26);
          const bank = kind === 'city' || kind === 'tunnel' ? 5.85*clamp((Math.abs(x)-width-2.7)/27.3,0,1.09) : 0;
          const foreground = kind === 'city' && Math.abs(track.gap(s,0)) < 185;
          if (!foreground || i < 2) {
            const size = foreground ? height*.64 : height;
            props.tree(s+i*3-5,x,-.3-bank,size*(.61+sampleNoise(seed,i+18)*.28),size,size*.69,i*1.35);
          }
        }
        if (kind === 'tunnel' || (kind === 'city' && Math.abs(track.gap(s,0)) > 185)) {
          cliff(props,detail,s,width,track.reverse ? 1 : -1,seed);
        }
      } else if (kind === 'rain') {
        const x = (rng(seed)>.5 ? 1 : -1)*(width+8);
        props.block(concrete,s,x,1.15,7,2.3,15);
        props.block('rail',s,x,2.34,7.3,.22,15.4);
        detail.block('red',s+7.61,x,1.38,4,.09,.05);
      }
    }
    detail.mount();
    props.mount();
  }

  const world = new T.Group(), props = batch(world);
  scene.add(world);
  function gantry(s, label, light) {
    for (const side of [-1,1]) {
      props.block(concrete,s,side*(width+.83),3.7,1.1,7.4,2.8);
      props.block(light,s-1.42,side*(width+.83),3.4,.15,4.8,.08);
    }
    props.block(concrete,s,0,7.2,width*2+3.1,2.3,2.8);
    props.block('black',s-1.415,0,7.27,width*2+.8,1.95,.11);
    props.block(light,s-1.51,0,6.17,width*2+.25,.13,.08);
    textPlate(world,label,s-1.49,0,7.3,Math.min(11,width*1.65),1.85,'gantry');
    for (let i=-2; i<=2; i++) props.block(i % 2 ? 'red' : light,s-1.46,i*width*.305,5.79,.23,.22,.11);
  }
  const customs = [];
  const wave = [];
  for (const [node,label,light] of track.structures) {
    const s = track.nodes[node];
    gantry(s,label,light);
    if (kind === 'rain') {
      const island = new T.Group(), islandDetail = new T.Group();
      world.add(island);
      island.add(islandDetail);
      const structure = batch(island), detail = batch(islandDetail);
      customsIslands(structure,detail,s,width,concrete,glass,lamps);
      for (const side of [-1,1]) {
        structure.reflection('red',s-1.6,side*(width-.67),1.85,23);
        structure.reflection(lamps,s+3.1,side*(width-1.64),2.7,17.4);
      }
      structure.mount();
      detail.mount();
      const stamp = new T.Group();
      const p = track.sample(s+7.25,width+2.55);
      stamp.position.set(p.x,p.y+2.45,p.z);
      const handle = new T.Mesh(box,paint.get('amber'));
      handle.scale.set(.21,.35,.21);
      const head = new T.Mesh(box,paint.get('red'));
      head.scale.set(.52,.12,.34);
      head.position.y = -.18;
      const base = new T.Mesh(box,paint.get('base'));
      base.scale.set(.92,.10,.53);
      base.position.y = -.34;
      stamp.add(handle,head,base);
      islandDetail.add(stamp);
      customs.push({s,islandDetail,stamp});
    }
  }
  for (const bend of track.bends) {
    for (const [digits, s] of [['100',bend.brake100],['50',bend.brake50]]) {
      const side = -Math.sign(track.guideAt(bend.apex).curve || 1);
      const x = side*(width+.79);
      props.block('rail',s,x,.73,.11,1.46,.11);
      props.block('base',s+.025,x,1.70,1.68,1.36,.16);
      props.block('cream',s-.11,x,2.39,1.68,.085,.12);
      textPlate(world,digits,s-.105,x,1.70,1.5,1.19);
    }
  }
  if (track.duel) {
    for (const side of [-1,1]) {
      const shoulder = side*(width+.48);
      for (const s of track.open ? [track.nodes[1]-10,track.nodes[1],track.finishDistance] : [-12,0,9]) {
        props.block('black',s,shoulder,.26,.42,.52,.52);
        props.block('red',s,shoulder,.55,.31,.12,.32);
      }
      props.block('amber',track.open ? track.finishDistance : 0,side*(width-1.6),.036,2.4,.021,.12);
    }
  } else {
    for (let lane=0; lane<16; lane++) {
      for (let row=0; row<2; row++) {
        if ((lane+row)%2) continue;
        props.block('white',row*.38,-width+(lane+.5)*width/8,.031,width/8,.021,.38);
      }
    }
    for (let id=0; id<10; id++) {
      const s = -11.2 - Math.floor(id/2)*8.5 - (id%2)*3.5;
      const x = (id%2 ? 1 : -1) * Math.min(2.5,width*.4);
      props.block('white',s,x,.031,2.23,.021,.10);
      for (const side of [-1,1]) props.block('white',s+1.65,x+side*1.11,.031,.10,.022,3.4);
    }
  }

  let pitWindows;
  if (kind === 'circuit') {
    const windows = 13;
    const material = own(new T.MeshBasicMaterial({toneMapped:false}));
    pitWindows = own(new T.InstancedMesh(box,material,windows));
    for (let i=0;i<windows;i++) {
      const p = track.sample(13+i*10,-width-4);
      position.set(p.x,p.y+5.33,p.z);
      q.setFromEuler(euler.set(0,p.angle,0));
      scale.set(.11,.40,7.92);
      pitWindows.setMatrixAt(i,matrix.compose(position,q,scale));
      pitWindows.setColorAt(i,new T.Color('#302938'));
    }
    pitWindows.computeBoundingSphere();
    world.add(pitWindows);
    for (const s of [20,85,156,...track.bends.map(bend => bend.brake100+34)]) {
      floodlight(props,s,width+6,wet ? lamps : 'cream');
      props.reflection(lamps,s-4,width-2.3,3.8,24);
      if (!wet) props.pool(s,1.9,width*1.4,22);
    }
    const x = width+5.25;
    props.block(concrete,18,x,3.45,7.6,6.2,1.65);
    props.block('amber',18,x,6.69,7.57,.14,1.67);
    emblem(world,'fld-stands.webp',17.13,x,3.54,6.8,4.85);
  }
  if (kind === 'tunnel') {
    const condensation = own(new T.MeshBasicMaterial({map:softTexture('glow'),color:blackout ? '#93547e' : '#cbb5ff',
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false}));
    for (let i=0;i<5;i++) {
      const strip = new T.Mesh(plane,condensation);
      strip.scale.set(width*1.35,7,1);
      strip.rotation.order = 'YXZ';
      world.add(strip);
      wave.push(strip);
    }
    for (const node of track.tunnel) {
      const s = track.nodes[node];
      for (const side of [-1,1]) {
        for (let i=0;i<4;i++) props.block(concrete,s+7+i*10,side*(width+3+i*1.4),3.5+i*.51,4.1,7+i,10.45);
      }
    }
  }
  if (kind === 'rain') {
    const x = width + 3.3, s = track.nodes[0]+22;
    props.block(concrete,s,x,2.5,4.8,5,1.68);
    props.block('pink',s,x,5.14,4.8,.14,1.9);
    emblem(world,'fld-seal.webp',s-.86,x,2.8,4.07,4.07,{round:true});
  }
  const liftedDistricts = [];
  if (kind === 'city') {
    const direction = track.reverse ? -1 : 1;
    const yaw = track.reverse ? Math.PI : 0;
    const districts = [
      {from:-82,to:330,x:49,ground:-11,scale:1},
      {from:5,to:309,x:140,ground:-22,scale:1.55},
      {from:28,to:384,x:-43,ground:-12,scale:.98},
      {from:418,to:815,x:-48,ground:-20,scale:.94},
      {from:510,to:850,x:56,ground:-22,scale:1.05}
    ];
    for (const [row,{from,to,x,ground,scale}] of districts.entries()) {
      const district = new T.Group();
      world.add(district);
      if (row === 1 || row === 4) {
        const foundations = batch(world);
        for (let s=from;s<to;s+=31) foundations.building(concrete,s*direction,x*direction,ground-3,32,5,32,yaw);
        foundations.mount();
        liftedDistricts.push({district,centre:(from+to)/2*direction,maxLift:row === 1 ? 8.5 : 6});
      }
      const buildings = batch(district);
      for (let s=from,i=0;s<to;s+=17+Math.floor(rng(i+row*36)*12),i++) {
        const seed = i+row*79;
        const offset = x+Math.sign(x)*rng(seed+16)*30;
        const height = (12+rng(seed+30)*31)*scale, w = 6+rng(seed+11)*12, depth = 9+rng(seed+55)*14;
        const facade = facadeMaterial(seed%3);
        const ds = s*direction, dx = offset*direction;
        buildings.building(facade,ds,dx,ground+height/2,w,height,depth,yaw);
        buildings.building('base',ds,dx,ground+height,w+1,.75,depth+.6,yaw);
        if (i%4 === 0) {
          buildings.building(facade,ds,dx,ground+height+1.5,w*.55,3.8,depth*.56,yaw);
          buildings.building('base',ds,dx,ground+height+4.05,.23,1.4,.23,yaw);
          buildings.building('amber',ds,dx,ground+height+4.8,.26,.18,.26,yaw);
        }
      }
      buildings.mount();
    }
    const s = direction*cityLandmark.s, x = direction*cityLandmark.x;
    props.building(facadeMaterial(2),s,x,10,23,54,33,yaw);
    props.building('base',s,x,37,24.5,2,34.5,yaw);
    for (const offset of [-10,10]) {
      const z = s+offset*direction, height = offset < 0 ? 48 : 52;
      props.building(facadeMaterial(1),z,x,height,10.6,(height-36)*2,12.4,yaw);
      props.building('base',z,x,2*height-36,10.1,1.9,11.8,yaw);
      props.building('rib',z,x,2*height-32.5,.45,6.6,.45,yaw);
      props.building('cream',z,x,2*height-29,.54,.5,.54,yaw);
      props.building('pink',z,x-direction*5.34,height,.07,13,.16,yaw);
    }
    props.building('metal',s,x,45,5.8,2.5,14,yaw);
    props.building('cream',s,x-direction*2.9,45.4,.12,.16,8.5,yaw);
  }
  let posterGroup;
  if (poster) {
    posterGroup = new T.Group();
    scene.add(posterGroup);
    const mount = batch(posterGroup);
    const {s,side} = poster;
    const inside = track.inside(s);
    const offset = side*(width+(inside ? .46 : 3.15));
    const yaw = side*(inside ? Math.PI/2 : 2.28);
    const height = inside ? 2.65 : 3.02;
    const round = kind === 'rain' || kind === 'tunnel';
    mount.block(steel,s,offset,height,3.65,3.65,.18,yaw);
    if (!inside) {
      for (const z of [-1,1]) mount.block('rail',s+z*.65,offset+side*z*.55,1.32,.16,2.64,.18);
    }
    mount.block(lamps,s,offset,height+1.86,3.47,.10,.28,yaw);
    const file = round ? 'fld-seal.webp' : 'fld-stands.webp';
    const print = emblem(posterGroup,file,s,offset,height,3.22,round ? 3.22 : 2.45,{round,posterInk:true});
    const angle = track.sample(s,offset).angle+yaw;
    print.rotation.y = angle;
    print.position.x += Math.sin(angle)*.13;
    print.position.z += Math.cos(angle)*.13;
    mount.mount();
  }
  props.mount();
  const base = new T.Mesh(plane,paint.get('ground'));
  base.rotation.x = -Math.PI / 2;
  base.scale.set(4200,4200,1);
  base.position.y = kind === 'city' ? -37 : -10;
  scene.add(base);

  const darkWindow = new T.Color('#302938'), brightWindow = new T.Color(wet ? '#badfff' : '#f7cb8d');
  const windowTint = new T.Color();
  return {ready:Promise.all(assets), update(s, pixels, time, reduced) {
    if (pitWindows) {
      pitWindows.visible = Math.abs(track.gap(70,s)) < 225;
      if (pitWindows.visible) {
        for (let i=0;i<pitWindows.count;i++) {
          const passed = track.gap(s,13+i*10);
          const glow = track.duel ? (i%5 === 1 ? .47 : 0) : reduced || time === 0 ? (i%4 === 1 ? .75 : 0)
            : T.MathUtils.smoothstep(passed,-13,4)*(1-T.MathUtils.smoothstep(passed,34,81));
          pitWindows.setColorAt(i,windowTint.copy(darkWindow).lerp(brightWindow,.07+.93*glow));
        }
        pitWindows.instanceColor.needsUpdate = true;
      }
    }
    const view = weather.view ?? (pixels ? 360 : 460);
    if (posterGroup) posterGroup.visible = Math.abs(track.gap(poster.s,s)) < 115;
    for (const {s:at,islandDetail,stamp} of customs) {
      islandDetail.visible = Math.abs(track.gap(at,s)) < (pixels ? 108 : 195);
      if (islandDetail.visible) stamp.rotation.y = reduced ? .55 : time*1.35+at;
    }
    if (wave.length) {
      const start = track.nodes[track.tunnel[0]];
      const end = track.nodes[track.tunnel[1]];
      const fraction = reduced ? .43 : 1-(time*.48)%1;
      const centre = start + 30 + (end-start-60)*fraction;
      wave.forEach((strip,i) => {
        const at = centre + (i-2)*7;
        strip.visible = Math.abs(track.gap(at,s)) < 115;
        if (!strip.visible) return;
        const p = track.sample(at,Math.sin(i*1.55)*1.2);
        strip.position.set(p.x,p.y+6.57,p.z);
        strip.rotation.set(Math.PI/2-p.pitch,p.angle,0,'YXZ');
        strip.material.opacity = blackout ? .13 : .34;
      });
    }
    for (const {district,centre,maxLift} of liftedDistricts) {
      const distance = Math.abs(track.gap(centre,s));
      district.position.y = maxLift*(reduced ? .78 : 1-.83*T.MathUtils.smoothstep(distance,120,310));
    }
    for (const item of chunks) {
      const distance = Math.abs(track.gap(item.center,s));
      item.group.visible = distance < view;
      item.smaller.visible = distance < (pixels ? 108 : 195);
    }
  }};
}
