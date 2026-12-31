import test from 'node:test';
import assert from 'node:assert/strict';
import {readPad} from '../controller.js';
test('standard gamepad noise, proportional steer, triggers and independent actions',()=>{
  const pad={axes:[-.125,0],buttons:[]};
  assert.equal(readPad(pad).steer,0);
  pad.axes[0]=-.575;
  assert.ok(Math.abs(readPad(pad).steer+.5)<1e-8);
  for(const n of [0,2,6,9,15])pad.buttons[n]={pressed:true};
  const input=readPad(pad);
  assert.equal(input.steer,1);
  assert.ok(input.pause&&input.drift&&input.brake&&input.nitro);
  assert.equal(readPad({axes:[NaN],buttons:[]}).steer,0);
});
