// node course/tools/south-pressure.mjs
// Each pair uses the same GT, Fret, gate boost and braking policy. Only the
// left swipe differs. Compare longitudinal gaps only on a shared second fork.
// The requested delay has no effect if the second turn never shows FREINE.
import assert from 'node:assert/strict';
import {start,choose,tick,advice,junction,dt} from '../south/drive.js';
import {queueNitro} from '../propulsion.js';

function run(second,delay,divert){
  const r=start(),cop=r.cops[0],phases=new Set();
  let firstCue=null,swiped=false,boosted=false,minGap=Infinity,atGate=null;
  while(r.state==='RACE'&&r.time<90){
    const j=junction(r);
    if(j>=0&&r.picks[j]===null)choose(r,j===0?0:second);
    if(divert&&!swiped&&r.s>=736){choose(r,0);swiped=true}
    if(!boosted&&r.s>=815){
      queueNitro(r,r.time*1000);queueNitro(r,r.time*1000+145);boosted=true;
    }
    const a=advice(r);
    if(r.s>1300&&a?.now)firstCue??=r.time;
    const brake=!!a?.now&&(r.s<=1300||r.time-firstCue>=delay-dt/2);
    tick(r,brake);
    if(r.stamp&&atGate===null)atGate=r.time;
    if(r.inspection?.phase)phases.add(r.inspection.phase);
    if(r.s>=1300&&r.s<1800&&cop.picks[1]===second)
      minGap=Math.min(minGap,Math.abs(cop.s-r.s));
  }
  assert.equal(r.state,'DONE');assert.deepEqual(r.picks,[0,second]);
  assert.equal(r.stamp,divert?'escaped':'ordinary');assert.equal(r.collapses,1);
  return {route:second?'Express':'Service',delayMs:delay*1000,cue:firstCue!==null,stamp:r.stamp,
    gateS:+atGate.toFixed(3),finishS:+r.time.toFixed(3),cop:cop.picks[1]?'Express':'Service',
    shared:cop.picks[1]===second,gapM:Number.isFinite(minGap)?+minGap.toFixed(1):null,
    hits:r.hitSerial,wrecks:r.wrecks,exitKmh:Math.round(r.exits[1].speed*3.6),
    phases:[...phases].join('/'),stops:r.inspection?.stops??null};
}
const rows=[];
for(const second of [0,1])for(const delay of [0,.8]){
  const ordinary=run(second,delay,false),diverted=run(second,delay,true);
  assert.equal(ordinary.gateS,diverted.gateS);
  rows.push({...ordinary,savedS:0},{...diverted,savedS:+(ordinary.finishS-diverted.finishS).toFixed(3)});
}
console.table(rows);
