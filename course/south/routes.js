import * as port from './road.js';
import * as gorge from './canyon.js';

export const south={
  id:'south',title:'SUD → EST',finish:2100,forks:[400,1300],sample:port.sample,turns:port.turns,
  names:[['FRET','VIADUC'],['SERVICE','EXPRESS'],['RAMPE','QUAI']],
  hints:[['SERRÉ','EXPOSÉ'],['MOUILLÉ','PATROUILLE'],['188 KM/H MIN','AU SOL']],
  zones:['PORT SUD','CONTRÔLE','EST'],end:'POSTE EST'
};
export const canyon={
  id:'canyon',title:'CANYON 89',finish:gorge.finish,forks:gorge.forks,sample:gorge.sample,turns:gorge.turns,
  names:[['CORNICHE','LIT SEC'],['TUNNEL','COL'],['FAILLE','PONT']],
  hints:[['VISA · HAUT','RAPIDE'],['ABRITÉ','VISA · SOMMET'],['VISA · ÉTROIT','RAPIDE']],
  zones:['DÉFILÉ','MINES','CRÊTE','SALT FLATS'],end:'POSTE 89'
};
export function zone(r){
  const m=r.route;
  for(let i=0;i<m.forks.length;i++){
    const s=m.forks[i];
    if(r.s<s)return m.zones[i];
    if(r.s<s+500)return m.names[i][r.picks[i]??0];
  }
  return m.zones.at(-1);
}

// The three difficult branches carry a reader, after the apex, on the
// inside lane. The easier road stays open, even on a missed reading.
export const readers=[
  {s:1110,branch:0,lane:1},{s:2060,branch:1,lane:-1},{s:2910,branch:0,lane:1}
];
export function canyonTick(r,oldS,credit){
  r.inTunnel=r.picks[1]===0&&r.s>=1700&&r.s<=2010;
  const i=r.checks.length,post=readers[i];
  if(!post||oldS>=post.s||r.s<post.s)return;
  const active=r.picks[i]===post.branch;
  const ok=active&&Math.abs(r.x-3.4*post.lane)<1.4&&r.phase==='DRIVE';
  r.checks.push({ok,active,time:r.time});
  if(ok){
    r.seals++;
    if(!r.boosting)credit(r,20);
    r.speed=Math.min(87,r.speed+4);
  }
  if(active)r.lane=0;
}
export function canyonCue(r){
  const i=r.checks.length,post=readers[i],last=r.checks.at(-1);
  if(last?.active&&r.time-last.time<1.2)return last.ok?'VISA VALIDÉ  ·  '+r.seals+'/3':'VISA MANQUÉ';
  if(!post||r.picks[i]!==post.branch||r.s<post.s-168)return '';
  return 'VISA '+(post.lane>0?'À DROITE':'À GAUCHE')+'  ·  '+Math.ceil(post.s-r.s)+' M';
}
