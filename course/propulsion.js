// Time in milliseconds for edges, seconds for simulation. The reserve at the
// FIRST press selects the double-tap result. The active tank never refills.
export const TIMING=Object.freeze({
  debounce:65,double:260,open:420,close:760,minimum:22,cooldown:.32,empty:.18
});
export const MODES=Object.freeze({
  standard:Object.freeze({extra:0,push:1.8,drain:26,grip:1,damage:1}),
  perfect:Object.freeze({extra:6,push:2.55,drain:19,grip:1.13,damage:.68}),
  overdrive:Object.freeze({extra:10,push:3.3,drain:42,grip:.94,damage:.8}),
  collapse:Object.freeze({extra:17,push:4.7,drain:37,grip:1.12,damage:0})
});
export function installPropulsion(r){
  r.nitroSerial=0;r.nitroCue='';r.perfects=0;r.collapses=0;r.overdrives=0;
  r.propulsion={mode:'idle',elapsed:0,opened:false,full:false,bank:0,
    first:null,down:false,edges:[],last:-Infinity};
}
export function queueNitro(r,ms){
  if(r.state!=='RACE'||!r.propulsion||!Number.isFinite(ms))return;
  const p=r.propulsion;
  if(p.edges.length>=4||ms-p.last<TIMING.debounce)return;
  p.edges.push(ms);p.last=ms;
}
export function interruptGesture(r){
  const p=r.propulsion;
  if(!p)return;
  p.first=null;p.edges.length=0;p.last=-Infinity;p.down=false;
}
export function recharge(r,amount){
  if(r.boosting||!(amount>0))return;
  r.nitro=Math.min(100,r.nitro+amount);
}
function cue(r,kind){r.nitroCue=kind;r.nitroSerial++;}
function transition(r,mode){
  const p=r.propulsion;p.mode=mode;p.elapsed=0;p.first=null;
  r.boosting=!!MODES[mode];r.boostDepleted=mode==='depleted'||mode==='recovery';
  if(r.boosting)cue(r,mode);
}
export function cutBoost(r){
  if(!r.propulsion||!r.boosting)return;
  transition(r,r.nitro<=0?'depleted':'recovery');
}
function tap(r,ms){
  const p=r.propulsion;
  if(p.mode==='idle'&&r.nitro>=TIMING.minimum){
    transition(r,'standard');
    p.full=r.nitro>=100-1e-8;p.first=ms;p.opened=false;return;
  }
  if(p.mode!=='standard'||p.first===null)return;
  const elapsed=ms-p.first;
  if(elapsed<TIMING.debounce-1e-6)return;
  if(elapsed<=TIMING.double+1e-6){
    if(p.full){
      transition(r,'collapse');r.collapses++;
      // South preview commits all fuel at the second edge. Keep Transit 2 intact.
      if(p.impulseSeconds)r.nitro=0;
      r.heatKick=Math.min(64,r.heatKick+35);
    }else{transition(r,'overdrive');r.overdrives++;}
  }else if(elapsed>=TIMING.open-1e-6&&elapsed<=TIMING.close+1e-6){
    transition(r,'perfect');r.perfects++;
  }else p.first=null; // A mistimed second press cannot become a lucky third.
}

export function boostTick(r,dt,input,nowMs){
  const p=r.propulsion;
  if(p.mode==='depleted'&&p.elapsed>=TIMING.empty)transition(r,'recovery');
  if(p.mode==='recovery'){
    if(p.bank){recharge(r,p.bank);p.bank=0;}
    if(p.elapsed>=TIMING.cooldown&&r.nitro>=TIMING.minimum)transition(r,'idle');
  }
  const pressed=input.nitro&&!p.down;
  p.down=!!input.nitro;
  if(input.brake){
    p.edges.length=0;cutBoost(r);
  }else{
    // The test/AI input is a level sampled at fixed dt. Physical input is a
    // timestamped queue: two taps between animation frames still reach us.
    if(pressed)tap(r,r.time*1000);
    while(p.edges.length&&p.edges[0]<=nowMs+1e-6)tap(r,p.edges.shift());
  }
  const profile=MODES[p.mode];
  if(p.mode==='collapse'&&p.impulseSeconds){
    if(p.elapsed>=p.impulseSeconds-1e-9)cutBoost(r);
  }else if(profile){
    r.nitro=Math.max(0,r.nitro-profile.drain*dt);
    if(!r.nitro)cutBoost(r);
  }else if(p.mode!=='depleted')recharge(r,(p.passiveRate??5)*dt);
  // During a buffered two-thumb release the timing strip follows the
  // original physical tap. The burn still begins only once braking ends.
  if(p.impulseSeconds&&p.mode==='standard'&&p.first!==null&&Number.isFinite(nowMs))
    p.elapsed=Math.max(0,(nowMs-p.first)/1000);
  else p.elapsed+=dt;
  if(p.mode==='standard'&&p.first!==null&&!p.opened&&p.elapsed*1000>=TIMING.open){
    p.opened=true;cue(r,'window');
  }
  return MODES[p.mode];
}
