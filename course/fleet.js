import * as T from './vendor/three.module.min.js';
import {createVehicle} from './models.js?v=fld-route-003';

// One finish per source material. Keep the original atlas (including the FLD
// artwork as it loads), the traffic paint and the shared wheel alloys intact.
const copper = new WeakMap();
function applyCopper(car) {
  const base = car.userData.paint;
  if (!copper.has(base)) {
    const finish = base.clone();
    finish.color.set(base.map ? '#ff8e47' : '#da602d');
    finish.metalness = .73;
    finish.roughness = .23;
    finish.clearcoat = 1;
    finish.clearcoatRoughness = .12;
    // Keep dark liveries legible, including the original paint map.
    if (base.map) {
      finish.emissive.set('#ff8038');
      finish.emissiveIntensity = .18;
    }
    copper.set(base,finish);
  }
  const paint = copper.get(base);
  car.traverse(part => {
    if (part.isMesh && part.material === base) part.material = paint;
  });
  car.userData.paint = paint;
}

// Align the two chrome tips and boost with the underside of the muscle car.
// The original traffic asset has a single centre proxy and floating tips.
let twinJet;
function fitExhaust(car) {
  const {flame}=car.userData;
  for (const mesh of car.children) {
    if (mesh.geometry?.type !== 'CylinderGeometry') continue;
    mesh.position.y=.395;
    mesh.position.z=-1.9;
    mesh.scale.set(.74,1,.74);
  }
  if (!twinJet) {
    const jet=new T.ConeGeometry(.053,.42,12);
    jet.rotateX(-Math.PI/2);
    const positions=[];
    const p=jet.attributes.position;
    for(const side of [-1,1]) for(const i of jet.index.array) {
      positions.push(p.getX(i)+side*.62,p.getY(i),p.getZ(i)-.21);
    }
    twinJet=new T.BufferGeometry();
    twinJet.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    jet.dispose();
  }
  flame.geometry=twinJet;
  flame.position.set(0,.395,-2.04);
  flame.scale.set(1,1,1);
}

export function createFleetVehicle({model='gt',paint=false,fld='nightrunner',cop='mixed'}={}) {
  let car;
  if (model === 'civil') {
    // Classic Muscle car by Alexus16, CC BY 4.0, adapted in models.js.
    // 0 and 1 belong to the city/compact prototypes. See CREDITS.md.
    car = createVehicle('traffic',2);
    fitExhaust(car);
    Object.assign(car.userData,{skin:'civil',wheelRadius:.312,wheelbase:2.253});
    for (const {steering} of car.userData.wheels) steering.position.y = car.userData.wheelRadius;
  } else if (model === 'interceptor') {
    car = createVehicle('cop',0,cop === 'mixed' ? 'patrol' : cop);
    // Decommissioned. The live patrol keeps its independent signals.
    car.userData.blue.visible = car.userData.red.visible = false;
  } else {
    model = 'gt';
    car = createVehicle('fld',0,fld);
  }
  if (paint) applyCopper(car);
  car.userData.model = model;
  return car;
}
