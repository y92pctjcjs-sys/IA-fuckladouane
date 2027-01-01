import {installPropulsion,boostTick,interruptGesture,cutBoost,recharge,MODES} from './propulsion.js?v=genesis-7a';
import {startMotion,resolveContacts,retired} from './contacts.js?v=genesis-7a';
import {LENGTH,ROUTE_ID,HALF_WIDTH,BLOCKADES,DIMENSIONS,blockadeAhead,screenSteerToRoad} from './track.js?v=fld-route-003';
import {SHORTCUT,DEBRIS,driveSample,drivingCurvature} from './route-options.js?v=fld-route-003';
import {drawEnding} from './ending.js?v=fld-route-003';
import {cinematicDuration} from './victory-drive.js?v=oculaire-victory-006';
import {createPursuers,updatePursuit,moveCivilian} from './pursuit.js?v=genesis-7a';
import {specs,advanceConditions,transitResult} from './powertrain.js?v=fld-route-003';
export const FIXED_DT=1/120;
export const emptyInput=()=>({steer:0,brake:false,drift:false,nitro:false});
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
export function createRace(ending=drawEnding,seed=0xf1d2026){
  return {state:'MENU',previous:null,countdown:3,time:0,cinematic:0,s:0,x:0,vx:0,speed:0,yaw:0,steer:0,
    nitro:100,health:100,pressure:0,capture:0,invulnerable:0,impact:0,impactKind:'',hitSerial:0,
    drifts:0,driftTime:0,driftBlend:0,drifting:false,boosting:false,boostDepleted:false,scraping:false,wallTouch:false,result:null,ending,
    branch:null,shortcutUsed:false,shortcutMetres:0,shortcutMergeUntil:0,debrisHits:0,seed:seed>>>0,undercoverReveals:0,revealSerial:0,lastRevealTime:-100,heatKick:0,escapes:0,pursuitTime:0,nearMisses:0,chain:0,bestChain:0,driftDistance:0,reinforcements:[],
    contacts:new Set(),obstacles:BLOCKADES.flatMap((row,r)=>row.xs.map((x,i)=>({id:`b${r}-${i}`,s:row.s,x,type:'barrier'}))).concat(DEBRIS),
    traffic:Array.from({length:7},(_,i)=>({id:`t${i}`,s:300+i*430,x:[-5,0,5][i%3],speed:23+i%4*2,cruiseSpeed:23+i%4*2,type:'traffic',steer:0,passCounted:false,wasAhead:true})),
    cops:createPursuers(seed)};
}
// Opt in at the menu only. Existing V4 diagnostics and races without a
// configuration retain their own physics and save format.
export function configureRace(r,{model,level}={}){
  if(r.state!=='MENU')throw new Error('Configuration verrouillée pendant la course');
  r.drive=specs(model,level);
  installPropulsion(r);
  r.takedownSerial=0;r.customsDown=0;r.takedownSide=0;r.lastTakedown=-100;r.lastKind='';
  r.weather={rain:0,wetness:0,intensity:.78+.22*(r.seed%97)/96};
  r.reality='day';r.crossings=0;r.distance=0;
  r.controlSeconds=0;r.cleanGates=0;r.gateIndex=0;r.gateClear=false;
  return r;
}
export function start(r){
  if(r.state!=='MENU')return;
  if(r.drive&&r.cops[0])Object.assign(r.cops[0],{s:55,x:0,speed:18,active:true,phase:'escort'});
  r.state='COUNTDOWN';
}
export function pause(r){if(['COUNTDOWN','RACE','ARRIVAL','INTERCEPTION'].includes(r.state)){interruptGesture(r);r.previous=r.state;r.state='PAUSE';}}
export function resume(r){if(r.state==='PAUSE'){r.state=r.previous;r.previous=null;}}
export function finish(r,won,reason=''){
  if(r.state!=='RACE'||r.result)return false;
  const scoring=r.drive?transitResult(r,won,LENGTH):{
    score:Math.max(0,Math.round((won?30000:r.s)+r.health*60+Math.min(2400,r.nearMisses*240)+Math.min(1800,r.escapes*450)+Math.min(1800,r.driftDistance*.6)-r.time*15))
  };
  r.result=Object.freeze({won,reason,route:ROUTE_ID,time:r.time,health:r.health,drifts:r.drifts,
    nearMisses:r.nearMisses,escapes:r.escapes,bestChain:r.bestChain,undercoverReveals:r.undercoverReveals,
    shortcut:r.shortcutUsed,shortcutMetres:r.shortcutMetres,debrisHits:r.debrisHits,...scoring,ending:won?r.ending():'caught'});
  r.state=won?'ARRIVAL':'INTERCEPTION';r.cinematic=0;cutBoost(r);r.boosting=false;return true;
}
export function hit(r,damage,impulse=0,kind='impact',otherSpeed=null){
  if(r.state!=='RACE'||r.invulnerable>0)return false;
  if(r.drive&&kind==='vehicle'){
    const protection=MODES[r.propulsion.mode]?.damage??1;
    if(!protection)return false;
    damage=Math.round(damage*protection);
  }
  if(r.drive&&kind==='barrier')cutBoost(r);
  // A parallel brush costs less than striking a slow car at full boost.
  // Keep the full lateral deflection so the player still needs to recover.
  const severity=r.drive&&kind==='vehicle'&&Number.isFinite(otherSpeed)
    ? .35+.65*Math.min(1,Math.abs(r.speed-otherSpeed)/28) : 1;
  r.health=Math.max(0,r.health-(severity===1?damage:Math.round(damage*severity)));
  r.speed*=kind==='scrape'?.88:kind==='vehicle'?1-.24*severity:.68;
  r.vx+=impulse;r.invulnerable=1.05;r.impact=severity;r.impactKind=kind;r.hitSerial++;r.chain=0;return true;
}
export function overlaps(r,object){
  const a=r.drive?.model==='interceptor'?DIMENSIONS.cop:DIMENSIONS.player,b=DIMENSIONS[object.type]||DIMENSIONS.traffic;
  // Objects on the main road cannot hit through the forest into the branch.
  if(r.branch){
    if(Math.abs(r.s-object.s)>120)return false;
    const p=driveSample(r.s,r.x,r.branch),q=driveSample(object.s,object.x),dx=q.x-p.x,dz=q.z-p.z;
    return Math.abs(dx*Math.sin(p.angle)+dz*Math.cos(p.angle))<a.halfLength+b.halfLength-.12&&Math.abs(dx*Math.cos(p.angle)-dz*Math.sin(p.angle))<a.halfWidth+b.halfWidth-.12;
  }
  // Small tolerance at the edges makes glancing contacts forgiving.
  return Math.abs(r.s-object.s)<a.halfLength+b.halfLength-.12&&Math.abs(r.x-object.x)<a.halfWidth+b.halfWidth-.12;
}
// Track the whole car through the announced lane. Neither immunity nor
// driving the forest branch past the main road's gate counts as clearance.
function observeGate(r,previousS){
  const row=BLOCKADES[r.gateIndex];
  if(!row||r.s<row.s-3)return;
  if(previousS<row.s-3)r.gateClear=true;
  if(r.s<=row.s+3&&(r.branch||Math.abs(r.x-row.gap)>2.35))r.gateClear=false;
  if(r.s>row.s+10){
    if(r.gateClear)r.cleanGates++;
    r.gateClear=false;r.gateIndex++;
  }
}
export function step(r,dt,input=emptyInput(),nowMs=Infinity){
  if(['MENU','PAUSE','RESULTS'].includes(r.state))return;
  dt=clamp(dt,0,.05);
  if(r.state==='COUNTDOWN'){r.countdown-=dt;if(r.countdown<=0){r.state='RACE';r.countdown=0;}return;}
  if(r.state==='ARRIVAL'||r.state==='INTERCEPTION'){r.cinematic+=dt;if(r.cinematic>=cinematicDuration(r.result))r.state='RESULTS';return;}
  if(r.drive)startMotion(r);
  r.time+=dt;r.invulnerable=Math.max(0,r.invulnerable-dt);r.impact=Math.max(0,r.impact-dt*2);
  const speedFactor=1-clamp((r.speed-40)/100,0,.22),gripRequest=Boolean(input.drift&&Math.abs(r.steer)>.18&&r.speed>18);
  r.steer+=(screenSteerToRoad(clamp(input.steer,-1,1))-r.steer)*Math.min(1,dt*(input.steer?7.5:9));
  r.driftBlend+=((gripRequest?1:0)-r.driftBlend)*Math.min(1,dt*(gripRequest?7:9));
  r.drifting=r.driftBlend>.2;
  const drive=r.drive,wet=r.weather?.wetness??0;
  const boost=drive?boostTick(r,dt,input,nowMs):null;
  if(!drive){
    if(!input.nitro)r.boostDepleted=false;
    r.boosting=Boolean(input.nitro&&!r.boostDepleted&&r.nitro>.8&&!input.brake);
  }
  // Braking into a drift must never launch a stopped vehicle.
  const brakeTarget=input.drift&&(!drive||r.speed>=26)?26:0;
  const targetSpeed=input.brake?brakeTarget:r.boosting?(drive?.boostSpeed??68)+(boost?.extra??0):(drive?.speed??48);
  const traction=(drive?.acceleration??10)*(boost?.push??(r.boosting?1.8:1))*(1-wet*.08);
  const acceleration=r.speed<targetSpeed?traction:input.brake?(drive?.braking??24)*(1-wet*.18):12;
  r.speed+=clamp(targetSpeed-r.speed,-acceleration*dt,acceleration*dt);
  if(!drive){r.nitro=clamp(r.nitro+(r.boosting?-26:5)*dt,0,100);if(r.boosting&&r.nitro<=.8)r.boostDepleted=true;}
  const grip=((drive?.grip??6.8)-r.driftBlend*4)*(1-wet*.13)*(boost?.grip??1);
  const targetVx=r.steer*((drive?.steering??8.5)+r.driftBlend*2.5)*speedFactor*Math.min(1,r.speed/18);
  r.vx+=(targetVx-r.vx)*Math.min(1,dt*grip);
  r.vx-=drivingCurvature(r)*r.speed*r.speed*dt*(.42+r.driftBlend*.22);
  r.x+=r.vx*dt;r.yaw=Math.atan2(r.vx,Math.max(r.speed,10))+r.driftBlend*r.steer*.26;
  const canCharge=!drive||!r.boosting;
  if(r.drifting&&Math.abs(r.x)<(r.branch?SHORTCUT.halfWidth-.8:7)){
    r.driftTime+=dt;r.driftDistance+=r.speed*dt;
    if(canCharge)r.nitro=Math.min(100,r.nitro+dt*12);
  }else if(r.driftTime>0){
    if(r.driftTime>.65){
      r.drifts++;
      if(canCharge)r.nitro=Math.min(100,r.nitro+9);
    }
    r.driftTime=0;
  }
  const halfWidth=r.branch?SHORTCUT.halfWidth:HALF_WIDTH, scraping=Math.abs(r.x)>halfWidth-.65;
  if(scraping){r.speed=Math.max(0,r.speed-11*dt);if(!r.wallTouch&&Math.abs(r.x)>halfWidth+.55)hit(r,5,-Math.sign(r.x)*2,'scrape');r.wallTouch=Math.abs(r.x)>halfWidth+.4;r.x=clamp(r.x,-halfWidth-.6,halfWidth+.6);r.vx-=Math.sign(r.x)*dt*3;}else r.wallTouch=false;
  r.scraping=scraping;
  const previousS=r.s;
  r.s+=r.speed*dt*(r.branch?(SHORTCUT.exit-SHORTCUT.entry)/SHORTCUT.length:1);
  if(!r.branch&&previousS<SHORTCUT.entry&&r.s>=SHORTCUT.entry&&r.x>3.8){r.branch=SHORTCUT.id;r.x-=SHORTCUT.offset;r.shortcutUsed=true;}
  if(r.branch&&r.s>=SHORTCUT.exit){
    r.s=SHORTCUT.exit+(r.s-SHORTCUT.exit)*SHORTCUT.length/(SHORTCUT.exit-SHORTCUT.entry);
    r.branch=null;r.x+=SHORTCUT.exitOffset;r.shortcutMetres=SHORTCUT.skippedMetres;r.shortcutMergeUntil=r.time+2.8;
  }
  if(drive){
    r.distance+=Math.max(0,r.speed*dt-Math.max(0,r.s-LENGTH));
    if(Math.abs(input.steer)>.05)r.controlSeconds+=dt;
    observeGate(r,previousS);
    advanceConditions(r,previousS,dt);
  }
  const warning=r.branch?null:blockadeAhead(r.s,r.speed);
  for(const t of r.traffic){
    if(retired(r,t))continue;
    moveCivilian(r,t,dt);
    if(!r.branch&&Math.abs(r.s-t.s)<6)t.passClearance=Math.min(t.passClearance??Infinity,Math.abs(r.x-t.x));
    if(!r.branch&&t.wasAhead&&!t.passCounted&&r.s-t.s>5){
      t.passCounted=true;const clearance=t.passClearance??Infinity;
      if(clearance>1.9&&clearance<3.25&&!r.contacts.has(t.id)&&r.speed-t.speed>8){r.nearMisses++;if(drive)recharge(r,8);r.chain++;r.bestChain=Math.max(r.bestChain,r.chain);}
    }
    if(t.s<r.s-110&&r.s<LENGTH-650){t.s=r.s+480+Number(t.id.slice(1))*31;t.passCounted=false;t.passClearance=Infinity;t.wasAhead=true;r.contacts.delete(t.id);}
  }
  const main=driveSample(r.s),driven=driveSample(r.s,0,r.branch),isolated=r.branch&&Math.hypot(main.x-driven.x,main.z-driven.z)>12;
  const pursuitClose=updatePursuit(r,dt,warning,hit,drive?null:overlaps),close=isolated?0:pursuitClose;
  if(drive)resolveContacts(r,dt,hit,overlaps);
  else for(let n=0;n<r.obstacles.length+r.traffic.length;n++){
    const o=n<r.obstacles.length?r.obstacles[n]:r.traffic[n-r.obstacles.length];
    if(r.contacts.has(o.id)||!overlaps(r,o))continue;
    const debris=o.type==='debris',barrier=o.type==='barrier';
    const impulse=(r.x>=o.x?1:-1)*(debris?1.2:3.5);
    if(hit(r,barrier?17:debris?6:11,impulse,barrier||debris?o.type:'vehicle',o.speed)){
      r.contacts.add(o.id);
      if(debris)r.debrisHits++;
    }
  }
  const encircled=close>=2&&(!drive||r.cops.filter(c=>c.active&&Math.abs(c.s-r.s)<22).length>=2);
  r.capture=r.speed<3&&encircled?Math.min(4,r.capture+dt):Math.max(0,r.capture-dt*2);
  if(r.health<=0)finish(r,false,'VÉHICULE HORS SERVICE');else if(r.capture>=4)finish(r,false,'IMMOBILISÉ ET ENCERCLÉ');else if(r.s>=LENGTH&&r.speed>3){
    if(drive&&r.controlSeconds<1-1e-9)finish(r,false,'TRAJET SANS PILOTE');
    else finish(r,true);
  }
}
export function createClock(race,input){
  let accumulated=0;
  return {advance(elapsed,frameEndMs=Infinity){
    if(['PAUSE','MENU','RESULTS'].includes(race.state)){accumulated=0;return;}
    accumulated+=clamp(elapsed,0,.25);
    while(accumulated+1e-10>=FIXED_DT){accumulated-=FIXED_DT;step(race,FIXED_DT,input(),frameEndMs-accumulated*1000);}
  }};
}
