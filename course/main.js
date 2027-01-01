import {createNitroHud} from './nitro-hud.js?v=genesis-7a';
import {queueNitro,interruptGesture} from './propulsion.js?v=genesis-7a';
import {attachController} from './controller.js?v=genesis-7a';
import {createCareer} from './career.js?v=fld-route-003';
import {createRegistry} from './registry.js?v=fld-route-003';
import {PORTAL_S} from './powertrain.js?v=fld-route-003';
import {createChampionshipSave} from './championship/save.js?v=motor-club-3';
import {victoryPose} from './victory-drive.js?v=oculaire-victory-006';
import {configureRace,createRace,createClock,start,pause,resume} from './simulation.js?v=genesis-7a';
import {createRenderer} from './renderer.js?v=genesis-7a';
import {createInput} from './input.js?v=genesis-7a';
import {createAudio} from './audio.js?v=genesis-7a';
import {createSave,createPreferences} from './storage.js?v=fld-route-003';
import {LENGTH,STAGES,SECTORS,sectorAt,blockadeAhead,beatAt,screenSide} from './track.js?v=fld-route-003';
import {formatTime,resultBadge,createScoreCard} from './results.js?v=genesis-7a';
import {createAppearance} from './vehicle-skins.js?v=fld-route-003';
import {createAtlasDialog} from './atlas-dialog.js?v=fld-route-003';
import {SHORTCUT,debrisAhead} from './route-options.js?v=fld-route-003';
const $=id=>document.getElementById(id);
const paintNitro=createNitroHud($);
const atlas=createAtlasDialog($('routeAtlas'),$('atlasFrame'));
let storage;try{storage=localStorage;}catch{storage=null;}
const save=createSave(storage),preferences=createPreferences(storage),systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
const appearance=createAppearance(storage),cosmeticQuery=new URLSearchParams(location.search);
appearance.update({fld:cosmeticQuery.get('car'),cop:cosmeticQuery.get('patrol')});
const isReduced=()=>preferences.data.motion==='reduced'||systemMotion.matches;
const career=createCareer(storage),registry=createRegistry(career),initial=registry.refresh();
const renderer=createRenderer($('world'),isReduced(),undefined,preferences.data.quality,{...appearance.data,...initial});
const championship=createChampionshipSave(storage);
function refreshRims(){championship.refresh();renderer.setRims(championship.data.rims);}
refreshRims();
let race=configureRace(createRace(),initial),ticket,clock,recorded,previousState,frame,lastTime=0,lastHud=0;
let proofURL=null,proofFile=null,proofResult=null;
const audio=createAudio(()=>{pause(race);input.clear();$('audioStatus').textContent='Audio interrompu par l’appareil. Reprenez explicitement la course pour le réactiver.';paintState();});
function pressNitro(stamp){
  const now=performance.now();
  // Some engines deliver epoch-based DOM timestamps.
  queueNitro(race,Number.isFinite(stamp)&&Math.abs(stamp-now)<60000?stamp:now);
}
const physical=createInput($('controls'),togglePause,()=>preferences.data,pressNitro,()=>interruptGesture(race));
const pad=attachController(()=>race.state,togglePause,null,pressNitro);
const input={
  clear(){interruptGesture(race);physical.clear();pad.clear();},
  read(){const axes=pad.merge(physical.read());axes.nitro=false;return axes;}
};
clock=createClock(race,input.read);
for(const stage of STAGES.slice(1)){const marker=document.createElement('b');marker.style.left=`${stage.start/LENGTH*100}%`;$('routeTrack').append(marker);}
function settings(){
 const data=preferences.data;$('controls').dataset.mode=data.steering;
 audio.configure(data);renderer.configure({quality:data.quality,reduced:isReduced()});
 for(const [id,key] of [['masterVolume','master'],['musicVolume','music'],['effectsVolume','effects'],['engineVolume','engine'],['sensitivity','sensitivity']])$(id).value=data[key]*100;
 $('engineSound').checked=data.engineEnabled;
 for(const [id,key] of [['steeringMode','steering'],['quality','quality'],['motion','motion']])$(id).value=data[key];
}
for(const [id,key] of [['masterVolume','master'],['musicVolume','music'],['effectsVolume','effects'],['engineVolume','engine'],['sensitivity','sensitivity']])$(id).addEventListener('input',()=>{preferences.update({[key]:Number($(id).value)/100});if(key==='sensitivity')input.clear();audio.configure(preferences.data);});
$('engineSound').addEventListener('change',()=>{preferences.update({engineEnabled:$('engineSound').checked});audio.configure(preferences.data);});
for(const [id,key] of [['steeringMode','steering'],['quality','quality'],['motion','motion']])$(id).addEventListener('change',()=>{input.clear();preferences.update({[key]:$(id).value});settings();});
systemMotion.addEventListener?.('change',settings);settings();
function togglePause(){
 if(race.state==='PAUSE'){if(document.hidden||document.querySelector('dialog[open]'))return;resume(race);audio.resume();}
 else{pause(race);input.clear();audio.suspend();}lastTime=performance.now();paintState();
}
function recordLabel(){return registry.recordLabel(race.drive);}
function freshSeed(){try{const values=new Uint32Array(1);crypto.getRandomValues(values);return values[0];}catch{return (Date.now()^Math.floor(performance.now()*1000))>>>0;}}
async function launch(){
 if(!['MENU','RESULTS'].includes(race.state)||$('start').disabled)return;
 $('start').disabled=$('replay').disabled=true;
 const started=await career.begin();
 $('start').disabled=$('replay').disabled=false;
 if(document.hidden||document.querySelector('dialog[open]'))return;
 ticket=started.session;
 const drive=ticket?{...ticket,paint:started.paint}:registry.refresh();
 $('revenue').textContent='Calcul des gains…';
 if(storage)appearance.update(createAppearance(storage).data);
 input.clear();if(proofURL)URL.revokeObjectURL(proofURL);proofURL=null;proofFile=null;proofResult=null;
 race=configureRace(createRace(undefined,freshSeed()),drive);renderer.setAppearance({...appearance.data,...drive},race.seed);refreshRims();clock=createClock(race,input.read);recorded=null;lastTime=performance.now();renderer.reset();audio.reset();start(race);audio.resume();hud();paintState();
}
$('start').addEventListener('click',launch);$('replay').addEventListener('click',launch);
$('pause').addEventListener('click',togglePause);$('resume').addEventListener('click',togglePause);
$('sound').addEventListener('click',async()=>{
 $('sound').disabled=true;const enabled=await audio.toggle();$('sound').disabled=false;$('sound').textContent=enabled?'SON ON':'SON OFF';$('sound').setAttribute('aria-pressed',String(enabled));
 $('audioStatus').textContent=enabled?'HORIZON NON DÉCLARÉ / composition originale FLD · 108 BPM. Moteur réglable séparément.':'Son désactivé. Vos volumes restent mémorisés.';
 if(race.state==='PAUSE'||document.hidden)audio.suspend();
});
function openDialog(id){pause(race);input.clear();audio.suspend();paintState();if(id==='routeAtlas')atlas.open(race.s,race.branch,race.shortcutUsed||save.data.shortcutKnown||career.data.shortcut);else $(id).showModal();}
for(const id of ['help','menuHelp','pauseHelp'])$(id).addEventListener('click',()=>openDialog('instructions'));
for(const id of ['settings','pauseSettings'])$(id).addEventListener('click',()=>openDialog('preferences'));
for(const id of ['map','menuMap','resultMap'])$(id).addEventListener('click',()=>openDialog('routeAtlas'));
$('profile').addEventListener('click',()=>{registry.open();openDialog('registry');});
for(const id of ['instructions','preferences','routeAtlas','registry'])$(id).addEventListener('close',()=>{input.clear();if(race.state==='MENU')$('start').focus();else if(race.state==='PAUSE')$('resume').focus();if(race.state==='MENU'&&audio.enabled)audio.resume();});
$('proof').addEventListener('click',()=>{if(proofURL)$('scoreProof').showModal();});
$('scoreProof').addEventListener('close',()=>$('proof').focus());
$('proofShare').addEventListener('click',async()=>{if(!proofFile)return;try{await navigator.share({files:[proofFile],title:'FLD — MADE IN SWAGISTAN'});}catch(error){if(error.name!=='AbortError')$('proofHint').textContent='Enregistrez l’image avec le lien ou maintenez votre doigt dessus.';}});
function prepareProof(r){
 if(!r.won||proofResult===r)return;proofResult=r;$('proof').disabled=true;$('proofStatus').textContent='Préparation de l’image…';
 const failed=()=>{$('proof').hidden=true;$('proofStatus').hidden=false;$('proofStatus').textContent='Image indisponible dans ce navigateur. Vous pouvez capturer l’écran du score.';};
 try{createScoreCard(r).toBlob(blob=>{
  if(proofResult!==r)return;
  if(!blob){failed();return;}
  try{
  proofURL=URL.createObjectURL(blob);const filename=`fld-swagistan-${r.score}.png`;
  try{proofFile=new File([blob],filename,{type:'image/png'});}catch{proofFile=null;}
  $('proofImage').src=proofURL;$('proofDownload').href=proofURL;$('proofDownload').download=filename;
  let shareable=false;try{shareable=Boolean(proofFile&&navigator.share&&navigator.canShare?.({files:[proofFile]}));}catch{}
  $('proofShare').hidden=!shareable;$('proof').disabled=false;$('proofStatus').textContent='Image prête.';$('proofStatus').hidden=true;
  }catch{failed();}
 },'image/png');}catch{failed();}
}
function showResult(){
 const r=race.result,pts=r.scoreBreakdown;
 $('combatResult').textContent=`${r.perfects} PERFECT  /  ${r.collapses} COLLAPSE  /  DOUANE HORS SERVICE ×${r.customsDown}`;
 $('breakdown').textContent=`Base ${pts.base} · résistance +${pts.health} · frôlements +${pts.nearMisses} · échappées +${pts.escapes} · drift +${pts.drift} · temps ${pts.time}`;
 $('resultKicker').textContent=r.won?'SWAGISTAN / ORIGINE RETROUVÉE':'DOSSIER DE SAISIE / FIN DE TRAJET';
 $('resultTitle').innerHTML=r.ending==='love'?'QUELQU’UN.<br>POUR UNE FOIS.':r.won?'MADE IN<br>SWAGISTAN.':'INTERCEPTÉ.';
 $('resultShortcut').hidden=!r.shortcut;$('resultShortcut').textContent=r.shortcut?(r.shortcutMetres?`LISIÈRE 89 / ${Math.round(r.shortcutMetres)} M DE DÉTOUR ÉVITÉS`:'LISIÈRE 89 / PASSAGE DÉCOUVERT'):'';
 $('resultCopy').textContent=r.ending==='love'?'Après le contrôle, quelqu’un. Aucun frais de douane sur ça.':r.won?'Origine retrouvée. La douane reste de l’autre côté.':`${r.reason}. La douane a votre voiture. Pas votre prochain essai.`;
 $('resultTime').textContent=formatTime(r.time);$('resultScore').textContent=r.score.toLocaleString('fr-FR');$('resultHealth').textContent=`${Math.round(r.health)}%`;$('resultDrifts').textContent=r.drifts;
 const badge=resultBadge(r);$('resultRank').textContent=badge.rank;$('resultBadge').textContent=badge.title;$('resultRules').textContent=`TRANSIT 02 / 13 KM / B${r.level}`;
 $('resultNearMisses').textContent=r.nearMisses||0;$('resultEscapes').textContent=r.escapes||0;
 $('proof').hidden=!r.won;$('proofStatus').hidden=!r.won;prepareProof(r);
 $('bestResult').textContent=recordLabel();$('souvenir').hidden=!(save.data.love||career.data.love);
}
function paintState(){
 const state=race.state,panel={MENU:'menu',PAUSE:'pausePanel',RESULTS:'results'}[state];
 document.body.dataset.raceState=state;
 if(race.result&&recorded!==race.result){recorded=race.result;registry.settle(ticket,recorded);}
 $('overlay').hidden=!panel;$('overlay').classList.toggle('is-centered',panel!=='menu');
 for(const id of ['menu','pausePanel','results','failure'])$(id).hidden=id!==panel;
 $('hud').hidden=state==='MENU'||state==='RESULTS';$('controls').hidden=state!=='RACE';
 $('pause').disabled=!['COUNTDOWN','RACE','ARRIVAL','INTERCEPTION','PAUSE'].includes(state);
 $('pause').setAttribute('aria-label',state==='PAUSE'?'Reprendre le jeu':'Mettre en pause');
 $('countdown').hidden=state!=='COUNTDOWN';$('cinema').hidden=!['ARRIVAL','INTERCEPTION'].includes(state);$('recordMenu').textContent=recordLabel();
 if(state==='RESULTS'){showResult();$('overlay').scrollTop=0;$('results').focus({preventScroll:true});}if(state==='PAUSE')$('resume').focus();if(state==='COUNTDOWN')document.activeElement?.blur();
 if(['RESULTS','PAUSE'].includes(state))audio.suspend();previousState=state;
}
function hud(){
 $('speed').textContent=Math.round(race.speed*3.6).toString().padStart(3,'0');$('health').value=race.health;$('pressure').value=race.pressure;
 $('healthValue').textContent=Math.round(race.health);$('pressureValue').textContent=`${Math.round(race.pressure)}%`;
 const rear=race.cops.filter(c=>!race.branch&&c.active&&race.s-c.s>-6&&race.s-c.s<75);
 for(const [i,c] of race.cops.entries()){
  const dot=$(`copDot${i}`);dot.hidden=!rear.includes(c);
  dot.style.left=`${Math.max(5,Math.min(95,50-(c.x-race.x)*6))}%`;dot.style.top=`${Math.max(5,Math.min(31,8+(race.s-c.s)*.3))}px`;
  dot.classList.toggle('radar-attack',['follow','flank','encircle'].includes(c.phase));
 }
 const nearest=rear.reduce((a,c)=>!a||Math.abs(race.s-c.s)<Math.abs(race.s-a.s)?c:a,null);
 $('rearThreat').textContent=nearest?`RÉTRO / ${Math.abs(nearest.x-race.x)<1.1?'DANS L’AXE':screenSide(nearest.x-race.x)}`:race.branch?'RÉTRO / ROUTE PRINCIPALE':'RÉTRO / LIBRE';
 $('time').textContent=formatTime(race.time);$('progress').style.width=`${Math.min(100,race.s/LENGTH*100)}%`;$('sector').textContent=SECTORS[sectorAt(race.s)];
 $('remaining').textContent=`SWAGISTAN / ${Math.max(0,(LENGTH-race.s)/1000).toFixed(1).replace('.',',')} KM`;
 const row=race.branch?null:blockadeAhead(race.s,race.speed),debris=debrisAhead(race),direction=row?screenSide(row.gap):'';
 const beat=beatAt(race.s),showBeat=race.s-beat.s<130&&race.s>100;
 const firstDrive=race.state==='RACE'&&race.time<4&&!race.boosting?'DOUANE EN VUE  /  ×2 NITRO':'';
 const impactNotice=race.time-race.lastTakedown<1.6?(race.lastKind==='cop'
   ?(race.customsDown%2?'DOUANE HORS SERVICE  /  DOSSIER INTACT':'PATROUILLE CLASSÉE SANS SUITE')
   :'VOIE DÉGAGÉE'):'';
 const burst=race.propulsion.mode==='collapse';
 const notice=race.s>PORTAL_S-240&&race.s<PORTAL_S?'MIROIR OUVERT / TRAVERSEZ':
   race.s>=PORTAL_S&&race.s<PORTAL_S+125?'NUIT ACCORDÉE · CHAUSSÉE HUMIDE':
   race.s>7790&&race.s<7990?'AVERSE / FREINEZ PLUS TÔT':'';
 const revealed=race.time-race.lastRevealTime<4;
 $('alert').classList.toggle('undercover-alert',revealed&&!row);
 $('alert').textContent=race.capture>.15?`ENCERCLÉ / REPARTEZ AVANT ${Math.ceil(4-race.capture)} S`:row?`BARRAGE ${Math.ceil((row.s-race.s)/10)*10} M / OUVERTURE ${direction}`:debris?`DÉBRIS ${Math.ceil((debris.s-race.s)/10)*10} M / ${debris.x>0?'PASSER À DROITE':debris.x<0?'PASSER À GAUCHE':'GAUCHE OU DROITE'}`:impactNotice?impactNotice:revealed?'VÉHICULE BANALISÉ / DOUANE À BORD':race.branch&&race.s-SHORTCUT.entry<220?'LISIÈRE 89 / PASSAGE TROUVÉ':race.branch&&SHORTCUT.exit-race.s<210?'RACCORDEMENT / ROUTE PRINCIPALE':burst?'EFFONDREMENT ADMINISTRATIF':race.drifting&&!race.boosting?'DRIFT / NITRO EN RECHARGE':notice||firstDrive|| (showBeat?beat.label:'');
 if(race.state==='COUNTDOWN')$('countdown').textContent=Math.max(1,Math.ceil(race.countdown));
 if(['ARRIVAL','INTERCEPTION'].includes(race.state)){
  const t=race.cinematic,love=race.result.ending==='love',departure=victoryPose(race);
  $('cinemaKicker').textContent=race.result.won?t<3?'DERNIÈRE FRONTIÈRE / FRANCHIE':'SWAGISTAN / VOUS ÊTES ARRIVÉ':'CONTRÔLE TERMINÉ';
  $('cinemaText').textContent=!race.result.won?race.result.reason:t<3?'Les sirènes restent derrière.':t<5?'MADE IN SWAGISTAN.':love?t<7?'— Tu vas où ?':t<9?'— Je crois que je suis arrivé.':t<11?'— Monte.':'POUR UNE FOIS, T’AS TROUVÉ QUELQU’UN.':'L’origine n’est plus une hypothèse.';
  if(departure?.departing){$('cinemaKicker').textContent=departure.phase==='horizon'?'FLD® / SANS FRONTIÈRE':'FLD® / FUITE RÉUSSIE';$('cinemaText').textContent=departure.phase==='horizon'?'La route ne s’arrête pas ici.':'MADE IN SWAGISTAN.';}
 }
 const m=renderer.metrics;$('renderStats').textContent=`AFFICHAGE ${m.fps??'—'} FPS · DÉFINITION ×${m.ratio} · ${m.calls??'—'} DRAWS · ${m.chunks} TRONÇONS. Mesure de ce navigateur.`;
 const whisper=renderer.oculaireStatus.caption,caption=$('oculaireWhisper');
 caption.hidden=race.state!=='RACE'||!whisper||Boolean($('alert').textContent);if(caption.textContent!==whisper)caption.textContent=whisper;
}
function animate(now){
 pad.poll();
 const delta=lastTime?Math.min(.25,(now-lastTime)/1000):0;lastTime=now;clock.advance(delta,now);if(previousState!==race.state)paintState();
 if(race.state==='RACE')paintNitro(race);
 renderer.render(race,delta);audio.update(race);if(now-lastHud>75){hud();lastHud=now;}frame=requestAnimationFrame(animate);
}
function hide(){pause(race);input.clear();audio.suspend();paintState();cancelAnimationFrame(frame);frame=null;lastTime=0;}
function show(){if(frame===null){lastTime=0;frame=requestAnimationFrame(animate);}}
document.addEventListener('visibilitychange',()=>document.hidden?hide():show());
addEventListener('pagehide',hide);addEventListener('pageshow',event=>{if(event.persisted&&storage&&race.state==='MENU'){
  const drive=registry.refresh();
  configureRace(race,drive);appearance.update(createAppearance(storage).data);
  renderer.setAppearance({...appearance.data,...drive},race.seed);refreshRims();
 }if(!document.hidden)show();});
addEventListener('blur',()=>{pause(race);input.clear();audio.suspend();paintState();});
$('world').addEventListener('webglcontextlost',e=>{e.preventDefault();hide();$('overlay').hidden=false;document.querySelectorAll('#overlay .panel').forEach(p=>p.hidden=true);$('failure').hidden=false;document.querySelector('.tools').hidden=true;$('failureMessage').textContent='Le contexte graphique a été interrompu. Réessayez ou ouvrez l’arcade 2D.';});
$('start').innerHTML='PRENDRE LA ROUTE <span aria-hidden="true">→</span>';
paintState();$('start').disabled=false;$('menu').removeAttribute('aria-busy');frame=requestAnimationFrame(animate);
