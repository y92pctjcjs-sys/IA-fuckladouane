// Local pass-and-play. Keep poses at 30 Hz of simulation time, never
// wall time. Reuse the identical car and map for the second driver.
export function recordPose(r){
  if(!r.climb)return;
  r.frames??=[];
  if(Math.round(r.time*120)%4!==0)return;
  r.frames.push({s:r.s,x:r.x,yaw:r.yaw,height:r.height,boosting:r.boosting,
    spin:r.spin?{angle:r.spin.angle,progress:r.spin.progress}:null});
}
export function duel(previous,next){
  if(previous.state!=='DONE'||!previous.frames?.length||!next.climb||
      JSON.stringify(previous.drive)!==JSON.stringify(next.drive))return false;
  next.rival={time:previous.time,frames:previous.frames};
  return true;
}
export function opponent(r){
  if(!r.rival||r.time>r.rival.time)return null;
  return r.rival.frames[Math.floor(r.time*30+1e-8)-1]??null;
}
