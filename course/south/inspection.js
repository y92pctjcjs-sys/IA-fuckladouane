// One patrol reading per sector. Only a patrol on the same road can tag a car.
// The scan tracks the initial lane, not the player. The player has time to move.
export const newInspection=()=>({phase:'waiting',stops:0,remaining:0,escape:0,until:0});
export function inspect(r,dt){
  const c=r.cops[0],i=r.inspection;
  if(!c||r.s<1320)return;
  function resolve(state){
    i.phase=state;i.until=r.time+1.25;
  }
  if(i.phase==='waiting'){
    if(r.s>1370){resolve('clear');return}
    if(r.form){resolve('diverted');return}
    if(c.picks[1]===null)return;
    if(c.picks[1]!==r.picks[1]){resolve('clear');return}
    if(c.s>r.s+12||c.s<r.s-125||r.phase!=='DRIVE')return;
    i.phase='reading';i.x=r.x;i.remaining=2.1;
  }
  if(i.phase==='reading'){
    if(r.phase!=='DRIVE'||c.s<r.s-135||c.s>r.s+25){resolve('clear');return}
    const moved=Math.abs(r.x-i.x)>2.1;
    i.escape=(moved||r.speed>=61)?i.escape+dt:0;
    i.remaining-=dt;
    if(i.escape>=.18){resolve('evaded');return}
    if(i.remaining<=0){resolve('tagged');i.stops++}
  }
  // Controlled slowdown beyond the bend. No teleport, no artificial clock
  // adjustment. Keep both brake and boost responsive through the checkpoint.
  if(i.phase==='tagged'&&r.s>=1625&&r.phase==='DRIVE'){
    i.phase='checking';i.remaining=1.2;
  }
  if(i.phase==='checking'){
    i.remaining-=dt;
    if(i.remaining<=0)resolve('released');
  }
}
export function inspectionText(r){
  const i=r.inspection;
  if(i.phase==='reading')return 'SCAN · CHANGE DE FILE  '+i.remaining.toFixed(1)+' S';
  if(i.phase==='checking')return 'CONTRÔLE · '+i.remaining.toFixed(1)+' S';
  if(i.until<=r.time)return '';
  return {clear:'VOIE LIBRE',diverted:'PATROUILLE DÉTOURNÉE',evaded:'SCAN ÉVITÉ',tagged:'CONTRÔLE EN SORTIE',released:'PASSAGE LIBRE'}[i.phase]||'';
}
