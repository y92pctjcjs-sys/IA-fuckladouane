import test from 'node:test';
import assert from 'node:assert/strict';
import {stages} from '../championship/catalog.js';
import {buildTrack, clamp} from '../championship/track.js';
import {draft, drivePilot} from '../championship/pilots.js';
import {createChampionshipRace, PATROL_INTERVAL, STEP, stepChampionship} from '../championship/race.js';
import {createChampionshipSave, defaults} from '../championship/save.js';

const tracks = await Promise.all(stages.map(async stage => buildTrack((await stage.load()).default)));
const memory = (entries = []) => {
  const values = new Map(entries);
  return {getItem:key => values.get(key), setItem:(key, value) => values.set(key,value)};
};

test('sequential arrivals unlock the championship and survive reload without touching the 13 km records', () => {
  const storage = memory([['fld.course.v4','legacy bytes']]);
  const menu = createChampionshipSave(storage);
  const oldTab = createChampionshipSave(storage);
  const result = () => ({position:2,penalties:0,regularity:.35,best:44,training:false});
  assert.equal(menu.complete(2,result(),'progressive').unlocked,0);
  assert.equal(menu.complete(0,result(),'progressive').unlocked,1);
  assert.equal(menu.data.streak,1);
  oldTab.update({graphics:'pixel',aggression:32});
  const resumed = createChampionshipSave(storage);
  assert.equal(resumed.data.unlocked,1);
  assert.equal(resumed.data.settings.graphics,'pixel');
  resumed.complete(1,result(),'2');
  assert.equal(resumed.data.tier,0);
  assert.equal(resumed.data.unlocked,2);
  const clean = result();
  resumed.complete(2,clean,'progressive');
  resumed.complete(2,clean,'progressive');
  assert.equal(resumed.data.tier,1);
  assert.equal(resumed.data.streak,0);
  assert.equal(resumed.data.unlocked,3);
  assert.equal(storage.getItem('fld.course.v4'),'legacy bytes');
  assert.equal(createChampionshipSave(storage).data.tier,1);
});

test('each layout closes and a controlled driver finishes with laps, braking telemetry and waves every 500 m', () => {
  for (const [index,track] of tracks.entries()) {
    const laps = [2,3,4,2][index];
    assert.ok(track.length > 1300 && track.length < 2100);
    assert.deepEqual(track.sample(track.length),track.sample(0));
    assert.ok(track.bends.every(bend => bend.brake100 !== bend.brake50));
    const race = createChampionshipRace(track,{...defaults,laps},0);
    assert.equal(race.opponents.length,9);
    assert.notEqual(race.pack[0].s,race.pack[1].s);
    let wave = 0, speed = 0;
    for (let i=0; i<235/STEP && !race.result; i++) {
      const p = race.player, ahead = track.guideAt(p.s+p.speed*.72);
      const steer = clamp(-p.x*.60-p.vx*.12-ahead.curve*p.speed*p.speed*.033,-.94,.94);
      stepChampionship(race,STEP,{steer,nitro:ahead.passing&&p.nitro>18,
        brake:p.speed>ahead.pace+3&&!ahead.passing,drift:false});
      if (race.patrolCount > wave) {
        wave++;
        assert.ok(p.s >= wave*PATROL_INTERVAL);
        const entrant = race.patrols[(wave-1)%2];
        assert.ok(entrant.active && p.s-entrant.s > 75);
      }
      speed = Math.max(speed,p.speed);
    }
    assert.ok(race.result,track.kind);
    assert.ok(speed > (index === 0 ? 65 : 56),track.kind);
    assert.equal(race.result.times.length,laps);
    assert.equal(race.result.spread === null,laps < 3);
    assert.ok(Number.isFinite(race.result.regularity));
    assert.ok(race.result.brakes.length > 0);
    assert.equal(wave,Math.floor(track.length*laps/PATROL_INTERVAL));
    if (track.kind === 'city') {
      assert.equal(race.state,'ARRIVAL');
      for (let i=0;i<Math.ceil(4.1/STEP);i++) stepChampionship(race,STEP);
    }
    assert.equal(race.state,'RESULTS');
  }
});

test('an available lane clears a stalled vehicle without contact, blocked lanes force the pilot to wait', () => {
  const track = tracks[0], race = createChampionshipRace(track,defaults,1);
  const pilot = Object.assign(race.opponents[0],{s:128,x:0,speed:30,cooldown:0,preferred:1});
  const obstacle = {s:160,x:0,speed:0};
  const guard = {s:130,x:track.width-1.35,speed:30};
  const guard2 = {s:131,x:1.35-track.width,speed:30};
  race.pack = [pilot,obstacle,guard,guard2];
  drivePilot(pilot,race,STEP);
  assert.equal(pilot.aim,0);
  race.pack = [pilot,obstacle,guard];
  for (let i=0;i<360;i++) {
    guard.s += guard.speed*STEP;
    drivePilot(pilot,race,STEP);
    race.time += STEP;
    if (Math.abs(pilot.s-obstacle.s) < 4) assert.ok(Math.abs(pilot.x-obstacle.x) > 1.87);
  }
  assert.ok(pilot.s>obstacle.s+14);
});

test('all nine drivers clear a stopped car at a bend on every circuit', () => {
  for (const track of tracks) for (const x of [0,-2.4,track.width-1]) {
    const race = createChampionshipRace(track,defaults,1);
    const s = track.bends[0].apex;
    Object.assign(race.player,{s,x,speed:0});
    race.opponents.forEach((car,i) => Object.assign(car,{
      s:s-31-i*9,x:car.preferred*1.35,speed:30,cooldown:0
    }));
    for (let frame=0; frame<18/STEP; frame++) {
      race.time += STEP;
      for (const car of race.opponents) {
        drivePilot(car,race,STEP);
        if (Math.abs(car.s-s) < 3.95) assert.ok(Math.abs(car.x-x)>1.87,track.kind);
      }
    }
    assert.ok(race.opponents.every(car => car.s>s+10),track.kind);
  }
});

test('wake requires a moving car in line on the straight', () => {
  const track = tracks[0];
  const player = {s:125,x:0,speed:44}, other = {s:143,x:.2,speed:39};
  assert.ok(draft(player,[other],track) > .4);
  other.x = 2;
  assert.equal(draft(player,[other],track),0);
  Object.assign(player,{s:track.bends[0].apex});
  Object.assign(other,{s:player.s+18,x:0});
  assert.equal(draft(player,[other],track),0);
});

test('a rear impact differs from a forced pass, and training drops damage and time penalties', () => {
  const track = tracks[0];
  function impact(training, rear) {
    const race = createChampionshipRace(track,{...defaults,training},1);
    race.state = 'RACE';
    const car = race.opponents[0];
    race.opponents = [car];
    race.pack = [car,race.player];
    Object.assign(race.player,{s:92,x:0,speed:27,vx:rear ? 0 : 4});
    Object.assign(car,{s:rear ? 89 : 93,x:rear ? 0 : 1.6,speed:rear ? 44 : 25});
    stepChampionship(race,STEP,{steer:rear ? 0 : 1,brake:false,drift:false,nitro:false});
    return race;
  }
  const rear = impact(false,true);
  assert.equal(rear.contacts[0]?.kind,'Choc reçu à l’arrière');
  assert.equal(rear.penalties,0);
  assert.ok(rear.player.health<100);
  const pass = impact(false,false);
  assert.equal(pass.contacts[0]?.kind,'Coup de portière');
  assert.equal(pass.penalties,2);
  const training = impact(true,false);
  assert.equal(training.penalties,0);
  assert.equal(training.player.health,100);
});

test('all eight layouts finish with the same times and contacts at 30, 60 and 120 frame updates', async () => {
  const {configureVariant, variants} = await import('../championship/variants.js');
  const {separation} = await import('../championship/track.js');
  for (const [index, stage] of stages.entries()) {
    const config = (await stage.load()).default;
    for (const variant of [undefined,...variants[index]]) {
      const track = buildTrack(configureVariant(config,variant));
      const tag = variant?.id ?? stage.title;
      for (const bend of track.bends) {
        assert.ok(Math.abs(separation(bend.entry,bend.brake100,track.length)-100)<1e-8,tag);
        assert.ok(Math.abs(separation(bend.entry,bend.brake50,track.length)-50)<1e-8,tag);
      }
      if (variant?.reverse) {
        const original = tracks[index];
        assert.ok(Math.abs(track.length-original.length)<1e-8,tag);
        assert.ok(Math.abs(separation(track.poster.s,-original.poster.s,track.length))<1e-8,tag);
      }
      function run(rate) {
        const race = createChampionshipRace(track,{...defaults,laps:2},0);
        let debt = 0;
        for (let frame=0;frame<rate*200 && race.state !== 'RESULTS';frame++) {
          debt += 1/rate;
          while (debt+1e-10 >= STEP) {
            const p = race.player, ahead = track.guideAt(p.s+p.speed*.72);
            const steer = clamp(-p.x*.60-p.vx*.12-ahead.curve*p.speed*p.speed*.033,-.94,.94);
            stepChampionship(race,STEP,{steer,nitro:ahead.passing&&p.nitro>18,
              brake:p.speed>ahead.pace+3&&!ahead.passing,drift:false});
            debt -= STEP;
          }
        }
        assert.equal(race.state,'RESULTS',tag);
        assert.equal(race.result.times.length,2,tag);
        return race.result;
      }
      const reference = run(60);
      assert.deepEqual(run(30),reference,tag);
      assert.deepEqual(run(120),reference,tag);
    }
  }
});

test('Circuit 89 rewards a clean race with its poster and records times per ruleset', async () => {
  const {SAVE_KEY,timeCategory} = await import('../championship/save.js');
  const saved = memory([[SAVE_KEY,JSON.stringify({unlocked:1,places:[4],settings:{graphics:'hd'}})]]);
  const garage = createChampionshipSave(saved);
  const two = timeCategory(0,'',{...defaults,laps:2},0);
  const three = timeCategory(0,'',defaults,0);
  const rain = timeCategory(0,'piste-detrempee',defaults,0);
  const expert = timeCategory(0,'',defaults,2);
  const result = (corrected,penalties=0,training=false) => ({corrected,penalties,training,position:4});
  assert.equal(garage.equipRims(true),false);
  assert.equal(garage.complete(0,result(140),'0','',three).mastery,false);
  garage.discover(0);
  assert.equal(garage.complete(0,result(135,2),'0','',three).mastery,false);
  assert.equal(garage.complete(0,result(110,0,true),'0','',three).mastery,false);
  assert.equal(garage.complete(0,result(125),'0','',three).mastery,true);
  garage.complete(0,result(79),'0','',two);
  garage.complete(0,result(132),'0','piste-detrempee',rain);
  garage.complete(0,result(117),'2','',expert);
  assert.equal(garage.equipRims(true),true);
  const reload = createChampionshipSave(saved).data;
  assert.equal(reload.rims,true);
  assert.equal(reload.settings.graphics,'hd');
  assert.deepEqual(reload.times,{[three]:125,[two]:79,[rain]:132,[expert]:117});
});

test('duel times and default thumb controls have their own save', async () => {
  const {DUEL_SAVE_KEY,createDuelSave} = await import('../championship/duel.js');
  const storage = memory([[ 'fld.swagistan.championship.v1','original payload' ]]);
  const save = createDuelSave(storage);
  const category = 'la-copie-v1/1/30/10';
  assert.equal(save.steering,'buttons');
  save.setSteering('analog');
  save.complete(category,{corrected:63,outcome:'win'});
  save.complete(category,{corrected:61,outcome:'loss'});
  save.complete(category,{corrected:59,outcome:'caught'});
  save.complete(category,{corrected:48,outcome:'win',training:true});
  assert.equal(save.best(category),61);
  const next = createDuelSave(storage);
  assert.equal(next.steering,'analog');
  assert.equal(next.best(category),61);
  assert.ok(storage.getItem(DUEL_SAVE_KEY));
  assert.equal(storage.getItem('fld.swagistan.championship.v1'),'original payload');
});

test('La copie runs through four acts to a one-way finish and supports win, loss and interception', async () => {
  const {actAt,storyTrack} = await import('../championship/story.js');
  const track = buildTrack(storyTrack());
  assert.ok(track.finishDistance < track.length && track.finishDistance > 2900);
  assert.notDeepEqual(track.sample(track.length),track.sample(0));
  assert.equal(track.gap(track.length-1,1),track.length-2);
  assert.ok(track.inside(track.nodes[5]) && !track.inside(track.nodes[9]));
  for (const [mode,expected] of [['hold','caught'],['idle','loss'],['drive','win'],['training',undefined]]) {
    const race = createChampionshipRace(track,{...defaults,training:mode==='training'},1);
    assert.equal(race.pack.length,2);
    assert.equal(race.patrols.length,1);
    const patrol = race.patrol;
    const acts = new Set();
    for (let frame=0;frame<(mode==='training'?8:100)/STEP && !race.result;frame++) {
      const p = race.player, guide = track.guideAt(p.s+p.speed*.72);
      const desired = -p.x*.60-p.vx*.12-guide.curve*p.speed*p.speed*.033;
      const steer = mode==='drive' && Math.abs(desired)>.27 ? Math.sign(desired) : 0;
      stepChampionship(race,STEP,{steer,brake:mode==='hold'||mode==='training',drift:false,nitro:mode==='drive'&&guide.passing&&p.nitro>18});
      acts.add(actAt(track,p.s).title);
      assert.ok(patrol.s < Math.min(p.s,race.opponents[0].s));
    }
    assert.equal(race.result?.outcome,expected);
    assert.equal(race.patrol,patrol);
    assert.equal(race.patrolCount,1);
    assert.equal(acts.size,mode==='hold'||mode==='training'?1:4);
    if (mode==='idle'||mode==='drive') assert.equal(race.result.times.length,1);
  }
});
