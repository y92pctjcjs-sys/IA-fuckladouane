import {start,advice,tick,junction,choose} from '../south/drive.js';
import {readers} from '../south/routes.js';
import assert from 'node:assert/strict';
for(let n=0;n<8;n++){
 const route=n.toString(2).padStart(3,'0');
 let idleTime;
 for(const style of ['idle','brake','visa']){
   const r=start({map:'canyon'});
   while(r.state==='RACE'&&r.time<150){
     const i=junction(r);if(i>=0)choose(r,+route[i]);
     const k=r.checks.length,post=readers[k];
     if(style==='visa'&&post&&r.picks[k]===post.branch&&r.s>post.s-145&&r.lane!==post.lane)
       choose(r,Number(post.lane>0));
     tick(r,style!=='idle'&&!!advice(r)?.now);
   }
   assert.equal(r.state,'DONE');assert.equal(r.picks.join(''),route);
   if(style==='idle')idleTime=r.time;
   if(style==='brake'){
     assert.equal(r.wrecks,0,route);
     assert.ok(r.time<idleTime,route+' should reward braking');
   }
   console.log(route,style,r.time.toFixed(2),r.seals,r.wrecks,r.hitSerial,r.exits.length);
 }
}
