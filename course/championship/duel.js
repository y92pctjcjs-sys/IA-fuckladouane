export const DUEL_LAPS = 2;
export const PLAYER_ID = 6;
export const RIVAL_ID = 1;
export const DUEL_RULESET = 'duel-89-v1';
export const DUEL_SAVE_KEY = 'fld.swagistan.duel89.v1';

export function duelTrack(config) {
  return {...config, duel:true, accent:'#fd714e', fog:'#252033',
    conditions:{sky:['#100c1e','#42223b','#efac97'],lamps:'red',view:380},
    structures:[[0,'ACCÈS DE SERVICE','red']]};
}

export function createDuelSave(storage) {
  const validTime = time => Number.isFinite(time) && time > 0;
  let data = {steering:'buttons',times:{}};
  function refresh() {
    try {
      const current = JSON.parse(storage?.getItem(DUEL_SAVE_KEY) || 'null');
      if (current) data = {...data,...current,times:{...current.times}};
    } catch { /* Continue with the in-memory records. */ }
  }
  function write() {
    try { storage?.setItem(DUEL_SAVE_KEY,JSON.stringify(data)); } catch {}
  }
  refresh();
  return {
    refresh,
    get steering() {return data.steering === 'analog' ? 'analog' : 'buttons';},
    setSteering(value) {
      refresh();
      data.steering = value === 'analog' ? 'analog' : 'buttons';
      write();
    },
    best(category) {
      return validTime(data.times[category]) ? data.times[category] : undefined;
    },
    complete(category,result) {
      if (result.training || result.outcome === 'caught' || !validTime(result.corrected)) return;
      refresh();
      data.times[category] = Math.min(this.best(category) ?? Infinity,result.corrected);
      write();
    }
  };
}
