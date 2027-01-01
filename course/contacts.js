import {DIMENSIONS} from './track.js?v=fld-route-003';

// Both boxes move in the road frame. An edge tangent with zero shared time
// is a miss. One intersection interval is shared by the two axes.
export function sweptContact(s0,x0,s1,x1,length,width){
  if(Math.min(s0,s1)>=length||Math.max(s0,s1)<=-length||
     Math.min(x0,x1)>=width||Math.max(x0,x1)<=-width)return false;
  const ds=s1-s0,dx=x1-x0;
  if(!ds||!dx)return true;
  const a=(-length-s0)/ds,b=(length-s0)/ds,c=(-width-x0)/dx,d=(width-x0)/dx;
  return Math.max(0,Math.min(a,b),Math.min(c,d))<Math.min(1,Math.max(a,b),Math.max(c,d));
}

export function startMotion(r){
  r.fromS=r.s;r.fromX=r.x;r.fromBranch=r.branch;
  for(const car of r.traffic){car.fromS=car.s;car.fromX=car.x;}
  for(const car of r.cops){car.fromS=car.s;car.fromX=car.x;}
}
function touches(r,o,overlaps){
  // A fork changes coordinates, a recycle jumps hundreds of metres.
  // Never connect those endpoints with a fictitious path across the road.
  if(r.branch||r.fromBranch||Math.abs(o.s-(o.fromS??o.s))>15)return overlaps(r,o);
  const a=r.drive.model==='interceptor'?DIMENSIONS.cop:DIMENSIONS.player,b=DIMENSIONS[o.type];
  return sweptContact(r.fromS-(o.fromS??o.s),r.fromX-(o.fromX??o.x),r.s-o.s,r.x-o.x,
    a.halfLength+b.halfLength-.12,a.halfWidth+b.halfWidth-.12);
}

// Latch even a harmless contact. Running out of armour in the middle of
// the same brush must not turn it into a second impact.
function enter(r,o,overlaps){
  if(o.disabled||!touches(r,o,overlaps)){r.contacts.delete(o.id);return false;}
  if(r.contacts.has(o.id))return false;
  r.contacts.add(o.id);return true;
}
// Ordinary units retire outside the player's lane. The original slot can
// only be recycled after the shot, beyond both visible and audible range.
export function retired(r,car){
  if(!car.disabled)return false;
  const age=r.time-car.downAt;
  if(age>=.85)car.wreck=null;
  if(age<3.6||r.s-car.s<120)return true;
  const cop=car.type==='cop',rear=cop&&!car.undercover;
  car.s=r.s+(rear?-135:570+Number(car.id.slice(1))*39);
  car.x=car.side?car.side*5:0;
  car.fromS=car.s;car.fromX=car.x;
  car.speed=rear?Math.min(r.speed,48):(car.civilSpeed??car.cruiseSpeed);
  car.disabled=false;car.passCounted=false;car.passClearance=Infinity;
  if(cop)Object.assign(car,{active:rear,engaged:false,escaped:false,
    grace:rear?1:0,recover:0,reaction:0,phase:rear?'approach':'civilian'});
  r.contacts.delete(car.id);
  return false;
}

function takeDown(r,o,side){
  const cop=o.type==='cop';
  o.wreck={time:r.time,s:o.s,x:o.x,speed:r.speed,side:-side};
  o.disabled=true;o.downAt=r.time;o.active=false;o.speed=0;
  r.takedownSerial++;r.takedownSide=side;r.lastTakedown=r.time;r.lastKind=o.type;
  if(cop){
    o.phase='disabled';r.customsDown++;
    // One finite rebate after depletion, never extend the current protection.
    r.propulsion.bank=Math.min(12,r.propulsion.bank+6);
    r.heatKick=Math.min(64,r.heatKick+16);
  }
}

function vehicleContact(r,o,dt,hit,overlaps){
  if(!enter(r,o,overlaps))return;
  const cop=o.type==='cop',side=Math.sign(r.x-o.x)||o.side||1;
  o.passCounted=true;
  const closing=Math.abs(r.speed-o.speed),lateral=Math.abs(r.vx-(o.x-o.fromX)/Math.max(dt,1e-6));
  const mode=r.propulsion.mode;
  const attack=(r.speed-o.speed)*r.drive.massRatio;
  // Only a decisive forward hit wins outside Collapse. A faster pursuer
  // driving into our rear cannot be farmed by braking on the racing line.
  const decisive=(mode==='perfect'||mode==='overdrive')&&attack>=(cop?24:20);
  if(mode==='collapse'||decisive){
    if(mode!=='collapse')r.speed*=.93;
    takeDown(r,o,side);return;
  }
  if(closing<3&&lateral<2.5)return;
  const damage=Math.round((cop?8:11)/r.drive.massRatio);
  if(hit(r,damage,side*(cop?3:3.5),'vehicle',o.speed)&&cop){
    o.recover=4.8;o.speed=Math.max(0,o.speed-7);
  }
}
export function resolveContacts(r,dt,hit,overlaps){
  // Resolve scenery first. A simultaneous side contact cannot hide a gate.
  for(const o of r.obstacles){
    if(!enter(r,o,overlaps))continue;
    const debris=o.type==='debris';
    if(hit(r,debris?6:17,(r.x>=o.x?1:-1)*(debris?1.2:3.5),o.type)&&debris)r.debrisHits++;
  }
  if(r.health<=0)return;
  for(const o of r.cops)if(o.active)vehicleContact(r,o,dt,hit,overlaps);
  for(const o of r.traffic)vehicleContact(r,o,dt,hit,overlaps);
}
