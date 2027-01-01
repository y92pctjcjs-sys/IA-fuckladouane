import {start,dt,finish,tick,junction,choose,advice,rampWindow,readGarage} from './drive.js';
import {inspectionText} from './inspection.js';
import {declarationCue} from './declaration.js';
import {draw} from './view.js';
import {indicator} from '../nitro-hud.js';
import {controls} from './controls.js';
import {createAudio} from '../audio.js';
import {CATALOG} from '../career.js';

const $=q=>document.querySelector(q),put=(q,t)=>{const el=$(q);if(el.textContent!==String(t))el.textContent=t};
const routes=[['FRET','VIADUC'],['SERVICE','EXPRESS'],['RAMPE','QUAI']], hints=[['SERRÉ','EXPOSÉ'],['MOUILLÉ','PATROUILLE'],['188 KM/H MIN','AU SOL']];
import {createSplits} from './timing.js';
const records=createSplits(),motion=matchMedia('(prefers-reduced-motion: reduce)');
const signed=g=>(g>0?'+':'')+g.toFixed(2)+' S';
const garage=readGarage(),audio=createAudio(pause),anchors=new Map(),input=controls();
let r=start(garage),running=false,last=0,bank=0,reversed=false,frame=0,previous=[];
put('#report',CATALOG[garage.model].name+'   /   2,1 KM   /   ESSAI LIBRE');
function clear(){
  padBrake=false;input.reset(r);anchors.clear();
  $('#brake').classList.remove('down');
}
function menu(title,details,button){
  running=false;cancelAnimationFrame(frame);clear();audio.suspend();
  $('#hud').hidden=true;$('#menu').hidden=false;
  put('h1',title);put('#report',details);put('#go',button);
}
function pause(){
  if(running)menu('EN PAUSE',Math.floor(r.s)+' M    /    '+r.time.toFixed(2)+' S','REPRENDRE　→');
}
function go(){
  if(running)return;
  if(r.state==='DONE'){r=start(garage);audio.reset()}
  $('#hud').hidden=false;$('#menu').hidden=true;running=true;
  last=performance.now();bank=0;audio.resume();frame=requestAnimationFrame(loop);
}
$('#go').onclick=go;$('#pause').onclick=pause;
$('#hand').onclick=()=>{
  reversed=!reversed;$('#controls').style.flexDirection=reversed?'row-reverse':'row';
  put('#hand','FREIN À '+(reversed?'DROITE':'GAUCHE'));
};
$('#sound').onclick=async()=>put('#sound',await audio.toggle()?'SON ON':'SON OFF');
function nitro(ms){if(running&&r.phase==='DRIVE')input.tap(ms)}
addEventListener('pointerdown',e=>{
  if(!running)return;
  const b=e.target.closest('button');
  if(b){
    if(b.id==='brake')input.set(e.pointerId,true,e.timeStamp);
    if(b.id==='gas')nitro(e.timeStamp);
    if(b.id==='left'||b.id==='right'){
      choose(r,Number(b.id==='right'));
      audio.courseCue(b.id==='left'?1:-1);
    }
    b.setPointerCapture(e.pointerId);
  }else if(e.clientY>innerHeight*.45&&e.clientX>16&&e.clientX<innerWidth-16)
    anchors.set(e.pointerId,[e.clientX,e.clientY,rampWindow(r)?2:junction(r)]);
});
function release(e){
  if(running)input.set(e.pointerId,false,e.timeStamp,e.type!=='pointerup');
  const a=anchors.get(e.pointerId);anchors.delete(e.pointerId);
  if(!running||!a||e.type!=='pointerup'||a[2]!==(rampWindow(r)?2:junction(r)))return;
  const dx=e.clientX-a[0];
  if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(e.clientY-a[1])){
    choose(r,Number(dx>0));audio.courseCue(-Math.sign(dx));
  }
}
for(const t of ['pointerup','pointercancel','lostpointercapture'])addEventListener(t,release);
addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(!running){if(e.code==='Enter'&&e.target===document.body)go();return}
  if(e.code==='Escape')pause();
  if(e.code==='Space'){e.preventDefault();nitro(e.timeStamp)}
  if(e.code==='ArrowDown')input.set('key',true,e.timeStamp);
  if(['ArrowLeft','ArrowRight'].includes(e.code))choose(r,Number(e.code==='ArrowRight'));
});
addEventListener('keyup',e=>{if(e.code==='ArrowDown')input.set('key',false,e.timeStamp)});
for(const t of ['blur','pagehide','orientationchange'])addEventListener(t,pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
addEventListener('resize',()=>draw($('canvas'),r));
let padBrake=false;
function setPadBrake(on){
  if(on!==padBrake){input.set('pad',on,performance.now());padBrake=on}
}
function pad(){
  const game=navigator.getGamepads?.()[0];if(!game){setPadBrake(false);previous=[];return}
  const keys=[game.buttons[0]?.pressed,game.buttons[14]?.pressed||game.axes[0]<-.6,game.buttons[15]?.pressed||game.axes[0]>.6,game.buttons[9]?.pressed];
  setPadBrake(!!game.buttons[6]?.pressed);
  keys.forEach((v,i)=>{if(v&&!previous[i]){if(i===0)nitro(performance.now());else if(i===3)pause();else choose(r,i-1)}});
  previous=keys;
}
function paint(){
  r.reduced=motion.matches;
  draw($('canvas'),r);audio.update(r);
  const delta=records.gap(r);
  put('#delta',delta==null?'':signed(delta));
  put('#speed',Math.round(r.speed*3.6));put('time',r.time.toFixed(2)+' S');
  put('#zone',r.s<400?'PORT SUD':r.s<900?routes[0][r.picks[0]]:r.s<1300?'CONTRÔLE':r.s<1800?routes[1][r.picks[1]]:'EST');
  $('#progress i').style.width=100*r.s/finish+'%';
  const i=rampWindow(r)?2:junction(r);$('nav').hidden=i<0;
  if(i>=0)for(const [j,id] of ['#left','#right'].entries()){
    const b=$(id),label=routes[i][j];
    if(b.dataset.name!==label){b.dataset.name=label;b.innerHTML=i===2?'<svg width="24" height="16" viewBox="0 0 24 16"><path d="'+(j?'M1 12H20M15 7L20 12L15 16':'M21 14L4 3M11 3H4V10')+'" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>'+label+'<small>'+hints[i][j]+'</small>':'<svg width="22" height="16" viewBox="0 0 22 16"><path transform="'+(j?'translate(22 0) scale(-1 1)':'')+'" d="M16 16V11Q16 5 10 5H3M8 1L3 5L8 10" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>'+label+'<small>'+hints[i][j]+'</small>'}
    b.classList.toggle('chosen',(i===2?Number(!r.rampSelected):(r.picks[i]??0))===j);
  }
  const scan=inspectionText(r);
  put('#inspection',scan);
  $('#inspection').classList.toggle('scanning',r.inspection.phase==='reading');
  const a=advice(r),cue=r.phase==='WRECK'?(r.ramp==='missed'?'RAMPE MANQUÉE':'IMPACT'):r.phase==='RECOVER'?'REMISE EN PISTE':
    r.drifting&&a&&a.gap< -28?'RELÂCHE':r.drifting?'DÉRIVE':
    r.releaseAt!==null&&a&&a.gap< -24?(r.boosting?'':'RELANCE'):
    a?.now?'FREINE':
    a&&a.gap<Math.max(3*r.speed,a.braking+1.6*r.speed)&&a.gap>0?
    (a.turn.k>0?'DROITE  ':'GAUCHE  ')+Math.round(a.gap)+' M · '+Math.round(a.target*3.6)+' KM/H':
    r.exits.some(e=>r.time-e.time<1)&&!r.boosting&&!r.rampSelected?'RELANCE':
    r.airborne?'VOL  '+r.airTime.toFixed(2)+' S':
    r.time-r.landTime<1?'RÉCEPTION  ·  +'+Math.round(r.landingGain*3.6)+' KM/H':
    r.inspection.phase==='checking'?'GARDE TA NITRO':
    r.rampSelected&&r.ramp!=='missed'&&r.s>=1610&&r.s<1890?(r.speed<52?'NITRO · 188 KM/H MIN':'RAMPE  '+Math.ceil(1890-r.s)+' M'):
    declarationCue(r)|| (r.time-r.passTime<.75?'FRÔLEMENT':r.draft?'ASPIRATION · DÉCALE-TOI':
    i>=0?'CHOISIS TA VOIE':r.s>1930?'POSTE EST · '+Math.ceil(finish-r.s)+' M':'');
  $('#cue').classList.toggle('urgent',cue==='FREINE'||cue==='IMPACT');
  put('#brakeLabel',r.drifting?'GLISSE':'FREIN');
  put('#brake small',r.drifting?(cue==='RELÂCHE'?'RELÂCHE':'MAINTIENS'):'MAINTENIR · DRIFT');
  const exit=r.exits.at(-1),bonus=exit?.precise&&r.time-exit.time<1.15;
  put('#skill',bonus?'SORTIE NETTE'+(exit.gain>=1?'  +'+Math.floor(exit.gain)+' %':''):r.slideLoss>.45?'PERTE D’ADHÉRENCE':r.drifting?'DÉRIVE   '+Math.floor(r.driftMetres)+' M':r.airborne?'ALT.  '+r.height.toFixed(1)+' M':'');
  put('#cue',cue);
  const status=indicator(r),active=status.key==='collapse';
  put('#mode',status.key==='armed'?'STANDARD · '+status.label:status.label);
  put('#amount',Math.floor(r.nitro)+'%');$('#tank i').style.width=r.nitro+'%';
  $('#timing').style.visibility=status.cursor==null?'hidden':'visible';
  $('#marker').style.left=100*(status.cursor||0)+'%';
  $('#gas').classList.toggle('active',active);
  if(active)$('#gas').style.setProperty('--arc',100*(1-r.propulsion.elapsed/r.propulsion.impulseSeconds)+'%');
  $('#brake').classList.toggle('down',input.braking);
}
function loop(now){
  if(now-last>500){pause();return}
  try{pad()}catch{setPadBrake(false)}
  if(!running)return;
  bank+=Math.max(0,now-last)/1000;last=now;
  while(bank>=dt){bank-=dt;const at=now-bank*1000;tick(r,input.sample(r,at),at)}
  paint();
  if(r.state==='DONE'){
    const delta=records.finish(r);
    const comparison=delta==null?'RÉFÉRENCE DU TRAJET':'ÉCART AU RECORD   '+signed(delta);
    menu('REÇU '+r.time.toFixed(2)+' S',r.picks.map((p,i)=>routes[i][p]).join(' → ')+'\n'+r.wrecks+' ACCIDENT(S)   /   '+r.perfects+' PERFECT   /   '+r.inspection.stops+' CONTRÔLE\nSORTIES   '+r.exits.map(e=>Math.round(e.speed*3.6)).join('  ·  ')+' KM/H\n'+Math.floor(r.driftMetres)+' M DE DÉRIVE   /   '+r.airTime.toFixed(2)+' S EN VOL\n'+(r.stamp==='escaped'?'VOTRE DÉCLARATION A PRIS LA FUITE.\n':'')+comparison,'REJOUER　→');
  }else frame=requestAnimationFrame(loop);
}
draw($('canvas'),r);
