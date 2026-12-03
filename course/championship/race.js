import {actAt} from './story.js';
import {PLAYER_ID,RIVAL_ID} from './duel.js?v=la-copie-1';
import {clamp} from './track.js?v=la-copie-1';
import {draft, drivePilot, skillLevels} from './pilots.js?v=la-copie-1';

export const STEP = 1 / 90;
export const PATROL_INTERVAL = 500;
const idle = {steer:0, brake:false, drift:false, nitro:false};
const rowGap = 8.5;
const collisionWidth = 1.87;
const collisionLength = 3.95;

export function createChampionshipRace(track, settings, tier) {
  const duel = track.duel === true;
  const grid = Array.from({length:10}, (_, id) => {
    const preferred = id % 2 ? 1 : -1;
    return {id, s:-9 - Math.floor(id / 2) * rowGap - (id % 2) * 3.5,
      x:preferred * Math.min(2.5, track.width * .4), speed:0, preferred,
      temperament:((id * 17) % 9 - 4) * .52, passLane:null, cooldown:id * .027, commitUntil:0,
      aim:0, steer:0, braking:false, finish:null};
  });
  const player = grid[PLAYER_ID];
  const rival = grid[RIVAL_ID];
  if (duel) {
    player.s = track.nodes[1]-12;
    rival.s = player.s+4;
  }
  const pack = duel ? [player,rival] : grid;
  const patrols = Array.from({length:duel ? 1 : 2}, () => ({s:0,x:0,speed:0,active:false,steer:0,retiring:false}));
  if (duel) Object.assign(patrols[0],{s:player.s-25,x:0,active:true});
  Object.assign(player, {vx:0, health:100, nitro:100, boostLock:false, boost:false, drift:0, draft:0, wall:false});
  const standardSkill = skillLevels[tier];
  const pursuitPace = track.open ? [1.04,1.10,1.025][tier] : 1;
  const pursuitCruise = track.open ? [2,6,1][tier] : 0;
  const skill = duel ? {...standardSkill,pace:standardSkill.pace*1.17*pursuitPace,
    cruise:standardSkill.cruise+[3,7,5][tier]+pursuitCruise} : standardSkill;
  return {track, duel, settings:{...settings,laps:track.open ? 1 : settings.laps}, skill, state:'COUNTDOWN', countdown:duel ? 2 : 3,
    player, pack, opponents:pack.filter(car => car !== player), time:0, result:null, cinematic:0,
    lap:1, nextLine:track.finishDistance, lapStart:0, times:[], splitStarts:[], matchedSplits:[], brakes:[], contacts:[], contactPairs:new Set(),
    penalties:0, patrols, patrol:duel ? patrols[0] : null, nextPatrol:PATROL_INTERVAL, patrolCount:0, capture:0,
    notice:'', noticeUntil:0, hadBrake:false, hitSerial:0, pressure:0, posterSeen:false, newPoster:false};
}

function flash(race, message, duration = 2.5) {
  race.notice = message;
  race.noticeUntil = race.time + duration;
}

function contact(race, kind, severity) {
  const count = race.contacts.length + 1;
  const penalty = race.duel || race.settings.training ? 0 : kind === 'Coup de portière' ? 2 : kind === 'Choc à l’avant' ? 1 : 0;
  race.contacts.push({kind, lap:race.lap, time:race.time, penalty});
  race.penalties += penalty;
  if (!race.settings.training) {
    race.player.health = Math.max(0, race.player.health - severity);
    race.player.speed *= kind === 'Choc reçu à l’arrière' ? .94 : kind === 'Mur' ? .55 : .81;
  } else {
    race.player.speed *= .94;
  }
  race.hitSerial = count;
  flash(race, penalty ? kind + ' · +' + penalty + ' s' : kind);
}

function checkContact(race, car) {
  const {player, track} = race;
  const gap = track.gap(car.s,player.s);
  const offset = player.x - car.x;
  const touching = Math.abs(gap) < collisionLength && Math.abs(offset) < collisionWidth;
  if (!touching) {
    race.contactPairs.delete(car);
    return;
  }
  if (race.contactPairs.has(car)) return;
  race.contactPairs.add(car);
  const side = Math.abs(offset) > 1.35 && Math.abs(gap) < 3.5;
  const playerMovedIn = Math.sign(player.vx) === -Math.sign(offset) && Math.abs(player.vx) > 1.5;
  if (side) {
    contact(race, playerMovedIn ? 'Coup de portière' : 'Contact latéral reçu', 9);
  } else if (gap < 0 && car.speed - player.speed > 1 && !playerMovedIn) {
    contact(race, 'Choc reçu à l’arrière', 6);
  } else if (gap >= 0 && player.speed - car.speed > 1.4) {
    contact(race, 'Choc à l’avant', 12);
    car.speed = Math.max(car.speed, player.speed * .72);
  } else {
    contact(race, playerMovedIn ? 'Coup de portière' : 'Contact latéral reçu', 8);
  }
  player.vx += Math.sign(offset || player.x || 1) * 2.1;
}

function drivePlayer(race, input, dt) {
  const {player:p, track} = race;
  const guide = track.guideAt(p.s);
  const pace = track.guideAt(p.s + p.speed * .45).pace;
  if (!input.nitro) p.boostLock = false;
  const steering = clamp(input.steer, -1, 1);
  p.steer += (steering - p.steer) * Math.min(1, dt * (race.duel ? 11.5 : 10));
  const drifting = input.drift && !input.brake && Math.abs(p.steer) > .21 && p.speed > 19;
  p.drift += (Number(drifting) - p.drift) * dt * 7;
  p.draft = draft(p, race.pack, track) * race.settings.wake;
  p.boost = Boolean(input.nitro && !input.brake && !p.boostLock && p.nitro > .5);
  p.braking = input.brake;
  const top = 60 + p.draft * 9 + (p.boost ? 15 : 0) - (100 - p.health) * .17;
  const cornerDrag = Math.max(0, p.speed - pace - 2) * (.44 + .65 * p.drift) * (2 - track.grip);
  const gas = (p.boost ? 19 : 12.6) * (.74 + p.health * .0026);
  const grade = track.sample(p.s).pitch;
  p.speed += (clamp(top - p.speed, -10, gas) - cornerDrag - grade * 8 - (input.brake ? 30 * track.grip : 0)) * dt;
  p.speed = Math.max(0, p.speed);
  p.nitro = clamp(p.nitro + dt * (p.boost ? -23 : 5 + p.drift * 9 + p.draft * 5), 0, 100);
  if (p.nitro <= .5 && p.boost) p.boostLock = true;

  const understeer = 1 + clamp((p.speed - pace - 2) / 18, 0, 1.5) * .8;
  const assist = race.duel ? (p.drift > .24 ? .82 : .61) : 1;
  const inertia = assist * guide.curve * p.speed ** 2 * (.26 + .20 * p.drift) * understeer / track.grip;
  const target = p.steer * (9 + p.drift * 2.9) * (race.duel ? 1 - .18*clamp((p.speed-32)/30,0,1) : 1) * Math.min(1, p.speed / 15) * track.grip;
  p.vx += ((target - p.vx) * (5.8 + (race.duel ? 1 : 0) - p.drift * 2) + inertia) * dt;
  p.x += p.vx * dt;
  const edge = track.width - 1;
  if (Math.abs(p.x) >= edge) {
    const sign = Math.sign(p.x);
    if (!p.wall && (Math.abs(p.vx) > 1 || p.speed > 26)) contact(race, 'Mur', 5);
    p.wall = true;
    p.x = edge * sign;
    p.vx = -sign * Math.max(.45, Math.abs(p.vx) * .24);
    p.speed = Math.max(0, p.speed - dt * (p.speed > 23 ? 19 : 6));
  } else if (Math.abs(p.x) < edge - .35) p.wall = false;

  if (input.brake && !race.hadBrake && p.speed > 19) {
    const index = track.bends.findIndex(b => {
      const delta = track.gap(b.entry,p.s);
      return delta >= -28 && delta <= 160;
    });
    if (index >= 0 && !race.brakes.some(b => b.lap === race.lap && b.turn === index + 1)) {
      race.brakes.push({lap:race.lap, turn:index + 1, metres:Math.round(track.gap(track.bends[index].entry,p.s))});
    }
  }
  race.hadBrake = input.brake;
  p.s += p.speed * dt;
}

function updateDuelPatrol(race,dt) {
  const {player, track, patrol, opponents:[rival]} = race;
  const target = rival.s < player.s - 2 ? rival : player;
  const gap = target.s - patrol.s;
  const pace = track.guideAt(patrol.s + 14).pace;
  // Police look for a slow car at the back. A car that keeps its pace has room to escape.
  const closing = clamp((gap - 8) * .32,0,10) + (target.speed < 14 ? 8 : 0);
  const desired = Math.min(pace + 6,70,target.speed + closing + (track.acts ? actAt(track,player.s).pressure : 0));
  patrol.speed += clamp(desired-patrol.speed,-23*dt,11*dt);
  const shift = clamp((target.x-patrol.x)*1.35,-3,3);
  patrol.x += shift*dt;
  patrol.steer = shift/9;
  patrol.s = Math.min(target.s-3.1,patrol.s+patrol.speed*dt);

  const distance = player.s - patrol.s;
  race.pressure = Math.round(100*clamp(1-(distance-3)/46,0,1));
  if (distance < 7 && Math.abs(player.x-patrol.x) < 1.75 && player.speed < 14) {
    race.capture += dt;
  } else {
    race.capture = Math.max(0,race.capture-dt*2);
  }
  if (distance < 4) checkContact(race,patrol);
  else race.contactPairs.delete(patrol);
}

function updatePatrol(race, dt) {
  const {player:p, patrols, track} = race;
  if (p.s >= race.nextPatrol) {
    for (const active of patrols) active.retiring = active.active;
    const patrol = patrols[race.patrolCount % patrols.length];
    race.nextPatrol += PATROL_INTERVAL;
    race.patrolCount++;
    patrol.active = true;
    patrol.retiring = false;
    const ingress = track.nodes[track.chase[(race.patrolCount - 1) % track.chase.length]];
    const gap = 95 + Math.round(12 * Math.cos(ingress / 83));
    patrol.s = p.s - gap;
    // Spawn in the opposing lane or leave extra distance when a grid car is there.
    patrol.x = (p.x > 0 ? -1 : 1) * (track.width - 2);
    for (let shift = 0; shift < 3; shift++) {
      if (!race.pack.some(car => Math.abs(track.gap(car.s,patrol.s)) < 9 && Math.abs(car.x - patrol.x) < 3)) break;
      patrol.s -= 17;
    }
    patrol.speed = Math.max(27, p.speed - 3);
    race.contactPairs.delete(patrol);
    flash(race, 'Douane derrière · ' + (race.nextPatrol - PATROL_INTERVAL) + ' m');
  }
  race.patrol = null;
  race.pressure = 0;
  for (const patrol of patrols) {
    if (!patrol.active) continue;
    const gap = p.s - patrol.s;
    if (patrol.retiring && gap > 70) {
      patrol.active = false;
      race.contactPairs.delete(patrol);
      continue;
    }
    const pace = track.guideAt(patrol.s + 12).pace;
    const limit = pace > 57 ? 81 : pace + 5;
    const wanted = patrol.retiring ? p.speed - 18 : p.speed + (gap - 13) * .34;
    const aimSpeed = clamp(wanted, 0, limit);
    patrol.speed += clamp(aimSpeed - patrol.speed, -30 * dt, 14 * dt);
    const shift = patrol.retiring ? Math.sign(patrol.x || 1) * (track.width - 1.9) : p.x;
    const move = clamp((shift - patrol.x) * 1.9, -3.2, 3.2);
    patrol.x += move * dt;
    patrol.steer = move / 9;
    patrol.s = Math.min(p.s - 2.8, patrol.s + patrol.speed * dt);
    if (!race.patrol || patrol.s > race.patrol.s) race.patrol = patrol;
    race.pressure = Math.max(race.pressure, Math.round(clamp(1 - (gap - 3) / 100, 0, 1) * 100));
    checkContact(race, patrol);
  }
}

function checkPoster(race) {
  const {track, player} = race;
  const poster = track.poster;
  if (!poster || race.posterSeen || player.speed > 39 || player.x * poster.side < track.width * .47) return;
  const distance = track.gap(poster.s,player.s);
  if (distance < -9 || distance > 18) return;
  race.posterSeen = race.newPoster = true;
  flash(race,'Pancarte FLD repérée · ' + poster.label,3.8);
}

function updateOpponents(race, dt, previousTime) {
  const finish = race.track.finishDistance * race.settings.laps;
  for (const car of race.opponents) {
    const before = car.s;
    drivePilot(car, race, dt);
    if (car.finish === null && car.s >= finish) {
      car.finish = previousTime + dt * (finish - before) / (car.s - before);
    }
  }
}

export function livePlace(race) {
  return 1 + race.opponents.filter(car => car.s > race.player.s).length;
}

function interceptDuel(race) {
  race.result = {time:race.time, caught:true, outcome:'caught', delivered:race.opponents[0].finish!==null, contacts:[...race.contacts],
    training:false, tip:'Relâchez le frein et dégagez-vous quand la douane se rapproche.'};
  race.state = 'RESULTS';
}

function finishRace(race, time) {
  const {times, contacts, brakes, penalties} = race;
  const corrected = time + penalties;
  // Apply the timing penalty against actual crossings using the same fixed-step pilots.
  const standings = {...race, pack:race.opponents.map(car => ({...car})), time:race.time};
  standings.opponents = standings.pack;
  while (standings.time < corrected && standings.pack.some(car => car.finish === null)) {
    const dt = Math.min(STEP, corrected - standings.time);
    updateOpponents(standings, dt, standings.time);
    standings.time += dt;
  }
  const position = 1 + standings.pack.filter(car => car.finish !== null && car.finish < corrected).length;
  const flying = times.slice(1);
  const spread = flying.length >= 2 ? Math.max(...flying) - Math.min(...flying) : null;
  const regularity = spread ?? (race.track.open ? 0 : Math.abs(race.matchedSplits[0] - race.matchedSplits[1]));
  let tip = 'Gardez la voiture dans l’axe du rival avant de sortir pour le dépasser.';
  if (contacts.some(c => c.kind === 'Coup de portière')) tip = 'Sortez du sillage plus tôt pour passer sans toucher la portière.';
  else if (contacts.some(c => c.kind === 'Mur')) tip = 'Freinez en ligne avant la courbe et remettez les gaz quand le bord extérieur s’ouvre.';
  else if (contacts.some(c => c.kind === 'Choc à l’avant')) tip = 'Levez avant de sortir du sillage quand le rival ferme la trajectoire.';
  else if (contacts.some(c => c.kind === 'Choc reçu à l’arrière')) tip = 'Gardez une ligne stable au freinage pour laisser un passage au poursuivant.';
  else if (!brakes.length) tip = 'Essayez un freinage bref au panneau 50 m sur votre prochain tour.';
  else if (spread > 2) tip = 'Reprenez les mêmes repères de freinage sur deux tours lancés.';
  else if (!race.duel && position <= 3) tip = 'Votre rythme a tenu sur le podium. Reprenez vos repères au prochain départ.';
  race.result = {time, corrected, position, times:[...times], best:Math.min(...times), spread, regularity,
    contacts:[...contacts], brakes:[...brakes], penalties, tip, training:race.settings.training};
  if (race.duel) race.result.outcome = position === 1 ? 'win' : 'loss';
  race.state = race.track.kind === 'city' ? 'ARRIVAL' : 'RESULTS';
}

export function stepChampionship(race, dt, input = idle) {
  if (race.state === 'COUNTDOWN') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.state = 'RACE';
      if (race.duel) race.patrolCount = 1;
    }
    return;
  }
  if (race.state === 'ARRIVAL') {
    race.cinematic += dt;
    race.player.s += Math.max(13, 35 - race.cinematic * 9) * dt;
    if (race.cinematic >= 4) race.state = 'RESULTS';
    return;
  }
  if (race.state !== 'RACE') return;
  race.time += dt;
  const before = race.player.s;
  drivePlayer(race, input, dt);
  const split = race.track.open ? 160 : race.nextLine - race.track.length + 160;
  if (before < split && race.player.s >= split) {
    race.splitStarts[race.lap-1] = race.time - dt + dt * (split - before) / (race.player.s - before);
  }
  updateOpponents(race, dt, race.time - dt);
  for (const car of race.opponents) checkContact(race, car);
  if (race.duel) {
    updateDuelPatrol(race,dt);
    if (!race.settings.training && (race.capture >= 2.6 || race.player.health <= 0)) {
      interceptDuel(race);
      return;
    }
  } else updatePatrol(race, dt);
  checkPoster(race);
  if (race.player.s >= race.nextLine) {
    const time = race.time - dt + dt * (race.nextLine - before) / (race.player.s - before);
    race.times.push(time - race.lapStart);
    race.matchedSplits.push(time - race.splitStarts[race.lap-1]);
    race.lapStart = time;
    race.nextLine += race.track.length;
    if (race.lap >= race.settings.laps) finishRace(race, time);
    else race.lap++;
  }
}
