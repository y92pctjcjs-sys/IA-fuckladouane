import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {testCanvas} from './helpers/canvas.js';
import {createFleetVehicle} from '../fleet.js';
import {animateVehicle} from '../models.js?v=fld-route-003';
import {VEHICLE_SKINS} from '../vehicle-skins.js';

const previous = globalThis.document;
globalThis.document = {createElement:testCanvas};
test.after(() => {
  if(previous === undefined) delete globalThis.document;
  else globalThis.document = previous;
});

test('the three player cars have distinct, bounded bodies and animated wheels and boost', () => {
  const shapes = new Set();
  for (const model of ['gt','civil','interceptor']) {
    const car = createFleetVehicle({model});
    const {wheels,wheelRadius,flame} = car.userData;
    assert.equal(car.userData.model,model);
    assert.equal(wheels.length,4);
    car.updateMatrixWorld(true);
    const box = new T.Box3();
    let triangles = 0;
    car.traverseVisible(mesh => {
      if (!mesh.isMesh || mesh.userData.cpuTextureOnly) return;
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
      triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count)/3;
    });
    const size = box.getSize(new T.Vector3());
    assert.ok(size.x > 1.8 && size.x < 2.12 && size.z > 3.9 && size.z < 4.25);
    assert.ok(Math.abs(box.min.y) < .01,model);
    assert.ok(triangles > 5000 && triangles < 30000);
    shapes.add(size.toArray().map(n => n.toFixed(2)).join());
    assert.equal(flame.visible,false);
    animateVehicle(car,{speed:25,steer:.5,state:'RACE',boosting:true},.01);
    assert.equal(flame.visible,true);
    for (const {steering,rolling,front} of wheels) {
      assert.equal(steering.rotation.y,front ? .15 : 0);
      assert.ok(Math.abs(rolling.rotation.x-.25/wheelRadius) < .00001);
    }
  }
  assert.equal(shapes.size,3);
});

test('finish changes real body meshes without changing the source liveries or traffic materials', () => {
  for (const skin of [...VEHICLE_SKINS,{id:'civil'}]) {
    const model = skin.kind === 'fld' ? 'gt' : skin.kind === 'cop' ? 'interceptor' : 'civil';
    const options = {model,[skin.kind]:skin.id};
    const original = createFleetVehicle(options);
    const {paint} = original.userData;
    const before = paint.color.getHex();
    const painted = createFleetVehicle({...options,paint:true});
    const finish = painted.userData.paint;
    assert.equal(painted.userData.skin,skin.id);
    assert.equal(painted.getObjectByName('Chassis').material,finish);
    assert.notEqual(finish.color.getHex(),before);
    assert.equal(finish.map,paint.map);
    assert.equal(paint.color.getHex(),before);
    assert.equal(original.getObjectByName('Chassis').material,paint);
    assert.equal(createFleetVehicle({...options,paint:true}).userData.paint,finish);
  }
});
