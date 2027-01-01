import {start,advice,tick,choose,junction} from '../south/drive.js';
import {queueNitro} from '../propulsion.js';
for(const path of ['00','01','10','11'])for(const style of ['idle','brake','drift']){
 const r=start({passiveRate:Number(process.argv[2]??1.6)});let fired=0,held=false,peak=0;
 while(r.state==='RACE'&&r.time<100){
   const i=junction(r);if(i>=0)choose(r,+path[i]);
   const a=advice(r);
   if(a?.now&&style==='drift'&&a.target<45&&a.gap>0)held=true;
   if(!a||a.gap< -38||a.gap>200)held=false;
   if(style==='drift'&&r.exits.length>fired){queueNitro(r,r.time*1000);fired++}
   tick(r,style==='brake'?!!a?.now:held);
   peak=Math.max(peak,Math.abs(r.x));
 }
 console.log(path,style,r.time.toFixed(2),r.hitSerial,r.wrecks,peak.toFixed(2),r.exits.map(e=>[e.speed*3.6,e.gain,e.s,e.time].map(Math.round)));
}
