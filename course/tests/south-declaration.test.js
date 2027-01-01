import test from 'node:test';
import assert from 'node:assert/strict';
import {start,choose,tick,advice} from '../south/drive.js';
import {queueNitro} from '../propulsion.js';
import {declarationCue} from '../south/declaration.js';

function crossing(lane,amount=100,double=true){
 const r=start();r.nitro=amount;
 while(r.s<736)tick(r,!!advice(r)?.now);
 if(lane)choose(r,0);
 while(r.s<815)tick(r);
 if(lane&&amount===100)assert.match(declarationCue(r),/DOUBLE/);
 queueNitro(r,r.time*1000);if(double)queueNitro(r,r.time*1000+145);
 while(r.s<925)tick(r);
 return r;
}
test('Only a full double tap through the left reader diverts the patrol',()=>{
 for(const r of [crossing(false),crossing(true,35),crossing(true,100,false)]){
   assert.equal(r.stamp,'ordinary');assert.equal(r.form,null);
 }
 const r=crossing(true);assert.equal(r.stamp,'escaped');assert.equal(r.nitro,0);
 const cop=r.cops[0],form=r.form;
 while(r.s<1400){
   const before=cop.s;choose(r,0);tick(r);
   assert.ok(cop.s>=before&&cop.s-before<=61/120+1e-6);
 }
 assert.equal(r.form,form);assert.equal(cop.picks[1],1);assert.equal(r.picks[1],0);
 while(r.s<1750)tick(r,!!advice(r)?.now);
 assert.equal(r.form,null);assert.equal(r.stamp,'escaped');
});
