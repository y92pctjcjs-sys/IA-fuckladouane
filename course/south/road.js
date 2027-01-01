// s is longitudinal station. Divide travelled metres by scale to advance s.
// Branches share position, tangent, curvature and surface at both joins.
const pi=Math.PI;
const paths=[
  [{start:624,end:676,k:.014,grip:1},{start:590,end:710,k:-31*4*(pi/500)**2,grip:1}],
  [{start:1525,end:1575,k:-.019,grip:.85},{start:1490,end:1610,k:-37*4*(pi/500)**2,grip:1}]
];
for(const pair of paths)pair.forEach(Object.freeze);
const choice=(picks,i)=>picks?.[i]===1?1:0;
export function turns(picks){
  return paths.map((pair,i)=>pair[choice(picks,i)]);
}

export function sample(s,picks){
  const i=s<1100?0:1, d=s-(650+900*i), a=Math.abs(d);
  if(a>=250)return {x:0,y:0,width:7,k:0,grip:1,scale:1};
  const right=choice(picks,i), w=pi/500;
  const c=Math.cos(w*d), t=Math.sin(w*d), f=c**4;
  const df=-4*w*c**3*t, ddf=4*w*w*c*c*(3*t*t-c*c);
  let x,dx,ddx,y=0,dy=0,grip=1,width=7;
  if(right){
    const span=i?37:31, rise=i?0:8;
    x=span*f;dx=span*df;ddx=span*ddf;
    y=rise*f;dy=rise*df;
  }else if(!i){
    // Concentrate the apex of the freight road without kinks at the shoulders.
    const u=d/100, z=Math.max(0,1-u*u), b=(.014-19*4*w*w)*10000/12;
    x=-19*f-b*z**6;
    dx=-19*df+12*b*u*z**5/100;
    ddx=-19*ddf+12*b*z**4*(1-11*u*u)/10000;
    width-=f;
  }else{
    // Service lane. A quintic transition flattens before the wet chicane.
    const u=Math.min(1,(250-a)/155), v=1-u, side=Math.sign(d);
    const blend=u**3*(10+u*(-15+6*u));
    x=-18*blend;dx=side*18*30*u*u*v*v/155;ddx=-18*60*u*v*(1-2*u)/155**2;
    grip-=.15*blend;width-=.75*blend;
    // Integrate two raised-cosine curvature lobes with equal opposite areas.
    // The wider shoulder keeps the approach milder than the central left.
    if(a<95){
      const inner=a<25, length=inner?25:70, h=inner?a:95-a;
      const sign=inner?1:-1, rate=(inner?pi:2*pi)/length, q=.019*25/(2*length);
      const offset=q*(h*h/2+sign*(1-Math.cos(rate*h))/rate**2);
      x+=inner ? .019*25/2*(95/2+50/pi**2)-offset : offset;
      dx-=side*q*(h+sign*Math.sin(rate*h)/rate);
      ddx+=-sign*q*(1+sign*Math.cos(rate*h));
    }
  }
  return {x,y,width,k:ddx/(1+dx*dx)**1.5,grip,scale:Math.sqrt(1+dx*dx+dy*dy)};
}
