import {createInput} from '../input.js?v=duel-89-1';
import {createAudio} from '../audio.js?v=motor-club-2';
import {createAppearance} from '../vehicle-skins.js?v=fld-route-003';
import {stages} from './catalog.js';
import {configureVariant, variantOpen, variants} from './variants.js';
import {buildTrack, wrap} from './track.js?v=la-copie-1';
import {createChampionshipRace, livePlace, stepChampionship, STEP} from './race.js?v=la-copie-1';
import {createChampionshipSave, SAVE_KEY, timeCategory} from './save.js';
import {mountUI, paintMenu, paintRace, paintResults, paintSettings} from './ui.js?v=la-copie-1';

import {DUEL_SAVE_KEY,createDuelSave} from './duel.js';

import {actAt,STORY_RULESET,storyTrack} from './story.js';

const duel = new URLSearchParams(location.search).get('mode') === 'duel';
if (duel) {
  document.body.classList.add('duel');
  document.title = 'Duel 89 · FLD®';
}
const preview = document.querySelector('#grid-preview');
const assetRoot = './course/championship/assets/';
if (duel) {
  const portrait = matchMedia('(orientation: portrait)');
  const showPreview = () => {
    preview.src = assetRoot + (portrait.matches ? 'duel-89-portrait.webp' : 'duel-89.webp');
  };
  portrait.addEventListener('change',showPreview);
  showPreview();
} else preview.src = assetRoot + 'circuit-89-grid.webp';
let storage;
try { storage = window.localStorage; } catch { /* Continue without storage in private views. */ }
const save = createChampionshipSave(storage);
const duelSave = duel ? createDuelSave(storage) : null;
const canvas = document.querySelector('#world');
const ui = mountUI(document.querySelector('#app'),duel);
const audio = createAudio(togglePauseOnInterruption);
let liveControls = save.data.settings;
const input = createInput(ui.controls,togglePause,() => liveControls);
let index = 0, variant = '', loadedCourse = '', scene, track, race, previousState, frame;
let contextLost = false, loading = false, startedAt = 0, lastRender = null, debt = 0, lastHUD = -1;
let completed, posterSaved, initialVariants, lastCue, initialMastery, category, previousBest;
const aria = (el,key,value) => el.setAttribute(key,String(value));
const rendererModule = () => import('./render.js?v=la-copie-1');
const prepared = new Map();

function prepareCourse(i) {
  if (!prepared.has(i)) {
    const assets = Promise.all([stages[i].load(),rendererModule()]);
    prepared.set(i,assets);
    assets.catch(() => prepared.delete(i));
  }
  return prepared.get(i);
}

function select(next, layout = '') {
  if (loading || !variantOpen(next,layout,save.data)) return;
  index = next;
  variant = layout;
  paintMenu(ui,index,save.data,variant,duel);
  void prepareCourse(index);
}

function disposeScene() {
  scene?.dispose();
  scene = null;
  track = null;
  loadedCourse = '';
}

function applySettings() {
  const {settings} = save.data;
  liveControls = {...settings,steering:duelSave?.steering ?? settings.steering};
  if (canvas.dataset.graphics !== settings.graphics && scene) {
    canvas.dataset.graphics = settings.graphics;
    scene.setMode(settings.graphics);
    if (race) scene.draw(race,0);
  }
  ui.controls.dataset.mode = liveControls.steering;
  audio.configure({engineEnabled:settings.engine,master:settings.master,music:settings.music,effects:settings.effects});
}

function showMenu(keepError = false) {
  cancelAnimationFrame(frame);
  input.clear();
  audio.suspend();
  race = null;
  ui.menu.hidden = false;
  ui.pause.hidden = ui.hud.hidden = ui.controls.hidden = ui.paused.hidden = ui.results.hidden = true;
  ui.countdown.hidden = ui.arrival.hidden = canvas.hidden = true;
  if (!keepError) ui.error.hidden = true;
  document.body.classList.remove('racing');
  paintMenu(ui,index,save.data,variant,duel);
  ui.title.focus({preventScroll:true});
  window.scrollTo(0,0);
}

function audioUpdate() {
  const {player:p} = race;
  const marker = track.structures.find(([node]) =>
    Math.abs(track.gap(track.nodes[node],p.s)) < 6);
  if (race.state === 'RACE' && marker) {
    const [node] = marker;
    const pass = node + ':' + Math.round((p.s-track.nodes[node])/track.length);
    if (lastCue !== pass) {
      lastCue = pass;
      audio.courseCue(p.x/track.width,track.kind === 'city');
    }
  }
  audio.update({state:race.state,s:p.s,time:race.time,speed:p.speed,pressure:race.pressure,
    audioSector:duel ? track.acts.indexOf(actAt(track,p.s)) : Math.min(4,index+Number(wrap(p.s,track.length)>track.length*.63)),
    inTunnel:track.inside(p.s),playTaunts:false,cops:race.patrols,
    drifting:p.drift>.18,driftBlend:p.drift,boosting:p.boost,scraping:p.wall,
    hitSerial:race.hitSerial,revealSerial:race.patrolCount,result:race.result ? {won:!duel || race.result.outcome==='win'} : null});
}

async function startRace() {
  if (loading || contextLost) return;
  loading = true;
  ui.error.hidden = true;
  ui.start.disabled = ui.replay.disabled = true;
  ui.loadStatus.textContent = duel ? 'Ouverture de la route…' : 'Chargement du circuit…';
  const startLabel = ui.start.firstChild;
  const startText = startLabel.nodeValue;
  startLabel.nodeValue = 'Chargement ';
  cancelAnimationFrame(frame);
  input.clear();
  try {
    save.refresh();
    duelSave?.refresh();
    const data = save.data;
    const appearance = createAppearance(storage ?? null).data;
    const course = [index,variant,appearance.fld,appearance.cop,data.rims].join('/');
    if (loadedCourse !== course) {
      disposeScene();
      const [{default:config},{createScene}] = await prepareCourse(index);
      const layout = variants[index].find(v => v.id === variant);
      track = buildTrack(duel ? storyTrack() : configureVariant(config,layout));
      scene = createScene(canvas,track,appearance,data.rims);
      await scene.ready;
      if (contextLost || !scene) throw Error('Contexte WebGL interrompu');
      loadedCourse = course;
    }
    const {settings} = data;
    const tier = settings.difficulty === 'progressive' ? (duel ? 1 : data.tier) : Number(settings.difficulty);
    category = duel ? [STORY_RULESET,tier,settings.aggression,Math.round(settings.wake*10)].join('/') : timeCategory(index,variant,settings,tier);
    previousBest = duel ? duelSave.best(category) : data.times[category];
    initialMastery = data.mastery;
    race = createChampionshipRace(track,settings,tier);
    race.posterSeen = posterSaved = duel || data.posters[index];
    initialVariants = variants[index].filter(v => variantOpen(index,v.id,data)).map(v => v.id);
    completed = lastCue = null;
    window.scrollTo(0,0);
    document.body.classList.add('racing');
    canvas.hidden = false;
    canvas.dataset.graphics = settings.graphics;
    ui.menu.hidden = ui.results.hidden = ui.paused.hidden = ui.arrival.hidden = true;
    ui.pause.hidden = ui.hud.hidden = ui.controls.hidden = false;
    scene.reset();
    scene.setMode(settings.graphics);
    scene.draw(race,0);
    applySettings();
    resetFrame();
    paintRace(ui,race,livePlace(race));
    aria(ui.pause,'aria-label','Mettre en pause');
    if (!matchMedia('(pointer: coarse)').matches) ui.pause.focus({preventScroll:true});
    audio.reset();
    void audio.resume();
    if (document.hidden) togglePause();
    else frame = requestAnimationFrame(tick);
  } catch (error) {
    console.error(error);
    disposeScene();
    showMenu(true);
    ui.error.hidden = false;
    ui.errorMessage.textContent = 'Le moteur 3D n’a pas démarré. Réessayez ou ouvrez l’arcade.';
    startLabel.nodeValue = 'Réessayer ';
    return;
  } finally {
    loading = false;
    ui.loadStatus.textContent = '';
    if (ui.error.hidden) startLabel.nodeValue = startText === 'Réessayer ' ? (duel ? 'Fuir avec Mina ' : 'Prendre le départ ') : startText;
    ui.start.disabled = contextLost;
    ui.replay.disabled = false;
  }
}

function resetFrame() {
  startedAt = 0;
  lastRender = null;
  debt = 0;
  lastHUD = -1;
}

function tick(timestamp) {
  if (!race || race.state === 'PAUSE') return;
  const elapsed = startedAt ? Math.min((timestamp-startedAt)/1000,.22) : 0;
  startedAt = timestamp;
  debt += elapsed;
  const controls = input.read();
  const prior = race.state;
  while (debt+1e-10 >= STEP) {
    stepChampionship(race,STEP,controls);
    debt -= STEP;
  }
  if (race.newPoster && !posterSaved) {
    save.discover(index);
    posterSaved = true;
  }
  if (race.result && !completed) {
    if (duel) {
      duelSave.complete(category,race.result);
      completed = save.data;
    } else completed = save.complete(index,race.result,race.settings.difficulty,variant,category);
  }
  if (race.state === 'RESULTS') {
    finish();
    return;
  }
  const renderElapsed = lastRender === null ? 0 : timestamp-lastRender;
  if (lastRender === null || race.state !== prior || liveControls.fps !== 30 || renderElapsed >= 32) {
    scene.draw(race,Math.min(.22,renderElapsed/1000));
    lastRender = timestamp;
  }
  if (timestamp-lastHUD >= 55 || prior !== race.state || lastHUD < 0) {
    lastHUD = timestamp;
    const arriving = race.state === 'ARRIVAL';
    ui.controls.hidden = ui.hud.hidden = arriving;
    ui.arrival.hidden = !arriving;
    paintRace(ui,race,livePlace(race));
    audioUpdate();
  }
  frame = requestAnimationFrame(tick);
}

function finish() {
  ui.pause.hidden = ui.hud.hidden = ui.controls.hidden = ui.countdown.hidden = ui.arrival.hidden = true;
  ui.results.hidden = false;
  audioUpdate();
  setTimeout(() => { if (race?.state === 'RESULTS') audio.suspend(); },950);
  input.clear();
  paintResults(ui,race,index,completed,variant,initialVariants,initialMastery,previousBest);
  ui.results.focus({preventScroll:true});
}

function togglePause() {
  if (!race || ui.preferences.open) return;
  if (race.state === 'PAUSE') {
    race.state = previousState;
    const arriving = race.state === 'ARRIVAL';
    ui.hud.hidden = ui.controls.hidden = arriving;
    ui.paused.hidden = true;
    ui.arrival.hidden = !arriving;
    paintRace(ui,race,livePlace(race));
    aria(ui.pause,'aria-label','Mettre en pause');
    resetFrame();
    void audio.resume();
    frame = requestAnimationFrame(tick);
  } else if (['COUNTDOWN','RACE','ARRIVAL'].includes(race.state)) {
    previousState = race.state;
    race.state = 'PAUSE';
    cancelAnimationFrame(frame);
    input.clear();
    audio.suspend();
    ui.hud.hidden = ui.controls.hidden = ui.countdown.hidden = ui.arrival.hidden = true;
    ui.paused.hidden = false;
    aria(ui.pause,'aria-label','Reprendre la course');
    ui.paused.focus({preventScroll:true});
  }
}

function togglePauseOnInterruption() {
  if (['COUNTDOWN','RACE','ARRIVAL'].includes(race?.state)) togglePause();
}

for (const [i,button] of ui.stageButtons.entries()) button.onclick = () => select(i);
for (const [i,button] of ui.variantButtons.entries()) {
  button.onclick = () => select(index,variants[index][i-1]?.id ?? '');
}
ui.start.onclick = ui.replay.onclick = startRace;
ui.tryVariant.onclick = () => {
  select(index,ui.tryVariant.dataset.variant);
  void startRace();
};
ui.next.onclick = () => {
  select(index+1);
  void startRace();
};
ui.leave.onclick = ui.back.onclick = () => showMenu();
ui.pause.onclick = ui.resume.onclick = togglePause;
ui.sound.onclick = async () => {
  ui.sound.disabled = true;
  try {
    const enabled = await audio.toggle();
    if (document.hidden || race?.state === 'PAUSE' || race?.state === 'RESULTS') audio.suspend();
    aria(ui.sound,'aria-pressed',enabled);
    ui.sound.textContent = enabled ? 'SON ON' : 'SON OFF';
  } finally {
    ui.sound.disabled = false;
  }
};
ui.settings.onclick = () => {
  if (race && race.state !== 'PAUSE') togglePause();
  paintSettings(ui,save.data,scene?.stats,duelSave);
  ui.preferences.showModal();
};
for (const [id, key, read] of [
  ['laps','laps',el => Number(el.value)],
  ['difficulty','difficulty',el => el.value],
  ['aggression','aggression',el => Number(el.value)],
  ['slipstream','wake',el => Number(el.value)],
  ['graphics','graphics',el => el.value],
  ['fps','fps',el => Number(el.value)],
  ['master','master',el => Number(el.value)],
  ['music','music',el => Number(el.value)],
  ['effects','effects',el => Number(el.value)],
  ['training','training',el => el.checked],
  ['engine','engine',el => el.checked],
  ['steering','steering',el => el.value],
  ['sensitivity','sensitivity',el => Number(el.value)]
]) {
  ui[id].oninput = () => {
    if (duelSave && key==='steering') {
      input.clear();
      duelSave.setSteering(read(ui[id]));
    } else save.update({[key]:read(ui[id])});
    applySettings();
    paintMenu(ui,index,save.data,variant,duel);
    paintSettings(ui,save.data,scene?.stats,duelSave);
  };
}
function suspendForBackground() {
  if (race && ['COUNTDOWN','RACE','ARRIVAL'].includes(race.state)) togglePause();
  else audio.suspend();
}
document.addEventListener('visibilitychange',() => {
  if (document.hidden) suspendForBackground();
});
window.addEventListener('pagehide',suspendForBackground);
window.addEventListener('storage',event => {
  if (event.key !== SAVE_KEY && !(duel && event.key===DUEL_SAVE_KEY)) return;
  save.refresh();
  duelSave?.refresh();
  paintMenu(ui,index,save.data,variant,duel);
  if (ui.preferences.open) paintSettings(ui,save.data,scene?.stats,duelSave);
  applySettings();
});
window.addEventListener('resize',() => {
  if (scene && race && ['PAUSE','RESULTS'].includes(race.state)) scene.draw(race,0);
});
canvas.addEventListener('webglcontextlost',event => {
  event.preventDefault();
  contextLost = true;
  disposeScene();
  showMenu(true);
  ui.error.hidden = false;
  ui.errorMessage.textContent = 'Le navigateur récupère le moteur 3D.';
  ui.start.disabled = true;
});
canvas.addEventListener('webglcontextrestored',() => {
  contextLost = false;
  ui.start.disabled = loading;
  ui.errorMessage.textContent = 'Le moteur 3D est disponible. Relancez la course.';
});
void prepareCourse(0);
paintMenu(ui,index,save.data,variant,duel);
applySettings();
