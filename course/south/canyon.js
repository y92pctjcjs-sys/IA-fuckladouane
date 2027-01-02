// Canyon • station in metres, positive x to the driver's right.
// Integrate curvature lobes into offsets rather than steering a camera
// between waypoints. Every segment rejoins the same flat tangent.
export const finish=3200, forks=Object.freeze([660,1610,2460]);
const pi=Math.PI;
function bend(centre,radius,k,rise,grip,width){
  const inner=Math.abs(k)<.007?70:26;
  const cue=Object.freeze({start:centre-26,end:centre+26,k,grip});
  return {centre,radius,k,rise,grip,width,inner,cue};
}
const stages=[
  [bend(325,292,-.014,-11,.97,7)],
  [bend(910,250,.016,9,.93,6),bend(910,250,-.0055,0,.96,7.4)],
  [bend(1370,200,.015,7,.98,6.8)],
  [bend(1860,250,.0052,-3,1,7),bend(1860,250,-.017,9,.91,6.4)],
  [bend(2250,135,-.016,-5,.95,6.5)],
  [bend(2710,250,.018,-8,.9,6),bend(2710,250,-.0058,6,1,7.2)]
];
function branch(i,picks){
  return stages[i][i%2&&picks?.[(i-1)/2]===1?1:0];
}
export function turns(picks){
  return stages.map((_,i)=>branch(i,picks).cue);
}

export function sample(s,picks){
  const i=s<660?0:s<1160?1:s<1610?2:s<2110?3:s<2460?4:5;
  const b=branch(i,picks), d=s-b.centre, a=Math.abs(d);
  if(a>=b.radius)return {x:0,y:0,width:7,k:0,grip:1,scale:1};
  // Equal and opposite curvature integrals stop the lateral motion at
  // the apex and the join. The long shoulder softens the countersteer.
  const inside=a<b.inner, sign=inside?1:-1;
  const length=inside?b.inner:b.radius-b.inner;
  const h=inside?a:b.radius-a, omega=(inside?pi:2*pi)/length;
  const area=b.k*b.inner/2, q=area/length;
  const offset=q*(h*h/2+sign*(1-Math.cos(omega*h))/omega**2);
  const x=inside?offset-area*(b.radius/2+2*b.inner/pi**2):-offset;
  const dx=Math.sign(d)*q*(h+sign*Math.sin(omega*h)/omega);
  const ddx=sign*q*(1+sign*Math.cos(omega*h));

  const w=pi/(2*b.radius), c=Math.cos(w*d), blend=c**4;
  const y=b.rise*blend, dy=-4*w*b.rise*c**3*Math.sin(w*d);
  return {x,y,width:7+(b.width-7)*blend,k:ddx/(1+dx*dx)**1.5,
    grip:1+(b.grip-1)*blend,scale:Math.sqrt(1+dx*dx+dy*dy)};
}
