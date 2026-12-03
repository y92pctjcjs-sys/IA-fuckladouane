import {actAt} from './story.js';
import {stages} from './catalog.js';
import {variantHint, variantOpen, variants} from './variants.js';
import {skillLevels} from './pilots.js?v=la-copie-1';

export const clockText = seconds => {
  const centis = Math.floor(Math.max(0,seconds)*100);
  return Math.floor(centis/6000) + ':' + String(Math.floor(centis/100)%60).padStart(2,'0') +
    '.' + String(centis%100).padStart(2,'0');
};
const decimal = number => number.toFixed(2).replace('.',',');
const option = (id, label) => '<option value="' + id + '">' + label + '</option>';

export function mountUI(root, duel = false) {
  const garage = './course/garage.html?v=duel-89-1&retour=' + (duel ? 'duel' : 'championnat');
  root.innerHTML = `
    <header class="top">
      <a class="wordmark" href="./index.html" aria-label="Retour au Bureau FLD">fld<sup>®</sup></a>
      <nav aria-label="Commandes de course">
        <button id="sound" type="button" aria-pressed="false">SON OFF</button>
        <button id="settings" type="button">RÉGLAGES</button>
        <button id="pause" type="button" aria-label="Mettre en pause" hidden>Ⅱ</button>
      </nav>
    </header>
    <main>
      <section id="menu" class="pit" aria-labelledby="title">
        <div class="pit-copy">
          <h1 id="title" tabindex="-1">${duel ? 'DUEL <em>89</em>' : 'Championnat<br><em>Swagistan</em>'}</h1>
          <div class="selection"><h2 id="trackTitle" ${duel ? 'hidden' : ''}></h2><p id="trackCue"></p></div>
          <button class="primary" id="start" type="button">${duel ? 'Fuir avec Mina ' : 'Prendre le départ <span aria-hidden="true">↗︎</span>'}</button>
          <p id="setup"></p>
          <nav class="pit-links" aria-label="Autres courses et garage">
            <a class="pit-garage" href="${garage}">Garage</a>
            <a class="pit-garage" href="${duel ? './championnat.html' : './championnat.html?mode=duel'}">${duel ? 'Championnat' : 'Duel 89'}</a>
          </nav>
          <p id="loadStatus" role="status"></p>
          <div id="error" hidden><p id="errorMessage" role="status"></p><a href="./index.html?bureau=arcade#main">Ouvrir l’arcade 2D</a></div>
        </div>
        <div class="pit-route" ${duel ? 'hidden' : ''}>
          <div class="stages" aria-label="Circuits">
            ${stages.map(({title},i) => `<button data-index="${i}" type="button"><span class="index">0${i+1}</span><b>${title}</b><small></small></button>`).join('')}
          </div>
          <fieldset id="variantPanel">
            <legend>Variantes</legend>
            ${[0,1,2].map(i => `<button data-layout="${i}" type="button"><b></b><small></small></button>`).join('')}
          </fieldset>
          <p id="posterStatus" class="poster-status" hidden>Pancarte FLD repérée</p>
        </div>
      </section>
      <section id="hud" aria-label="Tableau de bord" hidden>
        <div class="splits"><strong id="place"></strong><span id="lap"></span><time id="clock">0:00.00</time></div>
        <div class="speed"><strong id="speed">0</strong><span>KM/H</span></div>
        <div class="telemetry">
          <label for="nitro">NITRO</label><meter id="nitro" min="0" max="100" value="100"></meter>
          <label for="health">ÉTAT</label><meter id="health" min="0" max="100" value="100"></meter>
        </div>
        <div class="chips">
          <span id="rivalGap" hidden></span><span id="wake" hidden>SILLAGE</span><span id="patrol" hidden></span><span id="penalty" hidden></span>
        </div>
        <p id="notice" role="status"></p><p id="coach"></p><p id="radio" role="status" hidden></p>
      </section>
      <p class="countdown" id="countdown" aria-live="polite" hidden></p>
      <p class="arrival" id="arrival" hidden>Frontière franchie</p>
      <section id="paused" class="overlay-panel" tabindex="-1" hidden>
        <h2>En pause</h2>
        <button class="primary" id="resume" type="button">Reprendre <span aria-hidden="true">↗︎</span></button>
        <button class="secondary" id="leave" type="button">${duel ? 'Quitter le duel' : 'Retour au championnat'}</button>
        <a class="secondary bureau-link" href="./index.html">Retour au Bureau</a>
      </section>
      <section id="results" class="overlay-panel results" tabindex="-1" aria-labelledby="finishTitle" hidden>
        <div class="result-title"><strong id="finishPlace"></strong><div><h2 id="finishTitle"></h2><p id="finishTown"></p></div></div>
        <div class="result-action">
          <button class="primary" id="replay" type="button">Rejouer</button>
          <button class="secondary" id="next" type="button" hidden>Prochain circuit <span aria-hidden="true">↗︎</span></button>
          <button class="secondary" id="tryVariant" type="button" hidden>Essayer la variante</button>
          <button class="secondary" id="back" type="button">${duel ? 'Retour au duel' : 'Championnat'}</button>
          <a class="secondary bureau-link" href="./index.html">Retour au Bureau</a>
        </div>
        <div class="stats" id="stats"></div>
        <p id="tip"></p>
        <p id="variantReward" hidden></p>
        <a class="pit-garage" id="masteryReward" href="./course/garage.html?v=motor-club-3&retour=championnat" hidden>Jantes Circuit 89 débloquées · Voir au garage</a>
        <p id="timeRecord" hidden></p>
        <details ${duel ? 'hidden' : ''}><summary>Repères de freinage et contacts</summary><div id="report"></div></details>
      </section>
    </main>
    <div id="controls" data-mode="analog" aria-label="Commandes tactiles" hidden>
      <div class="direction">
        <div data-steering-pad role="group" aria-label="Glissez à gauche ou à droite"><i></i><span>←&nbsp;&nbsp;→</span></div>
        <div class="arrows" ${duel ? 'data-steering-arrows' : ''}><button data-control="left" aria-label="Tourner à gauche">←</button><button data-control="right" aria-label="Tourner à droite">→</button></div>
      </div>
      <div class="pedals"><button data-control="brake">FREIN</button><button data-control="drift">DRIFT</button><button data-control="nitro">NITRO</button></div>
    </div>
    <dialog id="preferences" aria-labelledby="preferencesTitle">
      <form method="dialog">
        <header><h2 id="preferencesTitle">Réglages</h2><button class="secondary" aria-label="Fermer les réglages">Fermer</button></header>
        <label ${duel ? 'hidden' : ''}>Tours <select id="laps">${[2,3,4].map(n => option(n,n)).join('')}</select></label>
        <label>${duel ? 'Rival' : 'Pilotes'} <select id="difficulty">
          ${option('progressive',duel ? 'Standard' : 'Progressif')}${skillLevels.map(({name},i) => option(i,name)).join('')}
        </select></label>
        <p class="hint" id="progressHint"></p>
        <label>Agressivité <span><input id="aggression" type="range" min="0" max="100" step="1"><output id="aggressionValue"></output></span></label>
        <label>Sillage <span><input id="slipstream" type="range" min="0" max="2" step=".1"><output id="slipstreamValue"></output></span></label>
        <label>Entraînement <input id="training" type="checkbox"></label>
        <p class="hint">Les règles s’appliquent au départ suivant. Entraînement sans dégâts ni pénalités.</p>
        <label>Graphismes <select id="graphics">${option('pixel','Pixel arcade')}${option('adaptive','Adaptatif')}${option('hd','Haute définition')}</select></label>
        <label>Cadence <select id="fps">${option(60,'Native')}${option(30,'30 i/s')}</select></label>
        <label>Volume général <input id="master" type="range" min="0" max="1" step=".01"></label>
        <label>Musique <input id="music" type="range" min="0" max="1" step=".01"></label>
        <label>Effets <input id="effects" type="range" min="0" max="1" step=".01"></label>
        <label>Moteur sonore <input id="engine" type="checkbox"></label>
        <label>Direction tactile <select id="steering">${option('analog','Zone analogique')}${option('buttons','Deux boutons')}</select></label>
        <label>Sensibilité <input id="sensitivity" type="range" min=".6" max="1.5" step=".05"></label>
        <p class="hint">Sur clavier, utilisez les flèches pour braquer et freiner, Espace pour drifter, Maj pour le nitro et P pour la pause.</p>
        <p class="hint" id="renderStats" hidden></p>
      </form>
    </dialog>`;
  const refs = Object.fromEntries([...root.querySelectorAll('[id]')].map(element => [element.id,element]));
  refs.stageButtons = [...root.querySelectorAll('[data-index]')];
  refs.variantButtons = [...root.querySelectorAll('[data-layout]')];
  return refs;
}

export function paintMenu(ui, index, data, selected = '', duel = false) {
  if (duel) {
    ui.trackCue.textContent = 'Le frère de Mina a disparu au poste 89. Elle a volé le registre du Bureau. Faites passer la copie au relais FLD avant que la douane vous rattrape.';
    ui.setup.textContent = data.settings.training ? 'Entraînement' : 'La copie · 4 actes';
    return;
  }
  const options = [{id:'',name:'Circuit de base',cue:stages[index].cue},...variants[index]];
  const layout = options.find(option => option.id === selected);
  ui.trackTitle.textContent = stages[index].title;
  ui.trackCue.textContent = layout.cue;
  ui.posterStatus.hidden = index !== 0 && !data.posters[index];
  ui.posterStatus.textContent = data.posters[index] ? 'Pancarte FLD repérée' :
    'Jantes Circuit 89 · Repérez la pancarte et terminez le circuit de base sans pénalité.';
  for (const [i,option] of options.entries()) {
    const button = ui.variantButtons[i];
    const record = data.variants[option.id];
    const open = variantOpen(index,option.id,data);
    button.disabled = !open;
    button.setAttribute('aria-pressed',String(option.id === selected));
    button.querySelector('b').textContent = option.name;
    button.querySelector('small').textContent = open
      ? record?.place ? 'Record · P' + record.place : record?.finished ? 'Terminé' : option.id === selected ? 'Sélectionné' : 'Ouvert'
      : variantHint(index,i-1,data);
  }
  const {settings, tier} = data;
  const name = skillLevels[settings.difficulty === 'progressive' ? tier : Number(settings.difficulty)].name;
  ui.setup.textContent = settings.laps + ' tours · ' + (settings.training ? 'Entraînement · ' : '') + name;
  for (const [i,button] of ui.stageButtons.entries()) {
    button.disabled = i > data.unlocked;
    button.setAttribute('aria-pressed',String(i === index));
    button.querySelector('small').textContent = i > data.unlocked ? 'Verrouillé' : data.places[i]
      ? 'Record · P' + data.places[i] : i === index ? 'Sélectionné' : 'Ouvert';
  }
}

export function paintSettings(ui, data, stats, duelSave = null) {
  const prefs = data.settings;
  for (const key of ['laps','difficulty','aggression','graphics','fps','master','music','effects','steering','sensitivity']) ui[key].value = prefs[key];
  if (duelSave) ui.steering.value = duelSave.steering;
  ui.progressHint.hidden = Boolean(duelSave);
  ui.slipstream.value = prefs.wake;
  ui.training.checked = prefs.training;
  ui.engine.checked = prefs.engine;
  ui.aggressionValue.value = String(prefs.aggression);
  ui.slipstreamValue.value = prefs.wake.toFixed(1).replace('.',',') + '×';
  ui.progressHint.textContent = 'Progressif · ' + skillLevels[data.tier].name +
    ' · ' + data.streak + '/2 podiums propres et réguliers. Sur deux tours, le rythme est comparé après les 160 premiers mètres.';
  ui.renderStats.hidden = !stats;
  if (stats) ui.renderStats.textContent = stats.width + ' × ' + stats.height + ' px 3D' + (stats.fps ? ' · ' + Math.round(stats.fps) + ' i/s mesurées' : '');
}


function drivingCue(race) {
  if (race.state !== 'RACE' || race.lap !== 1) return '';
  const {player, track} = race;
  if (race.time < 5) return race.duel ? 'Direction à gauche · Frein et nitro à droite' :
    'Accélération automatique · Direction à gauche · Frein à droite';
  const bend = track.bends.find(({entry,exit}) =>
    track.gap(entry,player.s) < 105 && track.gap(exit,player.s) > -50);
  if (!bend) return player.draft > .22 ? 'Sillage · Sortez avant la portière' : '';
  const entry = track.gap(bend.entry,player.s);
  const exit = track.gap(bend.exit,player.s);
  const pace = track.guideAt(player.s).pace;
  if (entry > 0) return player.braking ? 'Freinage en ligne' : entry <= 54 ? 'Freinez en ligne' : 'Repère 100 m · Préparez le freinage';
  if (exit <= 30 && Math.abs(player.steer) < .20 && !player.braking) return 'Voiture droite · Nitro en sortie';
  if (exit <= 30) return 'Redressez la voiture en sortie';
  if (player.speed > pace + 5 && Math.abs(player.steer) > .3) return 'Sous-virage · Ralentissez';
  if (player.drift > .25) return 'Drift · Relâchez avant de redresser';
  if (player.speed > 19 && player.speed <= pace && Math.abs(player.steer) > .21) return 'Virage serré · Drift si la voie est libre';
  return '';
}

export function paintRace(ui, race, place) {
  ui.place.textContent = race.duel ? (place === 1 ? 'EN TÊTE' : 'POURSUITE') : 'P' + place + ' / ' + race.pack.length;
  ui.rivalGap.hidden = !race.duel || race.state === 'COUNTDOWN';
  if (!ui.rivalGap.hidden) {
    const gap = Math.round(race.opponents[0].s-race.player.s);
    ui.rivalGap.textContent = gap === 0 ? 'MINA · CÔTE À CÔTE' : 'MINA · ' + Math.abs(gap) + ' M ' + (gap > 0 ? 'DEVANT' : 'DERRIÈRE');
  }
  const act = race.track.acts && actAt(race.track,race.player.s);
  ui.lap.textContent = act ? (race.track.acts.indexOf(act)+1) + '/4 · ' + act.title : 'TOUR ' + race.lap + ' / ' + race.settings.laps;
  if (act) {
    const airing = race.state === 'RACE' && race.player.s < race.track.nodes[act.node]+240;
    ui.radio.hidden = !airing;
    if (airing && ui.radio.textContent !== act.line) ui.radio.textContent = act.line;
  }
  ui.clock.textContent = clockText(race.time);
  ui.speed.textContent = Math.round(race.player.speed*3.6);
  ui.nitro.value = race.player.nitro;
  ui.health.value = race.player.health;
  ui.wake.hidden = race.player.draft < .13;
  ui.penalty.hidden = race.penalties === 0;
  ui.penalty.textContent = '+' + race.penalties + ' s';
  ui.patrol.hidden = !race.patrol;
  if (race.patrol) {
    const gap = Math.max(0,Math.round(race.player.s - race.patrol.s));
    const offset = race.patrol.x - race.player.x;
    const side = Math.abs(offset) < 1.5 ? 'DERRIÈRE' : offset < 0 ? 'GAUCHE' : 'DROITE';
    ui.patrol.textContent = 'DOUANE · ' + side + ' · ' + gap + ' M';
    ui.patrol.classList.toggle('close',race.duel && gap < 18);
  }
  const notice = race.duel && race.capture > .2 && !race.settings.training ? 'INTERCEPTION · DÉGAGEZ-VOUS' :
    race.time < race.noticeUntil ? race.notice : '';
  if (ui.notice.textContent !== notice) ui.notice.textContent = notice;
  const cue = notice || !ui.radio.hidden ? '' : drivingCue(race);
  if (ui.coach.textContent !== cue) ui.coach.textContent = cue;
  ui.countdown.hidden = race.state !== 'COUNTDOWN';
  if (!ui.countdown.hidden) {
    const number = String(Math.max(1,Math.ceil(race.countdown)));
    if (ui.countdown.textContent !== number) ui.countdown.textContent = number;
  }
}

export function paintResults(ui, race, index, data, selected, initialVariants, initialMastery, previousBest) {
  const r = race.result;
  if (race.duel) {
    ui.finishPlace.hidden = true;
    ui.finishTitle.textContent = r.caught ? 'INTERCEPTÉ' : r.outcome === 'win' ? 'COPIE TRANSMISE' : 'MINA EST PASSÉE';
    ui.finishTown.textContent = r.caught
      ? (r.delivered ? 'La douane t’arrête. Le relais diffuse déjà les noms.' : 'La douane t’arrête. Le signal de Mina se coupe. La copie n’est pas arrivée au relais.')
      : r.outcome === 'win' ? 'Le premier nom à l’antenne est celui de son frère.' : 'Mina a transmis le registre. À la radio, elle prononce le nom de son frère.';
    ui.tip.textContent = r.tip;
    ui.timeRecord.hidden = r.training || r.caught;
    if (!ui.timeRecord.hidden) ui.timeRecord.textContent = r.corrected < (previousBest ?? Infinity)
      ? 'Meilleur temps · ' + clockText(r.corrected) : 'Record · ' + clockText(previousBest);
    ui.stats.innerHTML = '<dl><div><dt>' + (r.caught ? 'Temps avant interception' : 'Votre temps') +
      '</dt><dd>' + clockText(r.corrected ?? r.time) + '</dd></div><div><dt>Contacts</dt><dd>' +
      r.contacts.length + '</dd></div></dl>';
    return;
  }
  ui.finishPlace.textContent = 'P' + r.position;
  ui.masteryReward.hidden = initialMastery || !data.mastery;
  ui.timeRecord.hidden = r.training;
  ui.timeRecord.textContent = r.corrected < (previousBest ?? Infinity)
    ? 'Record pour ce règlement · ' + clockText(r.corrected)
    : 'Votre record pour ce règlement · ' + clockText(previousBest);
  ui.finishTitle.textContent = stages[index].title;
  const current = variants[index].find(v => v.id === selected);
  const added = variants[index].filter(v => variantOpen(index,v.id,data) && !initialVariants.includes(v.id));
  const unlocked = !current && index+1 < stages.length && data.unlocked >= index+1;
  ui.variantReward.hidden = !race.newPoster && added.length === 0;
  ui.variantReward.textContent = [
    race.newPoster ? 'Pancarte FLD enregistrée.' : '',
    ...added.map(v => 'Nouvelle variante · ' + v.name)
  ].filter(Boolean).join(' ');
  ui.tryVariant.hidden = !added.length;
  if (added.length) {
    ui.tryVariant.dataset.variant = added[0].id;
    ui.tryVariant.textContent = 'Essayer ' + added[0].name;
  }
  ui.finishTown.textContent = current?.name ?? (unlocked ? stages[index+1].title + ' ouvert' : 'Course terminée');
  ui.next.hidden = !unlocked;
  ui.tip.textContent = r.tip;
  ui.stats.innerHTML = `
    <dl><div><dt>Chrono corrigé</dt><dd>${clockText(r.corrected)}</dd></div>
      <div><dt>Meilleur tour</dt><dd>${clockText(r.best)}</dd></div>
      <div><dt>Écart lancé</dt><dd>${r.spread === null ? '1 tour lancé' : decimal(r.spread) + ' s'}</dd></div>
      <div><dt>Contacts</dt><dd>${r.contacts.length}</dd></div>
      <div><dt>Pénalités</dt><dd>${r.training ? 'Entraînement' : '+' + r.penalties + ' s'}</dd></div></dl>
    <ol aria-label="Temps par tour">${r.times.map((time,i) => '<li><span>TOUR ' + (i+1) + '</span><b>' + clockText(time) + '</b></li>').join('')}</ol>`;
  const checkpoints = r.brakes.map(b => '<li>T' + b.lap + ' · virage ' + b.turn + ' · ' +
    (b.metres < 0 ? Math.abs(b.metres) + ' m après l’entrée' : b.metres + ' m avant l’entrée') + '</li>');
  const contacts = r.contacts.map(c => '<li>T' + c.lap + ' · ' + clockText(c.time) + ' · ' + c.kind +
    (c.penalty ? ' · +' + c.penalty + ' s' : '') + '</li>');
  ui.report.innerHTML = '<h3>Premiers freinages</h3>' + (checkpoints.length ? '<ul>' + checkpoints.join('') + '</ul>' :
    '<p>Aucun freinage détecté près des repères.</p>') + '<h3>Contacts</h3>' +
    (contacts.length ? '<ul>' + contacts.join('') + '</ul>' : '<p>Aucun contact.</p>');
  ui.report.parentElement.open = false;
}
