// Final straight, in metres. Only the left lane feeds the launch rail.
const entry=1840, lip=1890, obstacle=1935, centre=-3.4, gravity=18;
const aligned=x=>Math.abs(x-centre)<1.55;
export function rampHeight(s){
  if(s<entry||s>lip)return 0;
  return 3.5*((s-entry)/(lip-entry))**2;
}
function ground(r,state){
  r.ramp=state;r.height=0;r.pitch=0;r.airborne=false;r.verticalSpeed=0;
}
function miss(r){
  ground(r,'missed');
  r.s=entry;r.lane=r.vx=r.x=0;
  return 'wreck';
}

export function rampTick(r,oldS,dt){
  if(!r.ramp)ground(r,'ground');
  if(r.s<entry)return;
  if(r.ramp==='ground'&&oldS<=entry&&r.lane===-1&&aligned(r.x)){
    r.ramp='climb';
  }
  const span=r.s-oldS;
  let flightTime=dt;
  if(r.ramp==='climb'){
    // The rail narrows gradually from the entry position to the launch line.
    r.lane=-1;
    r.x=centre+(r.x-centre)*Math.exp(-dt*7);
    r.vx=0;
    if(r.s<lip){
      r.height=rampHeight(r.s);
      r.pitch=Math.atan(.14*(r.s-entry)/(lip-entry));
      return;
    }
    if(r.speed<52)return miss(r);
    r.airborne=true;r.ramp='flight';
    r.height=rampHeight(lip);
    r.verticalSpeed=.14*r.speed;
    flightTime=span>0?dt*(r.s-lip)/span:0;
  }
  if(r.airborne){
    r.lane=-1;r.x=centre;r.vx=0;
    const h=t=>r.height+r.verticalSpeed*t-.5*gravity*t*t;
    // Sweep the barrier plane even when the lip and barrier share one frame.
    if(oldS<obstacle&&r.s>=obstacle){
      const cross=flightTime-dt*(r.s-obstacle)/span;
      if(h(cross)<2.6)return miss(r);
    }
    r.height=h(flightTime);
    r.verticalSpeed-=gravity*flightTime;
    r.pitch=Math.atan2(r.verticalSpeed,r.speed);
    if(r.height<=0){
      if(r.s<obstacle)return miss(r);
      ground(r,'landed');
    }
  }else if(oldS<obstacle&&r.s>=obstacle&&aligned(r.x)){
    return miss(r);
  }
}
