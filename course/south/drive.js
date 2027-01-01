import {installPropulsion,boostTick,cutBoost,interruptGesture,recharge} from '../propulsion.js';
import {specs} from '../powertrain.js';
import {createCareer,CAREER_KEY} from '../career.js';
import {sweptContact} from '../contacts.js';
import {rampTick} from './ramp.js';
import {sample,turns} from './road.js';

export const dt=1/120, finish=2100, forks=[400,1300];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function readGarage(storage){
  let raw=null;
  try{raw=(storage??globalThis.localStorage)?.getItem(CAREER_KEY)}catch{}
  const profile=createCareer({getItem:()=>raw,setItem(){}},null).data;
  return {model:profile.model,level:profile.cars[profile.model].level};
}
export function start({model='gt',level=0,traffic=true,passiveRate=1.6}={}){
  const cop={picks:[null,null],type:'cop',s:60,x:3.6,speed:32,active:true};
  const r={state:'RACE',drive:specs(model,level),s:0,time:0,speed:32,x:0,vx:0,yaw:0,lane:0,
    rampSelected:false,airTime:0,driftMetres:0,height:0,pitch:0,ramp:'ground',airborne:false,landTime:-5,splits:[],draft:0,passes:0,passTime:-5,picks:[null,null],nitro:100,boosting:false,heatKick:0,hitSerial:0,impact:0,phase:'DRIVE',
    grace:0,hold:0,drifting:false,driftBlend:0,earned:0,exits:[],wrecks:0,
    cars:traffic?[cop,{type:'truck',s:310,x:-3.7,speed:19,picks:[0,0]},{type:'truck',s:940,x:3.6,speed:24,picks:[0,0]},{type:'truck',s:440,x:0,speed:14,picks:[1,1]},{type:'truck',s:1090,x:0,speed:14,picks:[1,1]}]:[],
    cops:traffic?[cop]:[],playTaunts:false,pressure:0,seed:89};
  installPropulsion(r);r.propulsion.impulseSeconds=1.85;r.propulsion.passiveRate=passiveRate;
  return r;
}
export function junction(r){
  return forks.findIndex(s=>r.s>=s-365&&r.s<s-55);
}
export function rampWindow(r){return r.s>=1540&&r.s<1775}
export function choose(r,side){
  if(r.airborne||r.ramp==='climb'||r.phase!=='DRIVE'||r.state!=='RACE'||![0,1].includes(side))return;
  if(rampWindow(r)){
    r.rampSelected=side===0;
    return;
  }
  if(r.s>=1775&&r.s<1960)return;
  const i=junction(r);
  if(i>=0)r.picks[i]=side;
  else if(!forks.some(s=>r.s>=s-55&&r.s<s+20))r.lane=clamp(r.lane+side*2-1,-1,1);
}
export function advice(r){
  const turn=turns(r.picks).find(t=>r.s<t.end);
  if(!turn)return null;
  const target=Math.sqrt(14*turn.grip/Math.abs(turn.k));
  const braking=Math.max(0,(r.speed**2-target**2)/(2*r.drive.braking*turn.grip));
  const gap=turn.start-r.s;
  return {turn,target,gap,braking,now:gap<=braking+.23*r.speed&&r.speed>target+1};
}
export function contact(r,normal,wall=true){
  if(r.phase!=='DRIVE'||(!wall&&r.grace>0))return;
  r.hitSerial++;r.impact=Math.min(1,normal/16);
  r.impactKind=normal<4?'scrape':wall?'wall':'vehicle';
  r.earned=0;r.drifting=false;
  if(normal<4){r.speed*=.96;return}
  if(!wall&&r.propulsion.mode==='collapse'){r.speed*=.97;return}
  cutBoost(r);interruptGesture(r);
  if(wall&&normal>=10){
    r.phase='WRECK';r.wrecks++;r.timer=.55;r.speed*=.28;r.hold=0;
  }else r.speed*=.69;
}
function trafficTick(r,oldS,oldX){
  r.draft=0;r.rear=null;
  for(const car of r.cars){
    const before=car.s,prevX=car.x;
    if(car.type==='cop'){
      // A patrol commits at its own fork. The player can decoy it and switch.
      for(let i=0;i<2;i++)if(car.picks[i]===null&&car.s>=forks[i]-78)
        car.picks[i]=r.picks[i]??1;
      const exposed=car.picks[car.s<1100?0:1]===1;
      car.speed=clamp(39+(r.s-car.s)*.16+(exposed?9:0),24,61);
      car.x+=clamp((exposed?2.45:3.6)-car.x,-dt*2,dt*2);
    }
    car.s+=car.speed*dt/sample(car.s,car.picks??r.picks).scale;
    const route=car.picks??r.picks;
    const here=sample(car.s,r.picks),there=sample(car.s,route);
    const shift=there.x-here.x;
    const touch=Math.abs(there.y-here.y-r.height)<2.5&&sweptContact(before-oldS,prevX-oldX+shift,car.s-r.s,car.x-r.x+shift,5,2.1);
    const gap=car.s-r.s,lateral=Math.abs(car.x-r.x+shift);
    if(Math.abs(there.y-here.y-r.height)<2.5&&r.phase==='DRIVE'){
      if(gap<0&&gap> -38&&lateral<8&&(!r.rear||-gap<r.rear.distance))
        r.rear={distance:-gap,x:car.x-r.x+shift,type:car.type};
      if(gap>9&&gap<42&&lateral<1.6&&r.speed>car.speed&&!r.boosting){
        const gain=Math.min(9-(car.drafted||0),6*dt);
        if(gain>0){r.draft=1;recharge(r,gain);car.drafted=(car.drafted||0)+gain}
      }
      if(touch)car.dirty=true;
      if(gap< -5&&!car.passed){
        car.passed=true;
        if(!car.dirty&&lateral>2.1&&lateral<3.65&&r.speed>car.speed+3&&!r.boosting){
          recharge(r,9);r.passes++;r.passTime=r.time;
        }
      }
    }
    if(touch&&!car.touch){contact(r,Math.abs(r.speed-car.speed)*.5,false);car.touch=true}
    if(Math.abs(car.s-r.s)>9||Math.abs(car.x-r.x)>3)car.touch=false;
  }
}
export function tick(r,brake=false,now=(r.time+dt)*1000){
  if(r.state!=='RACE')return;
  const oldS=r.s,oldX=r.x;
  r.time+=dt;r.impact=Math.max(0,r.impact-2*dt);r.grace=Math.max(0,r.grace-dt);
  if(r.phase!=='DRIVE'){
    interruptGesture(r);r.timer-=dt;
    if(r.phase==='WRECK'){
      r.speed*=.96;r.yaw+=dt*4;
      if(r.timer<=0){
        r.phase='RECOVER';r.timer=.58;r.speed=18;r.yaw=r.vx=0;
        r.lane=(r.s>=1540?[0,1]:[0,-1,1]).find(l=>r.cars.every(c=>Math.abs(c.s-r.s)>8||Math.abs(c.x-l*3.4)>2.2))??0;
        r.x=r.lane*3.4;
      }
    }else if(r.timer<=0){r.phase='DRIVE';r.grace=.9}
    trafficTick(r,oldS,oldX);return;
  }
  for(const [i,s] of forks.entries())if(r.s>=s-55&&r.picks[i]===null)r.picks[i]=0;
  if(r.s>=1615&&r.s<1840)r.lane=r.rampSelected?-1:0;
  if(r.ramp==='missed'&&r.s<1950)r.lane=0;
  const road=sample(r.s,r.picks),a=advice(r),d=r.drive;
  const push=boostTick(r,dt,{brake},now);
  r.hold=brake?r.hold+dt:0;
  const inTurn=a&&a.gap<18&&r.s<a.turn.end;
  r.drifting=!!(inTurn&&r.hold>.19&&r.speed>20&&r.speed>a.target*.76);
  r.driftBlend+=((r.drifting?1:0)-r.driftBlend)*dt*9;
  const cap=push?d.boostSpeed+push.extra:d.speed;
  const acc=brake?-(r.drifting?4:d.braking*road.grip):r.speed>cap?-9:d.acceleration*(push?.push??1);
  if(!r.airborne)r.speed=clamp(r.speed+acc*dt,12,Math.max(r.speed,cap));
  const demand=r.speed**2*Math.abs(road.k);
  const deficit=Math.max(0,demand-14*road.grip*(r.drifting?1.48:1)*(push?.grip??1));
  const slip=-Math.sign(road.k)*deficit*2.15;
  const steer=clamp((3.4*r.lane-r.x)*3,-8,8);
  r.vx+=dt*(slip+(steer-r.vx)*(deficit>0?.85:d.grip*road.grip));
  r.x+=r.vx*dt;
  r.yaw+=(r.vx*.017+(inTurn?Math.sign(a.turn.k)*.34*r.driftBlend:0)-r.yaw)*dt*10;
  r.s+=dt*r.speed/road.scale;
  if(r.drifting&&demand>7&&deficit<6&&Math.abs(r.yaw)>.09)r.earned=Math.min(24,r.earned+r.speed*dt*.65);
  if(Math.abs(r.x)>road.width-1){
    const normal=Math.abs(r.vx);
    r.x=Math.sign(r.x)*(road.width-1.05);r.vx*=-.2;r.lane=0;
    contact(r,normal);
  }
  if(r.drifting)r.driftMetres+=r.speed*dt;
  const flight=r.airborne;
  if(flight)r.airTime+=dt;
  if(rampTick(r,oldS,dt)==='wreck'){
    r.splits.length=Math.min(18,r.splits.length);
    contact(r,14);
    trafficTick(r,r.s,r.x);return;
  }
  if(flight&&r.ramp==='landed'){
    r.landingGain=Math.min(87-r.speed,5);r.speed+=r.landingGain;
    r.landTime=r.time;
    recharge(r,15);
  }
  trafficTick(r,oldS,oldX);
  const t=turns(r.picks)[r.exits.length];
  if(t&&r.s>=t.end+10&&r.phase==='DRIVE'&&Math.abs(r.vx)<2){
    const gain=r.earned>=6&&!brake&&!r.boosting?Math.min(100-r.nitro,r.earned):0;
    recharge(r,gain);r.earned=0;
    r.exits.push({time:r.time,speed:r.speed,x:r.x,s:r.s,gain});
  }
  if(r.s>=(r.splits.length+1)*100)r.splits.push(r.time);
  if(r.s>=finish){r.state='DONE';r.s=finish}
}
