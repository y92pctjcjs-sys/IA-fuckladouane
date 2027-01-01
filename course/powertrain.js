// Transit 1. Speeds in m/s, acceleration and braking in m/s². Grip is
// the rate (s⁻¹) at which lateral speed follows the steering target (m/s).
const factory = {
  gt:          {massRatio:1,acceleration:10,   braking:24, speed:48, boostSpeed:68, grip:6.8, steering:8.5},
  civil:       {massRatio:.92,acceleration:8.8,  braking:21, speed:51, boostSpeed:70, grip:6.1, steering:8.0},
  interceptor: {massRatio:1.13,acceleration:11.4, braking:27, speed:46, boostSpeed:67, grip:7.6, steering:9.2}
};

export const TRANSIT_RULES='transit-2';
export const PORTAL_S=1450;
export function specs(model='gt',level=0){
  if(typeof model!=='string'||!Object.hasOwn(factory,model)||![0,1].includes(level)){
    throw new RangeError('Configuration moteur inconnue');
  }
  const car=factory[model];
  // Shorter final drive favours recovery, at the cost of outright speed.
  return Object.freeze({...car,model,level,acceleration:car.acceleration*(1+.15*level),
    speed:car.speed-2*level,boostSpeed:car.boostSpeed-1.5*level});
}

// Rain bands have soft edges in road metres. Water accumulates in simulation
// time, so braking in a shower or staying in the dry tunnel changes grip.
function shower(s,start,end){
  return Math.max(0,Math.min(1,(s-start)/300,(end-s)/300));
}

export function advanceConditions(r,previousS,dt){
  // Both realities use exactly the same Frenet frame on the same road. No
  // position, momentum or camera reset. The crossing is latched for this race.
  if(!r.crossings&&previousS<=PORTAL_S&&r.s>=PORTAL_S&&r.s>previousS){
    r.reality='night';
    r.crossings=1;
  }
  const w=r.weather;
  w.rain=w.intensity*Math.max(shower(r.s,1550,4950),shower(r.s,8000,10400));
  const inflow=.21*w.rain*(1-w.wetness);
  const drainage=.09*(1-w.rain);
  w.wetness=Math.max(0,Math.min(1,w.wetness+(inflow-drainage)*dt));
}

export function transitResult(r,won,finishLine){
  const scoreBreakdown=Object.freeze({
    base:won?30000:Math.round(r.s),
    health:Math.round(r.health*60),
    nearMisses:Math.min(2400,r.nearMisses*240),
    escapes:Math.min(1800,r.escapes*450),
    drift:Math.min(1800,Math.round(r.driftDistance*.6)),
    time:-Math.round(r.time*15)
  });
  return {rules:TRANSIT_RULES,model:r.drive.model,level:r.drive.level,
    progress:Math.min(finishLine,r.s),distance:r.distance,crossings:r.crossings,scoreBreakdown,
    perfects:r.perfects,collapses:r.collapses,overdrives:r.overdrives,customsDown:r.customsDown,
    cleanGates:r.cleanGates,controlled:r.controlSeconds>=1-1e-9,
    score:Math.max(0,Object.values(scoreBreakdown).reduce((a,b)=>a+b,0))};
}
