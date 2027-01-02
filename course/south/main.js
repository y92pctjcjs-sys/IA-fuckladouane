import {feedback} from './feedback.js';
import {duel,recordPose} from './duel.js';
import {gapHint} from './gap.js';
import {instruments,preview} from './instruments.js';
import {steerTo} from './motor.js';
import {start,dt,tick,junction,choose,advice,rampWindow,readGarage} from './drive.js';
import {inspectionText} from './inspection.js';
import {declarationCue} from './declaration.js';
import {draw} from './view.js';
import {indicator} from '../nitro-hud.js';
import {controls} from './controls.js';
import {createAudio} from '../audio.js';
import {market} from './market.js';

const $=q=>document.querySelector(q),put=(q,t)=>{const el=$(q);if(el.textContent!==String(t))el.textContent=t};
import {zone,canyonCue} from './routes.js';
import {createSplits} from './timing.js';
const records=createSplits(),motion=matchMedia('(prefers-reduced-motion: reduce)');
const signed=g=>(g>0?'+':'')+g.toFixed(2)+' S';
const shop=market(readGarage());
let garage=shop.car();
const pedals=new Set(),audio=createAudio(pause,undefined,feedback),anchors=new Map(),input=controls();
const requested=new URLSearchParams(location.search).get('map');
let r=start({...garage,map:['south','canyon'].includes(requested)?requested:'climb'}),running=false,last=0,bank=0,reversed=false,frame=0,previous=[];
const next=()=>r.climb?'canyon':r.canyon?'south':'climb';
const mapLabel=()=>({canyon:'VISA 89',south:'SUD → EST',climb:'ASCENSION'})[next()];
function showTrack(){
  put('h1',r.climb?'ASCENSION':r.route.title);put('#map','TRACÉ · '+mapLabel());
  put('#report',garage.name+'   /   '+(r.climb?'CANYON 89   /   3,88 KM   /   +151 M':r.canyon?'3,2 KM   /   6 VIRAGES':'2,1 KM   /   2 VIRAGES'));
  $('#tip').hidden=false;
  put('#tip',r.climb?'Glisse pour piloter. Maintiens GAZ pour accélérer. Double appui sur FREIN pour un 360°.':r.canyon?'Vise les 3 portiques VISA. Balaye pour changer de file.':'Balaye pour changer de file. Freine avant la courbe.');
  $('#duel').hidden=true;$('#garage').hidden=false;
  put('#go','PARTIR　→');draw($('canvas'),r);
}
$('#garage').onclick=()=>shop.open(car=>{
  garage=car;r=start({...garage,map:r.route.id});audio.reset();showTrack();
});
$('#map').onclick=()=>{
  if(running)return;
  r=start({...garage,map:next()});audio.reset();showTrack();
};
function clear(){
  pedals.clear();padBrake=false;input.reset(r);anchors.clear();
  $('#brake').classList.remove('down');
}
function menu(title,details,button){
  running=false;cancelAnimationFrame(frame);clear();audio.suspend();
  $('#duel').hidden=!(r.climb&&r.state==='DONE'&&!r.rival);
  $('#garage').hidden=r.state!=='DONE';
  $('#hud').hidden=true;$('#menu').hidden=false;
  $('#tip').hidden=true;
  put('h1',title);put('#report',details);put('#go',button);
}
function pause(){
  if(running)put('#map','QUITTER · '+mapLabel());
  if(running)menu('EN PAUSE',Math.floor(r.s)+' M    /    '+r.time.toFixed(2)+' S','REPRENDRE　→');
}
function go(){
  if(running)return;
  put('#map','TRACÉ · '+mapLabel());
  if(r.state==='DONE'){r=start({...garage,map:r.route.id});audio.reset()}
  $('#hud').classList.toggle('climb',r.climb);
  $('#mini').hidden=$('#pedal').hidden=!r.climb;
  $('#hud').hidden=false;$('#menu').hidden=true;running=true;
  last=performance.now();bank=0;audio.resume();frame=requestAnimationFrame(loop);
}
$('#duel').onclick=()=>{
  const next=start({...garage,map:'climb'});
  if(!duel(r,next))return;
  r=next;audio.reset();go();
};
$('#seize').onclick=()=>{if(running&&r.climb)r.blackout=!r.blackout};
$('#go').onclick=go;$('#pause').onclick=pause;
$('#hand').onclick=()=>{
  reversed=!reversed;$('#controls').style.flexDirection=reversed?'row-reverse':'row';
  put('#hand','FREIN À '+(reversed?'DROITE':'GAUCHE'));
};
$('#sound').onclick=async()=>put('#sound',await audio.toggle()?'SON ON':'SON OFF');
// Some touch browsers suppress the first synthesized click after a swipe.
// Handle a short tap once, leaving keyboard and mouse clicks intact.
const menuPanel=$('#menu');
let tapStart;
menuPanel.addEventListener('touchstart',e=>{
  const t=e.touches[0],button=e.target.closest('button');
  tapStart=e.touches.length===1&&button?{button,x:t.clientX,y:t.clientY}:null;
},{passive:true});
menuPanel.addEventListener('touchcancel',()=>{tapStart=null});
menuPanel.addEventListener('touchend',e=>{
  const a=tapStart,t=e.changedTouches[0];tapStart=null;
  if(!a||!e.cancelable)return;
  e.preventDefault();
  if(Math.hypot(t.clientX-a.x,t.clientY-a.y)<16&&
      a.button.contains(document.elementFromPoint(t.clientX,t.clientY)))a.button.click();
},{passive:false});
function nitro(ms){if(running&&r.phase==='DRIVE')input.tap(ms)}
addEventListener('pointerdown',e=>{
  if(!running)return;
  const b=e.target.closest('button');
  if(b){
    if(b.id==='pedal')pedals.add(e.pointerId);
    if(b.id==='brake')input.set(e.pointerId,true,e.timeStamp);
    if(b.id==='gas')nitro(e.timeStamp);
    if(b.id==='left'||b.id==='right'){
      choose(r,Number(b.id==='right'));
      audio.courseCue(b.id==='left'?1:-1);
    }
    b.setPointerCapture(e.pointerId);
  }else if(e.clientY>innerHeight*(r.climb?.18:.45)&&e.clientX>16&&e.clientX<innerWidth-16)
    anchors.set(e.pointerId,[e.clientX,e.clientY,rampWindow(r)?2:junction(r),r.line]);
});
function drag(e){
  const a=anchors.get(e.pointerId);
  if(!a||!running||!r.climb)return;
  steerTo(r,a[3]+(e.clientX-a[0])*20/$('main').clientWidth);
}
addEventListener('pointermove',drag);
function release(e){
  pedals.delete(e.pointerId);
  if(e.type==='pointerup')drag(e);
  if(running)input.set(e.pointerId,false,e.timeStamp,e.type!=='pointerup');
  const a=anchors.get(e.pointerId);anchors.delete(e.pointerId);
  if(r.climb||!running||!a||e.type!=='pointerup'||a[2]!==(rampWindow(r)?2:junction(r)))return;
  const dx=e.clientX-a[0];
  if(Math.abs(dx)>30&&Math.abs(dx)>Math.abs(e.clientY-a[1])){
    choose(r,Number(dx>0));audio.courseCue(-Math.sign(dx));
  }
}
for(const t of ['pointerup','pointercancel','lostpointercapture'])addEventListener(t,release);
addEventListener('keydown',e=>{
  if(e.repeat)return;
  if(!running){if(e.code==='Enter'&&e.target===document.body)go();return}
  if(e.code==='ArrowUp')pedals.add('key');
  if(e.code==='Escape')pause();
  if(e.code==='Space'){e.preventDefault();nitro(e.timeStamp)}
  if(e.code==='ArrowDown')input.set('key',true,e.timeStamp);
  if(['ArrowLeft','ArrowRight'].includes(e.code))choose(r,Number(e.code==='ArrowRight'));
});
addEventListener('keyup',e=>{if(e.code==='ArrowUp')pedals.delete('key');if(e.code==='ArrowDown')input.set('key',false,e.timeStamp)});
for(const t of ['blur','pagehide','orientationchange'])addEventListener(t,pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
addEventListener('resize',()=>draw($('canvas'),r));
let padBrake=false;
function setPadBrake(on){
  if(on!==padBrake){input.set('pad',on,performance.now());padBrake=on}
}
function pad(){
  const game=navigator.getGamepads?.()[0];
  if(game?.buttons[7]?.pressed)pedals.add('pad');else pedals.delete('pad');if(!game){setPadBrake(false);previous=[];return}
  const keys=[game.buttons[0]?.pressed,game.buttons[14]?.pressed||game.axes[0]<-.6,game.buttons[15]?.pressed||game.axes[0]>.6,game.buttons[9]?.pressed];
  setPadBrake(!!game.buttons[6]?.pressed);
  keys.forEach((v,i)=>{if(v&&!previous[i]){if(i===0)nitro(performance.now());else if(i===3)pause();else choose(r,i-1)}});
  previous=keys;
}
function paint(){
  const {names:routes,hints,finish}=r.route;
  r.reduced=motion.matches;
  draw($('canvas'),r);audio.update(r);
  const delta=records.gap(r);
  put('#delta',delta==null?'':signed(delta));
  put('#speed',Math.round(r.speed*3.6));put('time',r.time.toFixed(2)+' S');
  const dash=r.climb?instruments(r,advice(r)):null;
  if(dash)preview($('#mini'),r);
  put('#zone',dash?dash.grade:zone(r));
  put('#visas',dash?dash.distance:r.canyon?'VISAS  '+r.seals+'/3':'');
  $('#progress i').style.width=100*(dash?dash.progress:r.s/finish)+'%';
  const i=rampWindow(r)?2:junction(r);$('nav').hidden=i<0;
  if(i>=0)for(const [j,id] of ['#left','#right'].entries()){
    const b=$(id),label=routes[i][j];
    if(b.dataset.name!==label){b.dataset.name=label;b.innerHTML=!r.canyon&&i===2?'<svg width="24" height="16" viewBox="0 0 24 16"><path d="'+(j?'M1 12H20M15 7L20 12L15 16':'M21 14L4 3M11 3H4V10')+'" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>'+label+'<small>'+hints[i][j]+'</small>':'<svg width="22" height="16" viewBox="0 0 22 16"><path transform="'+(j?'translate(22 0) scale(-1 1)':'')+'" d="M16 16V11Q16 5 10 5H3M8 1L3 5L8 10" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>'+label+'<small>'+hints[i][j]+'</small>'}
    b.classList.toggle('chosen',(!r.canyon&&i===2?Number(!r.rampSelected):(r.picks[i]??0))===j);
  }
  $('#seize').hidden=!(r.climb&&((r.s>460&&r.s<665)||(r.s>2110&&r.s<2280)));
  put('#seize',r.blackout?'↺ soleil.exe':'× soleil.exe');
  const scan=dash?(gapHint(r)||dash.call):r.canyon?canyonCue(r):inspectionText(r);
  put('#inspection',scan);
  $('#inspection').classList.toggle('scanning',r.inspection.phase==='reading');
  const a=advice(r),cue=r.phase==='WRECK'?(r.gap==='missed'?'CHUTE · FAILLE':r.ramp==='missed'?'RAMPE MANQUÉE':'IMPACT'):r.phase==='RECOVER'?'REMISE EN PISTE':
    r.drifting&&a&&a.gap< -28?'RELÂCHE':r.drifting?'DÉRIVE':
    r.releaseAt!==null&&a&&a.gap< -24?(r.boosting?'':'RELANCE'):
    a?.now?'FREINE':
    !r.climb&&a&&a.gap<Math.max(3*r.speed,a.braking+1.6*r.speed)&&a.gap>0?
    (a.turn.k>0?'DROITE  ':'GAUCHE  ')+Math.round(a.gap)+' M · '+Math.round(a.target*3.6)+' KM/H':
    !scan&&r.exits.some(e=>r.time-e.time<1)&&!r.boosting&&!r.rampSelected?'RELANCE':
    r.airborne?'VOL  '+r.airTime.toFixed(2)+' S':
    r.time-r.landTime<1?'RÉCEPTION  ·  +'+Math.round(r.landingGain*3.6)+' KM/H':
    r.inspection.phase==='checking'?'GARDE TA NITRO':
    r.rampSelected&&r.ramp!=='missed'&&r.s>=1610&&r.s<1890?(r.speed<52?'NITRO · 188 KM/H MIN':'RAMPE  '+Math.ceil(1890-r.s)+' M'):
    (!r.canyon&&declarationCue(r))|| (r.time-r.passTime<.75?'FRÔLEMENT':r.draft?'ASPIRATION · DÉCALE-TOI':
    i>=0?'CHOISIS TA VOIE':r.s>finish-170?r.route.end+' · '+Math.ceil(finish-r.s)+' M':'');
  $('#cue').classList.toggle('urgent',cue==='FREINE'||cue==='IMPACT');
  put('#brakeLabel',r.drifting?'GLISSE':'FREIN');
  put('#brake small',r.drifting?(cue==='RELÂCHE'?'RELÂCHE':'MAINTIENS'):r.time<r.spinReady?'360° · '+(r.spinReady-r.time).toFixed(1)+' S':'×2 360° · TENIR DRIFT');
  const exit=r.exits.at(-1),bonus=exit?.precise&&r.time-exit.time<1.15;
  put('#skill',r.spin?(r.spin.air?'360° EN VOL':'360°'):r.time-r.spinAt<1.25?
    (r.lastAirSpin?'360° AIR':'360°')+'   +'+Math.round(r.spinGain)+' %':bonus?'SORTIE NETTE'+(exit.gain>=1?'  +'+Math.floor(exit.gain)+' %':''):r.slideLoss>.45?'PERTE D’ADHÉRENCE':r.drifting?'DÉRIVE   '+Math.floor(r.driftMetres)+' M':r.airborne?'ALT.  '+r.height.toFixed(1)+' M':'');
  put('#cue',cue);
  const status=indicator(r),active=status.key==='collapse';
  $('#meter').dataset.state=status.key;
  put('#mode',status.key==='armed'?'PERFECT  /  VISE LE BLEU':status.key==='window'?'PERFECT  /  APPUIE':status.label);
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
  r.pedal=pedals.size?1:.64;
  $('#pedal').classList.toggle('down',!!pedals.size);
  bank+=Math.max(0,now-last)/1000;last=now;
  while(bank>=dt){bank-=dt;const at=now-bank*1000;tick(r,input.sample(r,at),at);recordPose(r)}
  paint();
  if(r.state==='DONE'){
    const delta=records.finish(r);
    const comparison=delta==null?'RÉFÉRENCE DU TRAJET':'ÉCART AU RECORD   '+signed(delta);
    const lines=[
      r.climb?'ASCENSION  /  3,88 KM':r.picks.map((p,i)=>r.route.names[i][p]).join(' → '),
      r.wrecks+' ACCIDENT(S)   /   '+r.perfects+' PERFECT',
      Math.floor(r.driftMetres)+' M DE DÉRIVE'
    ];
    if(r.spins)lines.push(r.spins+' × 360°  /  '+(r.airSpins||0)+' EN VOL');
    if(r.climb){
      lines.push('VOL  '+r.airTime.toFixed(2)+' S'+(r.gap==='cleared'?'  /  FAILLE FRANCHIE':''));
      if(r.rival)lines.push((r.time===r.rival.time?'ÉGALITÉ':r.time<r.rival.time?'J2 GAGNE':'J1 GAGNE')+'  '+signed(r.time-r.rival.time));
    }else if(r.canyon){
      lines.push(r.seals===3?'3/3 VISAS · TRANSIT AUTORISÉ':r.seals+'/3 VISAS · DOSSIER INCOMPLET');
    }else{
      lines.push(r.inspection.stops+' CONTRÔLE   /   '+r.airTime.toFixed(2)+' S EN VOL');
      lines.push('SORTIES   '+r.exits.map(e=>Math.round(e.speed*3.6)).join('  ·  ')+' KM/H');
      if(r.stamp==='escaped')lines.push('VOTRE DÉCLARATION A PRIS LA FUITE.');
    }
    lines.push(comparison+'   /   '+shop.finish(r));
    menu('REÇU '+r.time.toFixed(2)+' S',lines.join('\n'),'REJOUER　→');
  }else frame=requestAnimationFrame(loop);
}
showTrack();
