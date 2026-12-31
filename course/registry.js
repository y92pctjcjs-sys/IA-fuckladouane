import {CATALOG,RARE_LABEL,recordKey} from './career.js?v=fld-route-003';
import {formatTime} from './results.js?v=fld-route-003';

const $=id=>document.getElementById(id);
const money=n=>n.toLocaleString('fr-FR')+' FL$';
export function createRegistry(career){
  function recordLabel(drive){
    const record=career.data.records[recordKey(drive)];
    return record?'RECORD · '+formatTime(record.time)+' / '+record.score+' PTS':'TRANSIT 01 / AUCUNE ARRIVÉE';
  }
  function refresh(){
    const p=career.refresh(),car=p.cars[p.model];
    $('cash').textContent=money(p.balance);
    $('vehicleName').textContent=CATALOG[p.model].name+(car.level?' · B1':'');
    $('profile').textContent=p.username+(career.persistent?' / LOCAL':' / TEMP.')+' →';
    $('recordMenu').textContent=recordLabel({model:p.model,level:car.level});
    $('identity').textContent=p.status+' · N° '+p.id.slice(0,8).toUpperCase();
    $('account').textContent=money(p.balance)+' · '+RARE_LABEL+' '+p.rare;
    $('localOnly').textContent=career.persistent
      ?'Profil non officiel sur ce navigateur. Effacer les données du site supprime le garage et les gains.'
      :'Stockage indisponible. Profil temporaire perdu en quittant cette page.';
    $('journal').replaceChildren(...p.history.map(t=>{
      const li=document.createElement('li'),amount=document.createElement('b');
      amount.textContent=(t.delta>0?'+':'')+money(t.delta);li.append(t.reason,amount);return li;
    }));
    if(!p.history.length)$('journal').textContent='Aucun mouvement.';
    return {model:p.model,level:car.level,paint:car.paint};
  }
  $('rename').addEventListener('submit',async e=>{
    e.preventDefault();
    const result=await career.rename($('username').value);
    $('notice').textContent=result.message;
    refresh();
  });
  function open(){
    refresh();$('username').value=career.data.username;$('notice').textContent='';
  }
  async function settle(ticket,result){
    const receipt=ticket?await career.finish(ticket.id,result):null;
    if(!receipt?.ok){
      $('revenue').textContent=receipt?.message||'Stockage indisponible. Course sans gains.';
      return;
    }
    const {pay,delta,rare}=receipt;
    $('revenue').textContent='+'+money(delta)+' · '+(career.persistent?'SOLDE LOCAL ':'TEMPORAIRE ')+money(career.data.balance)
      +'\n'+pay.gates+' passages propres +'+pay.route+' / maîtrise +'+pay.skill+' / arrivée +'+pay.arrival
      +(rare?' · +1 '+RARE_LABEL.toUpperCase():'');
    $('bestResult').textContent=recordLabel(result);
  }
  return {refresh,recordLabel,open,settle};
}
