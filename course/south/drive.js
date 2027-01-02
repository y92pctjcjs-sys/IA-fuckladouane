import {gapTick} from './gap.js';
import {motor,steerTo} from './motor.js';
import {spinTick,cancelSpin} from './spin.js';
import {climb} from './climb.js';
import {installPropulsion,boostTick,cutBoost,interruptGesture,recharge} from '../propulsion.js';
import {specs} from '../powertrain.js';
import {createCareer,CAREER_KEY} from '../career.js';
import {sweptContact} from '../contacts.js';
import {inspect,newInspection} from './inspection.js';
import {declaration} from './declaration.js';
import {rampTick} from './ramp.js';
import {south,canyon,canyonTick} from './routes.js';

export const dt=1/120, finish=south.finish, forks=south.forks;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
export function readGarage(storage){
  let raw=null;
  try{raw=(storage??globalThis.localStorage)?.getItem(CAREER_KEY)}catch{}
  const profile=createCareer({getItem:()=>raw,setItem(){}},null).data;
  return {model:profile.model,level:profile.cars[profile.model].level};
}
export function start({tune=null,map='south',model='gt',level=0,traffic=true,passiveRate=1.6}={}){
  const route=map==='climb'?climb:map==='canyon'?canyon:south;
  const cop={picks:route.forks.map(()=>null),type:'cop',s:60,x:3.6,speed:32,active:true};
  const r={route,climb:route===climb,line:0,pedal:1,metres:0,load:1,canyon:route!==south,checks:[],seals:0,inspection:newInspection(),stamp:null,form:null,state:'RACE',drive:tune??specs(model,level),s:0,time:0,speed:32,x:0,vx:0,yaw:0,lane:0,
    rampSelected:false,airTime:0,driftMetres:0,height:0,pitch:0,ramp:'ground',airborne:false,landTime:-5,splits:[],draft:0,passes:0,passTime:-5,picks:route.forks.map(()=>null),nitro:100,boosting:false,heatKick:0,hitSerial:0,impact:0,phase:'DRIVE',
    scrub:0,slideLoss:0,turnDirty:false,releaseAt:null,exitPush:0,grace:0,hold:0,drifting:false,driftBlend:0,earned:0,exits:[],wrecks:0,
    cars:traffic?[cop,{type:'truck',s:310,x:-3.7,speed:19,picks:[0,0]},{type:'truck',s:940,x:3.6,speed:24,picks:[0,0]},{type:'truck',s:440,x:0,speed:14,picks:[1,1]},{type:'truck',s:1090,x:0,speed:14,picks:[1,1]}]:[],
    cops:traffic?[cop]:[],playTaunts:false,pressure:0,seed:89};
  if(r.climb){r.cars=traffic?climb.traffic():[];r.cops=[]}
  else if(r.canyon&&traffic){
    cop.s=102;cop.x=-3.6;
    r.cars=[cop,...[
      [190,3.55,20,[1,0,1]],[510,0,21,[1,1,1]],[956,-3.6,18,[0,0,1]],
      [1430,0,22,[1,0,1]],[1830,-3.6,16,[1,1,0]]
    ].map(([s,x,speed,picks])=>({type:'truck',s,x,speed,picks}))];
  }
  r.series=tune?Number(String(tune.level).split('-')[0]):0;
  r.paint=['#c6c7ff','#55e4f2','#dc81ff','#ffbf44'][r.series];
  if(r.climb)r.inTunnel=false;
  installPropulsion(r);r.propulsion.impulseSeconds=1.85;r.propulsion.passiveRate=passiveRate;
  return r;
}
export function junction(r){
  return r.route.forks.findIndex(s=>r.s>=s-365&&r.s<s-55);
}
export function rampWindow(r){return !r.canyon&&r.s>=1540&&r.s<1775}
export function choose(r,side){
  if(r.airborne||r.ramp==='climb'||r.phase!=='DRIVE'||r.state!=='RACE'||![0,1].includes(side))return;
  if(r.climb){steerTo(r,3.4*clamp(r.lane+side*2-1,-1,1));return}
  if(rampWindow(r)){
    r.rampSelected=side===0;
    return;
  }
  if(!r.canyon&&r.s>=1775&&r.s<1960)return;
  const i=junction(r);
  if(i>=0)r.picks[i]=side;
  else if(!r.route.forks.some(s=>r.s>=s-55&&r.s<s+20))r.lane=clamp(r.lane+side*2-1,-1,1);
}
export function advice(r){
  const turn=r.route.turns(r.picks).find(t=>r.s<t.end);
  if(!turn)return null;
  const target=Math.sqrt(14*turn.grip/Math.abs(turn.k));
  const braking=Math.max(0,(r.speed**2-target**2)/(2*r.drive.braking*turn.grip));
  const gap=turn.start-r.s;
  return {turn,target,gap,braking,now:gap<=braking+.23*r.speed&&r.speed>target+1};
}
export function contact(r,normal,wall=true){
  if(r.phase!=='DRIVE'||(!wall&&r.grace>0))return;
  r.hitSerial++;cancelSpin(r);r.impact=Math.min(1,normal/16);
  r.impactKind=normal<4?'scrape':wall?'wall':'vehicle';
  r.earned=0;r.drifting=false;r.exitPush=0;
  if(r.hold||r.driftBlend>.05||r.releaseAt!==null)r.turnDirty=true;
  if(normal<4){r.speed*=.96;return}
  if(!wall&&r.propulsion.mode==='collapse'){r.speed*=.97;return}
  cutBoost(r);interruptGesture(r);
  if(wall&&normal>=10){
    r.phase='WRECK';r.wrecks++;r.timer=.55;r.speed*=.28;r.hold=0;
  }else r.speed*=.69;
}
function trafficTick(r,oldS,oldX){
  if(!r.canyon)declaration(r,oldS,dt);
  const {forks,sample}=r.route;
  r.draft=0;r.rear=null;
  for(const car of r.cars){
    const before=car.s,prevX=car.x;
    if(car.type==='cop'){
      // A patrol commits at its own fork. The player can decoy it and switch.
      for(let i=0;i<forks.length;i++)if(car.picks[i]===null&&car.s>=forks[i]-78)
        car.picks[i]=r.form?.picks[i]??r.picks[i]??0;
      const current=r.canyon?(car.s<1450?0:car.s<2300?1:2):(car.s<1100?0:1);
      const exposed=car.picks[current]===1;
      const target=r.form??r;
      car.speed=clamp(39+(target.s-car.s)*.16+(exposed?9:0),24,61);
      car.x+=clamp((r.form?.x??(exposed?2.45:3.6))-car.x,-dt*2,dt*2);
    }
    car.s+=car.speed*dt/sample(car.s,car.picks??r.picks).scale;
    if(r.climb&&car.x>0&&car.s>2900)car.x=Math.max(0,car.x-1.6*dt);
    const route=car.picks??r.picks;
    const here=sample(car.s,r.picks),there=sample(car.s,route);
    const shift=there.x-here.x;
    const oldShift=sample(before,route).x-sample(before,r.picks).x;
    const broad=Math.abs(Math.sin(r.spin?.angle??0));
    const touch=Math.abs(there.y-here.y-r.height)<2.5&&sweptContact(before-oldS,prevX-oldX+oldShift,car.s-r.s,car.x-r.x+shift,5-broad,2.1+broad);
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
    if(!touch&&(Math.abs(gap)>9||lateral>3||Math.abs(there.y-here.y-r.height)>=2.5))car.touch=false;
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
        r.lane=(!r.canyon&&r.s>=1540?[0,1]:[0,-1,1]).find(l=>r.cars.every(c=>Math.abs(c.s-r.s)>8||Math.abs(c.x-l*3.4)>2.2))??0;
        r.x=r.lane*3.4;r.line=r.x;
      }
    }else if(r.timer<=0){r.phase='DRIVE';r.grace=.9}
    trafficTick(r,oldS,oldX);return;
  }
  for(const [i,s] of r.route.forks.entries())if(r.s>=s-55&&r.picks[i]===null)r.picks[i]=0;
  if(!r.canyon&&r.s>=1615&&r.s<1840)r.lane=r.rampSelected?-1:0;
  if(r.ramp==='missed'&&r.s<1950)r.lane=0;
  const road=r.route.sample(r.s,r.picks),a=advice(r),d=r.drive;
  if(!r.canyon)inspect(r,dt);
  const push=boostTick(r,dt,{brake},now);
  const wasSliding=r.drifting;
  r.hold=brake?r.hold+dt:0;
  const inTurn=a&&a.gap<18&&r.s<a.turn.end;
  r.drifting=!!(inTurn&&r.hold>.19&&r.speed>20&&r.speed>a.target*.76);
  if(wasSliding&&!brake&&a&&a.gap<=-24&&a.gap>=-49&&Math.abs(r.vx)<4&&!r.turnDirty)
    r.releaseAt=r.s;
  if(r.s<r.route.turns(r.picks)[r.exits.length]?.start-25&&r.driftBlend<.01)r.turnDirty=false;
  if(brake&&r.releaseAt!==null)r.releaseAt=null;
  r.driftBlend+=((r.drifting?1:0)-r.driftBlend)*dt*9;
  // Throttle returns over a short interval after an on-line exit.
  if(brake)r.exitPush=0;
  const launch=r.exitPush;r.exitPush=Math.max(0,r.exitPush-dt);
  // Lateral slip uses traction that would otherwise feed acceleration.
  r.slideLoss=Math.max(0,r.slideLoss-dt);
  const traction=1-.85*Math.min(1,r.slideLoss*2.5);
  const cap=push?d.boostSpeed+push.extra:d.speed+launch*8;
  const acc=brake?-(r.drifting?4:d.braking*road.grip):r.speed>cap?-9:d.acceleration*traction*(push?.push??(1+launch*1.6));
  const checking=r.inspection.phase==='checking';
  const force=checking&&!brake?(push?acc-19:r.speed>26?-19:0):acc;
  if(!r.airborne){
    const net=r.climb?motor(r,road,brake,push,traction,launch):force;
    r.speed=clamp(r.speed+(r.spin?Math.min(0,net):net)*dt,12,r.climb?100:Math.max(r.speed,cap));
  }
  const demand=r.speed**2*Math.abs(road.k);
  const deficit=Math.max(0,demand-14*road.grip*(r.drifting?1.48:1)*(push?.grip??1));
  // Carrying more lateral load than the tyres can handle scrubs speed.
  // Limit the correction once per bend, so a late tap cannot buy free grip.
  if(inTurn&&deficit>0&&(brake||r.driftBlend>.2)){
    const loss=Math.min(16-r.scrub,deficit*dt*2.7);
    r.speed=Math.max(12,r.speed-loss);r.scrub+=loss;
    if(r.scrub>2)r.slideLoss=Math.min(1.7,(r.scrub-2)*.34);
  }
  const slip=-Math.sign(road.k)*deficit*(r.canyon?3.2:2.15);
  const response=r.climb?clamp(48/r.speed,.58,1.12):1;
  const limit=r.climb?d.steering*response:8;
  const steer=clamp(((r.climb?r.line:3.4*r.lane)-r.x)*3*response,-limit,limit);
  r.vx+=dt*(slip+(steer-r.vx)*(deficit>0?.85:d.grip*road.grip));
  r.x+=r.vx*dt;
  r.yaw+=(r.vx*.017+(inTurn?Math.sign(a.turn.k)*.34*r.driftBlend:0)-r.yaw)*dt*10;
  r.s+=dt*r.speed/road.scale;
  r.metres+=dt*Math.hypot(r.speed,r.vx);
  if(r.drifting&&demand>7&&deficit<6&&Math.abs(r.yaw)>.09)r.earned=Math.min(24,r.earned+r.speed*dt*.65);
  const sideClearance=road.width-1-Math.abs(Math.sin(r.spin?.angle??0));
  if(Math.abs(r.x)>sideClearance){
    const normal=Math.abs(r.vx);
    r.x=Math.sign(r.x)*(sideClearance-.05);r.vx*=-.2;r.lane=0;r.line=0;
    contact(r,normal);
  }
  if(r.drifting)r.driftMetres+=r.speed*dt;
  const flight=r.airborne;
  if(flight)r.airTime+=dt;
  if(r.climb&&oldS<1840&&r.s>=1840)r.lane=Math.abs(r.x+3.4)<1.55?-1:0;
  if(r.climb&&r.s>=2900){
    if(gapTick(r,oldS,dt)==='wreck'){
      r.line=0;contact(r,14);trafficTick(r,r.s,r.x);return;
    }
  }else if((!r.canyon||r.climb)&&rampTick(r,oldS,dt)==='wreck'){
    r.line=0;r.splits.length=Math.min(18,r.splits.length);
    contact(r,14);
    trafficTick(r,r.s,r.x);return;
  }
  if(flight&&r.ramp==='landed'){
    r.landingGain=clamp((r.climb?100:87)-r.speed,0,5);r.speed+=r.landingGain;
    r.landTime=r.time;
    recharge(r,15);
  }
  trafficTick(r,oldS,oldX);
  if(r.climb&&r.s<2100&&r.ramp==='climb')r.line=-3.4;
  if(r.route===canyon)canyonTick(r,oldS,recharge);
  spinTick(r,dt);
  const t=r.route.turns(r.picks)[r.exits.length];
  if(t&&r.s>=t.end+10&&r.phase==='DRIVE'&&Math.abs(r.vx)<2){
    const clean=r.earned>=6&&!brake&&!r.turnDirty;
    const precise=clean&&r.releaseAt!==null&&r.scrub<3.5&&Math.abs(r.x-(r.climb?r.line:3.4*r.lane))<1.25;
    if(precise)r.exitPush=.72;
    const award=precise?Math.min(24,r.earned+6):r.earned;
    const gain=clean&&!r.boosting?Math.min(100-r.nitro,award):0;
    // Keep an earned exit credit separate from the active impulse.
    if(clean&&r.boosting&&!r.propulsion.full)
      r.propulsion.bank=Math.min(24,r.propulsion.bank+award);
    recharge(r,gain);r.earned=0;
    r.exits.push({time:r.time,speed:r.speed,x:r.x,s:r.s,gain,precise,scrub:r.scrub||0});
    r.scrub=0;r.releaseAt=null;r.turnDirty=false;
  }
  if(r.s>=(r.splits.length+1)*100)r.splits.push(r.time);
  if(r.s>=r.route.finish){r.state='DONE';r.s=r.route.finish}
}
