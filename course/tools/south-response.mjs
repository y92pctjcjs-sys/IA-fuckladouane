import {start,advice,tick,dt} from '../south/drive.js';
for(const index of [0,1]){
 for(const delay of [0,.12,.24,.32,.4,.5,.65,.8,1]){
  const r=start({traffic:false,passiveRate:0});
  r.s=index?1305:420;r.speed=48;r.nitro=0;r.picks=[0,0];if(index)r.exits.push({});
  let onset,release,peak=0,held=false;
  while(r.time<15&&r.s<(index?1680:780)){
    const a=advice(r);
    if(a?.now)onset??=r.time;
    if(r.time>=onset+delay&&release===undefined)held=true;
    if(r.drifting&&a?.gap< -28)release??=r.time;
    if(!a||a.gap>300||r.time>=release+.17)held=false;
    tick(r,held);peak=Math.max(peak,Math.abs(r.x));
  }
  console.log(index,delay,r.time.toFixed(2),r.hitSerial,r.wrecks,peak.toFixed(1),r.exits[index]?.scrub.toFixed(1),r.exits[index]?.precise,Math.round(r.nitro),Math.round((r.exits[index]?.speed??0)*3.6))
 }
}
