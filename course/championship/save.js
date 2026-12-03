import {clamp} from './track.js';
import {stages} from './catalog.js';
import {variantOpen, variants} from './variants.js';

export const SAVE_KEY = 'fld.swagistan.championship.v1';
export const defaults = {laps:3, difficulty:'progressive', aggression:30, wake:1,
  graphics:'adaptive', fps:60, training:false, engine:true, master:.75, music:.72, effects:.7, steering:'analog', sensitivity:1};


const recordPattern = /^peloton-v1\/[0-3]\/[a-z0-9-]*\/[2-4]\/[0-2]\/\d{1,3}\/\d{1,2}$/;
const validTime = value => Number.isFinite(value) && value > 0;

export function timeCategory(index, variant, settings, tier) {
  return ['peloton-v1',index,variant,settings.laps,tier,settings.aggression,Math.round(settings.wake*10)].join('/');
}

const enumValue = (value, names, fallback) => names.includes(value) ? value : fallback;
const numeric = (value, min, max, fallback) => Number.isFinite(value) ? clamp(value, min, max) : fallback;

export function sanitize(prefs = {}) {
  return {
    laps:enumValue(prefs.laps, [2,3,4], defaults.laps),
    difficulty:enumValue(prefs.difficulty, ['progressive','0','1','2'], defaults.difficulty),
    aggression:Math.round(numeric(prefs.aggression, 0, 100, defaults.aggression)),
    wake:numeric(prefs.wake, 0, 2, defaults.wake),
    graphics:enumValue(prefs.graphics, ['pixel','adaptive','hd'], defaults.graphics),
    fps:enumValue(prefs.fps,[30,60],defaults.fps),
    master:numeric(prefs.master,0,1,defaults.master),
    music:numeric(prefs.music,0,1,defaults.music),
    effects:numeric(prefs.effects,0,1,defaults.effects),
    training:prefs.training === true,
    engine:prefs.engine !== false,
    steering:enumValue(prefs.steering, ['analog','buttons'], defaults.steering),
    sensitivity:numeric(prefs.sensitivity, .6, 1.5, defaults.sensitivity)
  };
}

export function createChampionshipSave(storage) {
  function read() {
    try { return JSON.parse(storage?.getItem(SAVE_KEY)); }
    catch { return null; }
  }
  const placeOf = place => Number.isInteger(place) && place > 0 && place <= 10 ? place : null;
  function normalize(initial) {
    const unlocked = Math.floor(numeric(initial.unlocked,0,stages.length-1,0));
    const places = stages.map((_,i) => placeOf(initial.places?.[i]));
    const finished = stages.map((_,i) => initial.finished?.[i] === true || i < unlocked || places[i] !== null);
    const records = {};
    for (const {id} of variants.flat()) {
      if (initial.variants?.[id]?.finished === true) {
        records[id] = {finished:true, clean:initial.variants[id].clean === true, place:placeOf(initial.variants[id].place)};
      }
    }
    return {
      settings:sanitize(initial.settings ?? {}),
      mastery:initial.mastery === true,
      rims:initial.mastery === true && initial.rims === true,
      times:Object.fromEntries(Object.entries(initial.times ?? {}).filter(([key,time]) => recordPattern.test(key) && validTime(time))),
      unlocked, places, finished, variants:records,
      posters:stages.map((_,i) => initial.posters?.[i] === true),
      tier:Math.floor(numeric(initial.tier,0,2,0)),
      streak:Math.floor(numeric(initial.streak,0,1,0))
    };
  }
  let data = normalize(read() ?? {});
  function refresh() {
    const current = read();
    if (current) data = normalize(current);
  }
  function write() {
    try { storage?.setItem(SAVE_KEY, JSON.stringify(data)); }
    catch { /* Continue with the current session when storage is disabled. */ }
  }
  const recorded = new WeakSet();
  return {
    get data() {
      const records = Object.fromEntries(Object.entries(data.variants).map(([id,entry]) => [id,{...entry}]));
      return {...data, times:{...data.times}, settings:{...data.settings}, places:[...data.places], finished:[...data.finished],
        variants:records, posters:[...data.posters]};
    },
    refresh,
    update(settings) {
      refresh();
      data.settings = sanitize({...data.settings, ...settings});
      write();
      return this.data.settings;
    },
    equipRims(enabled) {
      refresh();
      data.rims = data.mastery && enabled === true;
      write();
      return data.rims;
    },
    discover(index) {
      refresh();
      if (!Number.isInteger(index) || index < 0 || index > data.unlocked || data.posters[index]) return false;
      data.posters[index] = true;
      write();
      return true;
    },
    complete(index, result, difficulty, variant = '', category = '') {
      refresh();
      if (!Number.isInteger(index) || index < 0 || !variantOpen(index,variant,data) || !result || recorded.has(result)) return this.data;
      recorded.add(result);
      if (variant) {
        const previous = data.variants[variant];
        const rank = placeOf(result.position);
        const better = previous?.place == null ? rank : Math.min(previous.place,rank ?? 10);
        data.variants[variant] = {finished:true, clean:previous?.clean === true || (!result.training && result.penalties === 0),
          place:result.training ? previous?.place ?? null : better};
      } else {
        data.finished[index] = true;
        data.unlocked = Math.max(data.unlocked,Math.min(index+1,stages.length-1));
        if (!result.training && placeOf(result.position) !== null) {
          data.places[index] = Math.min(data.places[index] ?? 10,result.position);
        }
      }
      if (!result.training) {
        if (index === 0 && !variant && data.posters[0] && result.penalties === 0) data.mastery = true;
        if (recordPattern.test(category) && validTime(result.corrected)) {
          data.times[category] = Math.min(data.times[category] ?? Infinity,result.corrected);
        }
        if (difficulty === 'progressive' && data.tier < 2) {
          const steady = result.regularity <= Math.max(1.5, result.best * .05);
          data.streak = result.position <= 3 && result.penalties === 0 && steady ? data.streak + 1 : 0;
          if (data.streak === 2) {
            data.tier++;
            data.streak = 0;
          }
        }
      }
      write();
      return this.data;
    }
  };
}
