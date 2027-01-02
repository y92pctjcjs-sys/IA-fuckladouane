// Longitudinal forces in m/s². Factory top speed is the equilibrium at
// full pedal on level ground. Gravity acts along the actual road surface.
export function motor(r,road,brake,push,traction,launch){
  const d=r.drive, grade=road.grade, v=r.speed;
  const gravity=9.81*grade/Math.hypot(1,grade);
  const pedal=brake||r.spin?0:push?1:r.pedal;
  const target=push?d.boostSpeed+push.extra:d.speed+launch*8;
  const output=d.acceleration*(push?.push??(1+launch*1.6));
  const resistance=.55+(output-.55)*(v/target)**2;
  const drive=pedal*output*traction;
  const stop=brake?(r.drifting?4:d.braking*road.grip):0;
  // Lift-off drag is gentler than full-load drag; a descent can propel a coasting car.
  const drag=.55+(resistance-.55)*(.15+.85*pedal);
  r.load=Math.max(0,Math.min(1,pedal+gravity*.16));
  return drive-drag-stop-gravity;
}
export function steerTo(r,x){
  if(!r.climb||r.airborne||r.ramp==='climb'||r.phase!=='DRIVE'||r.state!=='RACE')return;
  const limit=r.route.sample(r.s).width-1.6;
  r.line=Math.max(-limit,Math.min(x,limit));
  r.lane=Math.abs(r.line)<1.7?0:Math.sign(r.line);
}
