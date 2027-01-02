import {engineTone} from '../audio.js';

const km=n=>(n/1000).toFixed(2).replace('.',',');
export function instruments(r,a){
  const route=r.route, road=route.sample(r.s);
  const grade=Math.round(100*road.grade);
  r.gear=engineTone(r.speed,r.gear).gear;
  const distance=route.distanceAt(r.s);
  const gap=a?route.distanceAt(a.turn.start)-distance:Infinity;
  const ramp=r.s>=1520&&r.s<1890;
  let call='';
  if(ramp){
    const aligned=Math.abs(r.x+3.4)<1.55;
    call=r.s<1840&&!aligned?'TREMPLIN À GAUCHE · '+Math.ceil(1840-r.s)+' M':
         aligned?(r.speed<52?'NITRO · 188 KM/H MIN':'DÉCOLLAGE · '+Math.ceil(1890-r.s)+' M'):'';
  }else if(a&&gap<Math.max(260,5*r.speed)&&gap> -15){
    call=(a.turn.k>0?'DROITE':'GAUCHE')+'  '+Math.max(0,Math.ceil(gap))+' M  /  '+Math.round(a.target*3.6)+' KM/H';
  }
  return {grade:(grade>0?'+':'')+grade+' %  ·  D'+r.gear,
    distance:km(distance)+' / '+km(route.length)+' KM',progress:distance/route.length,call};
}
// Local plan of the next 350 m. Rotate by the approach tangent so that
// the direction at the player's position always points straight up.
export function preview(canvas,r){
  const g=canvas.getContext('2d'),sample=r.route.sample;
  const base=sample(r.s),slope=sample(r.s+1).x-base.x;
  g.setTransform(2,0,0,2,0,0);g.clearRect(0,0,100,100);
  const angle=Math.atan(slope);
  g.lineJoin=g.lineCap='round';
  g.beginPath();
  for(let i=0;i<=350;i+=7){
    const s=Math.min(r.route.finish,r.s+i),dx=sample(s).x-base.x;
    const x=dx*Math.cos(angle)-(s-r.s)*Math.sin(angle);
    const y=dx*Math.sin(angle)+(s-r.s)*Math.cos(angle);
    g.lineTo(50+42*Math.tanh(x/115),87-.21*y);
    if(s===r.route.finish)break;
  }
  for(const [w,c] of [[12,'#080d20cc'],[7,'#f8f6ff'],[3,'#666689']]){
    g.strokeStyle=c;g.lineWidth=w;g.stroke();
  }
  g.translate(50+r.x*.55,86);g.beginPath();g.moveTo(0,-10);g.lineTo(-7,6);
  g.lineTo(0,3);g.lineTo(7,6);g.closePath();g.fillStyle='#e2ff43';g.lineWidth=2;g.strokeStyle='#101325';g.stroke();g.fill();
}
