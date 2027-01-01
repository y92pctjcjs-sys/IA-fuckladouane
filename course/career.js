// Device-only, unverified. One snapshot per mutation, including the inventory
// and receipt. No balance or record here can be imported as a server result.
import {LENGTH,ROUTE_ID,BLOCKADES} from './track.js?v=fld-route-003';
import {MODES} from './propulsion.js?v=genesis-7a';
import {TRANSIT_RULES,specs} from './powertrain.js?v=fld-route-003';

export const CAREER_KEY='fld.swagistan.transit.v1';
export const CATALOG=Object.freeze({
  gt:{name:'89 GT',price:0},
  civil:{name:'Éclipse fiscale',price:1200},
  interceptor:{name:'D-89 Réformée',price:2300}
});
export const PRICES=Object.freeze({upgrade:650,paint:350});
export const RARE_LABEL='Visas';
const statuses=['Vacant d’Australie','En escale au fond du lac','Résident du quai manquant','Natif du mauvais fuseau'];
const models=Object.keys(CATALOG);
const clone=value=>JSON.parse(JSON.stringify(value));
const count=n=>Number.isSafeInteger(n)&&n>=0;
const validName=s=>typeof s==='string'&&/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,17}$/u.test(s);
function id(){
  if(globalThis.crypto?.randomUUID)return crypto.randomUUID();
  return Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
}
function vehicle(){
  return {id:id(),level:0,gearOwned:false,paint:false,paintOwned:false,metres:0,races:0,wins:0};
}
function guest(){
  return {version:1,id:id(),username:'Invité',status:statuses[Math.floor(Math.random()*statuses.length)],
    balance:0,rare:0,model:'gt',cars:{gt:vehicle()},records:{},open:[],history:[],love:false,shortcut:false};
}
function valid(p){
  return p?.version===1&&typeof p.id==='string'&&validName(p.username)&&statuses.includes(p.status)
    &&count(p.balance)&&count(p.rare)&&models.includes(p.model)&&p.cars?.gt&&p.cars[p.model]
    &&Array.isArray(p.open)&&p.open.every(s=>typeof s?.id==='string'&&models.includes(s.model)&&[0,1].includes(s.level))
    &&Array.isArray(p.history)&&p.history.every(t=>typeof t?.reason==='string'&&Number.isSafeInteger(t.delta))
    &&p.records&&Object.values(p.records).every(r=>count(r?.score)&&Number.isFinite(r.time)&&r.time>0)
    &&Object.entries(p.cars).every(([key,v])=>models.includes(key)&&typeof v?.id==='string'
      &&[0,1].includes(v.level)&&typeof v.gearOwned==='boolean'&&(!v.level||v.gearOwned)&&typeof v.paint==='boolean'&&typeof v.paintOwned==='boolean'
      &&(!v.paint||v.paintOwned)&&[v.metres,v.races,v.wins].every(count)&&v.wins<=v.races);
}
const fail=message=>({ok:false,message});
function entry(p,reason,delta,reference=id(),rare=0){
  p.balance+=delta;p.rare+=rare;
  p.history.unshift({reference,reason,delta,rare,balance:p.balance});
  p.history.length=Math.min(24,p.history.length);
  return {ok:true,message:reason,delta,rare};
}
export function reward(result){
  const gates=result.controlled?Math.min(BLOCKADES.length,result.cleanGates):0;
  const route=75*gates,arrival=result.won&&result.controlled?600:0;
  const skill=gates?Math.min(300,result.drifts*15+result.escapes*20+result.nearMisses*10+Math.min(120,(result.customsDown||0)*30)):0;
  return {gates,route,arrival,skill,total:route+arrival+skill};
}
export const recordKey=({model,level})=>[TRANSIT_RULES,model,level].join('/');
export function createCareer(storage,locks=globalThis.navigator?.locks){
  let current=guest(),persistent=false;
  try{
    if(storage){
      const raw=storage.getItem(CAREER_KEY);
      if(raw===null)storage.setItem(CAREER_KEY,JSON.stringify(current));
      const saved=JSON.parse(storage.getItem(CAREER_KEY));
      if(valid(saved)){current=saved;persistent=true;}
    }
  }catch{/* Blocked storage or corrupt data: leave the original intact. */}
  function refresh(){
    if(persistent){
      try{
        const saved=JSON.parse(storage.getItem(CAREER_KEY));
        if(!valid(saved)||saved.id!==current.id)throw Error();
        current=saved;
      }catch{persistent=false;}
    }
    return clone(current);
  }
  async function change(apply){
    const commit=()=>{
      const next=refresh();
      const result=apply(next);
      if(!result.ok)return result;
      if(!valid(next))return fail('Écriture refusée. Profil incohérent.');
      if(persistent){
        try{storage.setItem(CAREER_KEY,JSON.stringify(next));}
        catch{return fail('Stockage plein ou bloqué. Opération annulée.');}
      }
      current=next;
      return result;
    };
    try{return locks?.request?await locks.request(CAREER_KEY,commit):commit();}
    catch{return fail('Profil indisponible. Réessayez.');}
  }
  return {
    get persistent(){return persistent;},get data(){return clone(current);},refresh,
    rename(value){
      return change(p=>{
        const name=typeof value==='string'?value.trim().normalize('NFC'):'';
        if(!validName(name))return fail('2 à 18 caractères. Commencez par une lettre ou un chiffre.');
        p.username=name;return {ok:true,message:'Pseudo enregistré.'};
      });
    },
    act(action,model){
      return change(p=>{
        if(!models.includes(model))return fail('Modèle inconnu.');
        const car=p.cars[model],def=CATALOG[model];
        if(action==='buy'){
          if(car)return fail('Déjà dans le garage.');
          if(p.balance<def.price)return fail('Solde insuffisant.');
          p.cars[model]=vehicle();p.model=model;
          return entry(p,def.name,-def.price);
        }
        if(!car)return fail('Véhicule à acquérir.');
        if(action==='equip'){p.model=model;return {ok:true,message:'Véhicule sélectionné.'};}
        if(action==='gear'&&car.gearOwned){
          car.level=1-car.level;
          return {ok:true,message:car.level?'Boîte courte installée.':'Boîte d’origine installée.'};
        }
        if(action==='toggle'&&car.paintOwned){
          car.paint=!car.paint;
          return {ok:true,message:car.paint?'Cuivre appliqué.':'Peinture d’origine.'};
        }
        if(!Object.hasOwn(PRICES,action))return fail('Action inconnue.');
        if(action==='upgrade'?car.gearOwned:car.paintOwned)return fail('Déjà installé.');
        if(p.balance<PRICES[action])return fail('Solde insuffisant.');
        if(action==='upgrade'){car.level=1;car.gearOwned=true;}
        else car.paint=car.paintOwned=true;
        return entry(p,def.name+(action==='upgrade'?' · Boîte courte':' · Cuivre'),-PRICES[action]);
      });
    },
    begin(){
      return change(p=>{
        const session={id:id(),model:p.model,level:p.cars[p.model].level};
        // Abandoned tabs cannot grow storage forever. Only outstanding tickets
        // can be redeemed, so a replay remains invalid after history eviction.
        p.open=[session,...p.open.slice(0,15)];
        return {ok:true,session:{...session},paint:p.cars[p.model].paint};
      });
    },
    finish(token,r){
      return change(p=>{
        const session=p.open.find(s=>s.id===token);
        if(!session)return fail('Départ inconnu ou déjà comptabilisé.');
        if(r?.rules!==TRANSIT_RULES||r.route!==ROUTE_ID||r.model!==session.model||r.level!==session.level||
          typeof r.won!=='boolean'||!Number.isFinite(r.time)||r.time<=0||!Number.isFinite(r.progress)||
          !Number.isFinite(r.distance)||r.distance<0||r.distance>LENGTH+2||r.progress<0||r.progress>LENGTH+2||
          r.distance>(specs(session.model,session.level).boostSpeed+MODES.collapse.extra)*r.time+1||Math.abs(r.progress-r.distance)>601||
          (r.won&&(r.progress<LENGTH||r.crossings!==1||r.health<=0))||
          ![r.cleanGates,r.drifts,r.escapes,r.nearMisses,r.score,r.customsDown,r.perfects,r.collapses,r.overdrives].every(count)||
          r.score!==Math.max(0,Object.values(r.scoreBreakdown||{}).reduce((a,b)=>a+b,0)))
          return fail('Résultat incompatible. Aucun crédit.');
        p.open=p.open.filter(s=>s.id!==token);
        const car=p.cars[session.model],pay=reward(r);
        car.races++;car.metres+=Math.round(r.distance);p.shortcut ||= r.shortcut===true;
        if(r.won&&r.controlled){
          car.wins++;p.love ||= r.ending==='love';
          const key=recordKey(session),prior=p.records[key];
          p.records[key]={time:Math.min(prior?.time??Infinity,r.time),score:Math.max(prior?.score??0,r.score)};
        }
        const rare=r.won&&r.controlled&&car.wins===1?1:0;
        return {...entry(p,CATALOG[r.model].name+(r.won?' · Arrivée':' · Saisie'),pay.total,token,rare),pay};
      });
    }
  };
}
