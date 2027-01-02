// Memory only. Compare like-for-like lines and engine settings.
const key=r=>[r.route.id,r.drive.model,r.drive.level,r.drive.speed,r.drive.steering,r.drive.grip,r.drive.acceleration,r.drive.boostSpeed,...r.picks].join('/');
export function createSplits(){
  const best=new Map();
  function gap(r){
    const ref=best.get(key(r));
    if(!ref)return null;
    const i=r.splits.length-1;
    return i<0?null:r.splits[i]-ref.splits[i];
  }
  function finish(r){
    if(r.state!=='DONE')throw Error('Course non terminée');
    const old=best.get(key(r));
    if(!old||r.time<old.time)best.set(key(r),{time:r.time,splits:r.splits.slice()});
    return old?r.time-old.time:null;
  }
  return {gap,finish};
}
