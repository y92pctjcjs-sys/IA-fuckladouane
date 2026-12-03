import test from 'node:test';
import assert from 'node:assert/strict';
import {stages} from '../championship/catalog.js';
import {buildTrack} from '../championship/track.js';
import {STEP, createChampionshipRace, stepChampionship} from '../championship/race.js';
import {SAVE_KEY, createChampionshipSave, defaults} from '../championship/save.js';
import {configureVariant, variantOpen, variants} from '../championship/variants.js';

const configs = await Promise.all(stages.map(async stage => (await stage.load()).default));
const finish = (overrides = {}) => ({position:4,penalties:2,best:41,regularity:1,training:false,...overrides});
const memory = (initial) => {
  const values = new Map(initial);
  return {getItem:key => values.get(key),setItem:(key,value) => values.set(key,value)};
};

test('variant unlocks migrate old saves and require the first variant plus clean racing or exploration', () => {
  const storage = memory([[SAVE_KEY,JSON.stringify({unlocked:1,places:[4],settings:{laps:2}})],
    ['fld.course.v4','escape']]);
  let save = createChampionshipSave(storage);
  const [rain,reverse] = variants[0];
  const [coupure,retour] = variants[1];
  assert.ok(variantOpen(0,rain.id,save.data));
  assert.ok(!variantOpen(0,reverse.id,save.data));
  assert.ok(!variantOpen(1,coupure.id,save.data));
  save.complete(0,finish(),'0',reverse.id);
  assert.ok(!save.data.variants[reverse.id]);
  save.complete(0,finish({training:true,penalties:0}),'0',rain.id);
  assert.ok(!variantOpen(0,reverse.id,save.data));
  assert.ok(save.discover(0));
  assert.equal(save.discover(0),false);
  assert.equal(save.discover(3),false);
  assert.ok(variantOpen(0,reverse.id,save.data));
  save.complete(1,finish(),'1');
  save.complete(1,finish({penalties:0}),'1',coupure.id);
  assert.ok(variantOpen(1,retour.id,save.data));
  assert.equal(save.data.unlocked,2);
  assert.equal(save.data.places[0],4);
  save = createChampionshipSave(storage);
  assert.ok(save.data.posters[0]);
  assert.ok(variantOpen(0,reverse.id,save.data));
  assert.ok(variantOpen(1,retour.id,save.data));
  assert.equal(save.data.settings.laps,2);
  assert.equal(storage.getItem('fld.course.v4'),'escape');
});

test('each reverse route keeps the road, bonus location and tunnel while flipping direction', () => {
  for (const [i,config] of configs.entries()) {
    const normal = buildTrack(config);
    const reverse = buildTrack(configureVariant(config,variants[i][1]));
    assert.ok(Math.abs(reverse.length-normal.length)<1e-6);
    assert.equal(reverse.poster.side,-normal.poster.side);
    const comparisons = [60,normal.length*.37,normal.poster.s,normal.length-270];
    for (const distance of comparisons) {
      const first = normal.sample(distance,2);
      const second = reverse.sample(reverse.length-distance,-2);
      assert.ok(Math.hypot(first.x-second.x,first.y-second.y,first.z-second.z)<.01,config.kind);
      assert.ok(Math.abs(first.pitch+second.pitch)<.005,config.kind);
      assert.equal(normal.inside(distance),reverse.inside(reverse.length-distance));
    }
    assert.ok(Math.abs(normal.poster.s-(reverse.length-reverse.poster.s))<.01);
  }
});

test('all eight variants can finish and use the selected weather and pace', () => {
  for (const [i,config] of configs.entries()) {
    for (const variant of variants[i]) {
      const track = buildTrack(configureVariant(config,variant));
      const race = createChampionshipRace(track,{...defaults,laps:2,training:true},0);
      assert.equal(track.weather.sky,variant.conditions.sky);
      assert.equal(track.grip,variant.grip ?? config.grip);
      for (let frame=0; frame<190/STEP && !race.result; frame++) stepChampionship(race,STEP);
      assert.equal(race.result?.times.length,2,variant.id);
    }
  }
});

test('a poster is discovered only at a readable speed on its side of the turn', () => {
  const track = buildTrack(configureVariant(configs[0],variants[0][1]));
  const race = createChampionshipRace(track,defaults,0);
  race.state = 'RACE';
  const position = (x,speed) => {
    Object.assign(race.player,{s:track.poster.s-8,x,speed,vx:0});
    stepChampionship(race,STEP);
  };
  position(-track.poster.side*5,25);
  assert.equal(race.posterSeen,false);
  position(track.poster.side*5,57);
  assert.equal(race.posterSeen,false);
  position(track.poster.side*5,25);
  assert.equal(race.newPoster,true);
  assert.match(race.notice,/Pancarte FLD repérée/);
});
