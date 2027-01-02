import {climb} from './climb.js';

// The breach is on a straight, constant-grade part of the descent. Use
// surface metres for the trajectory and projected stations for the renderer.
export const gap=Object.freeze({
  entry:3010,lip:3050,edge:3110,inner:2,outer:7.8,rail:4.6,min:55,gravity:18
});
const {entry,lip,edge,inner,outer,rail,min,gravity}=gap;
const scale=climb.sample(lip).scale;
const run=(lip-entry)*scale,span=(edge-lip)*scale;
// A parabolic rail of height H has slope 2H/run at the lip. At exactly
// the signed speed the wheels meet the far edge at road height.
const rise=.5*gravity*(span/min)**2/(1+2*span/run);
const angle=2*rise/run;
const rampHeight=s=>rise*((s-entry)/(lip-entry))**2;
const kmh=Math.round(min*3.6);

function reset(r,state){
  r.gap=state;r.ramp=state==='cleared'?'landed':'missed';
  r.height=r.pitch=r.verticalSpeed=0;r.airborne=false;
}
function miss(r){
  reset(r,'missed');
  r.s=entry-16;r.x=r.line=r.lane=r.vx=0;
  if(r.splits)r.splits.length=Math.min(r.splits.length,Math.floor(r.s/100));
  return 'wreck';
}

export function gapTick(r,oldS,dt){
  if(r.s<entry)return;
  if(oldS<entry&&r.s>=entry){
    if(r.x>=inner){r.gap='rail';r.ramp='climb'}
    else r.gap='bypass';
  }
  if(r.gap!=='rail'&&r.gap!=='flight'){
    // A late cut cannot put the wheels on the raised deck or skip the gap.
    if(r.x>=inner&&oldS<edge)return miss(r);
    return;
  }
  r.line=rail;r.lane=1;r.vx=0;
  if(r.gap==='rail'){
    r.x=rail+(r.x-rail)*Math.exp(-dt*8);
    if(r.s<lip){
      r.height=rampHeight(r.s);
      r.pitch=Math.atan(angle*(r.s-entry)/(lip-entry));
      return;
    }
    r.gap='flight';r.airborne=true;r.ramp='flight';
    r.gapSpeed=r.speed;
  }
  // Evaluate the parabola at the swept station, so a tick crossing the
  // far edge cannot grant a landing to a car that already fell short.
  r.x=rail;
  const travel=(r.s-lip)*scale;
  const duration=travel/r.gapSpeed;
  r.height=rise+angle*travel-gravity*duration*duration/2;
  r.verticalSpeed=angle*r.gapSpeed-gravity*duration;
  r.pitch=Math.atan2(r.verticalSpeed,r.gapSpeed);
  if(r.height<=0){
    if(r.gapSpeed<min)return miss(r);
    reset(r,'cleared');
  }
}

export function gapHint(r){
  if(r.s<2920||r.s>=3150||r.phase!=='DRIVE')return '';
  if(r.gap==='flight')return 'EN VOL · ×2 FREIN';
  if(r.gap==='cleared')return 'FAILLE FRANCHIE';
  if(r.gap==='missed')return 'RESTE À GAUCHE';
  if(r.s>=entry&&r.gap!=='rail')return '';
  if(r.x<inner)return 'SAUT À DROITE · '+Math.ceil(climb.distanceAt(entry)-climb.distanceAt(r.s))+' M';
  return r.speed<min?'NITRO · '+kmh+' KM/H MIN':'SAUT · '+Math.ceil((lip-r.s)*scale)+' M';
}

// The strip painter visits the far end first. Every panel is anchored
// to the same two projected stations as the underlying roadway.
export function drawGap(g,a,b,s){
  if(s<entry-72||s>=edge+10)return;
  const onRail=s>=entry&&s<lip;
  const ha=onRail?rampHeight(s):0,hb=onRail?rampHeight(s+2):0;
  function panel(color,l,u,y=ha,z=hb){
    g.fillStyle=color;g.beginPath();
    g.moveTo(a.x+l*a.k,a.y-y*a.k);g.lineTo(a.x+u*a.k,a.y-y*a.k);
    g.lineTo(b.x+u*b.k,b.y-z*b.k);g.lineTo(b.x+l*b.k,b.y-z*b.k);
    g.closePath();g.fill();
  }
  if(s>=lip&&s<edge){
    panel('#070315',inner,outer);
    panel('#46122c',inner,inner+.38);
    panel('#25112c',outer-.45,outer);
    if(s%8===0)panel('#ff4529',outer-.64,outer-.16);
    panel('#ff6125',inner-.14,inner+.12);
    if(s===edge-2)panel('#ff4426',inner,outer);
    return;
  }
  if(onRail){
    panel(s%8?'#332148':'#664066',inner,outer);
    const side=inner-.15;
    g.beginPath();g.moveTo(a.x+inner*a.k,a.y-ha*a.k);
    g.lineTo(b.x+inner*b.k,b.y-hb*b.k);g.lineTo(b.x+side*b.k,b.y);
    g.lineTo(a.x+side*a.k,a.y);g.closePath();g.fillStyle=s%8?'#23122c':'#653245';g.fill();
    panel('#0c071b',side,inner,0,0);
  }
  const yellow='#ebff5d';
  if(s>=edge)panel(s%4?'#371e30':'#ff6231',inner,outer);
  for(const x of [inner,outer-.15])panel(yellow,x,x+.15);
  if(s<lip&&s%8===0){
    const x=a.x+rail*a.k,y=a.y-ha*a.k;
    g.beginPath();g.moveTo(x-1.6*a.k,y);g.lineTo(b.x+rail*b.k,b.y-hb*b.k);
    g.lineTo(x+1.6*a.k,y);g.lineTo(x,y-.11*a.k);g.closePath();g.fillStyle=yellow;g.fill();
  }
  if(s===entry-32||s===entry){
    g.save();g.translate(a.x+outer*a.k,a.y);g.scale(a.k,a.k);
    g.fillStyle='#160c22';g.fillRect(-.14,-4,.25,4);g.fillRect(-3.8,-4.8,4.1,1.3);
    g.fillStyle=yellow;g.fillRect(-3.75,-4.75,4,1.2);
    g.fillStyle='#100a22';g.font='900 .68px sans-serif';g.textAlign='center';
    g.fillText(kmh+' KM/H',-1.75,-3.9);g.restore();
  }
}
