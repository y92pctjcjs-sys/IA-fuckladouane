import {specs} from '../powertrain.js';

const key='fld.ascension.market.1';
const cars=[
  ['89 GT','C','gt',0,1,[1,1,1,1]],
  ['Éclipse fiscale','B','civil',6,2,[1.05,1,1.05,1.04]],
  ['D-89 Réformée','A','interceptor',14,3,[1.09,1.08,1.06,1.08]],
  ['Minuit XII','S','civil',25,5,[1.23,1.12,1.14,1.12]]
];
const stat=['Accélération','Pointe','Maniabilité','Nitro'];
const labels=['Série','Rare','Épique','Légendaire'];
const colors=['#d4ff67','#64deff','#ce93ff','#ffb04e'];
const fresh=owned=>({owned,cards:0,stars:0,mods:[0,0,0,0]});
const valid=n=>Number.isSafeInteger(n)&&n>=0;
function validSave(p){
  return valid(p?.cash)&&valid(p.day)&&valid(p.id)&&Array.isArray(p.fleet)&&p.fleet.length===cars.length&&
    p.fleet.every(c=>valid(c?.cards)&&typeof c.owned==='boolean'&&valid(c.stars)&&c.stars<=3&&Array.isArray(c.mods)&&
    c.mods.length===4&&c.mods.every(n=>valid(n)&&n<=Math.min(3,c.stars+1)))&&p.fleet[p.id]?.owned;
}
export function market(base={model:'gt',level:0},storage,now=Date.now){
  const first=Math.max(0,cars.findIndex(c=>c[2]===base.model));
  let p={cash:500,day:0,id:first,fleet:cars.map((_,i)=>fresh(!i||first===i))},saved=null;
  try{
    if(storage===undefined)storage=globalThis.localStorage;
    saved=storage?.getItem(key)??null;
    if(saved!==null){const old=JSON.parse(saved);if(!validSave(old))throw Error();p=old}
  }catch{storage=null}
  const day=()=>Math.floor(now()/86400000);
  const receipts=new WeakSet();
  function commit(edit){
    const next=JSON.parse(JSON.stringify(p));
    if(!edit(next)||!validSave(next))return false;
    if(storage){
      try{
        if(storage.getItem(key)!==saved)return false;
        const json=JSON.stringify(next);storage.setItem(key,json);saved=json;
      }catch{return false}
    }
    p=next;return true;
  }
  function car(i=p.id){
    const [name,,model,,,[a,s,h,n]]=cars[i],c=p.fleet[i];
    const level=i===first?base.level:0,b=specs(model,level),[acc,top,handling,nitro]=c.mods;
    const tune={...b,level:[i,level,...c.mods].join('-'),acceleration:b.acceleration*a*(1+acc*.055),
      speed:b.speed*s*(1+top*.029),boostSpeed:b.boostSpeed*n*(1+nitro*.034),
      grip:b.grip*h*(1+handling*.05),steering:b.steering*h*(1+handling*.05)};
    return {name,model,level,tune};
  }
  function finish(r){
    if(r?.state!=='DONE'||receipts.has(r))return '';
    receipts.add(r);
    const prize=120+Math.min(5,r.perfects||0)*20+Math.min(3,r.seals||0)*25
      +(r.hitSerial===0?90:0)+Math.min(4,r.spins||0)*15+(r.gap==='cleared'||r.ramp==='landed'?60:0);
    return commit(q=>{q.cash+=prize;return true})?'+'+prize+' FL$':'GARAGE INDISPONIBLE';
  }
  const cost=(i,j)=>Math.round(75*cars[i][4]*(1+p.fleet[i].mods[j])**1.6);
  const need=i=>Math.max(4,cars[i][3])*Math.max(1,p.fleet[i].stars);
  const daily=()=>[4,2,1,day()%3===0?1:0];
  function act(i,action){
    if(!Number.isInteger(i)||!cars[i])return false;
    return commit(q=>{
      const c=q.fleet[i];
      if(action==='daily'&&day()>p.day){
        q.day=day();daily().forEach((n,j)=>q.fleet[j].cards+=n);return true;
      }
      if(action==='buy'){
        const price=100*cars[i][4]**2;
        if(q.cash<price)return false;
        q.cash-=price;c.cards++;return true;
      }
      if(!c.owned){
        if(action!=='unlock'||c.cards<need(i))return false;
        c.cards-=need(i);c.owned=true;return true;
      }
      if(action==='equip'){q.id=i;return true}
      if(action==='star'&&c.stars>0&&c.stars<3&&c.mods.every(v=>v>=c.stars)&&c.cards>=need(i)){
        c.cards-=need(i);c.stars++;return true;
      }
      if(!Number.isInteger(action)||!stat[action]||c.mods[action]>=Math.min(3,c.stars+1)||q.cash<cost(i,action))return false;
      q.cash-=cost(i,action);c.mods[action]++;
      if(!c.stars&&c.mods.every(v=>v>=1))c.stars=1;
      return true;
    });
  }
  function open(done){panel({car,act,cost,need,daily,done,get data(){return p},today:day,persistent:!!storage})}
  return {car,finish,act,open,get data(){return JSON.parse(JSON.stringify(p))}};
}
function panel(shop){
  let i=shop.data.id;
  const box=document.createElement('dialog');
  box.id='market';
  document.body.append(box);
  const css=`#market{width:min(100%,520px);height:100dvh;max-height:100dvh;max-width:none;padding:max(15px,env(safe-area-inset-top)) 16px max(20px,env(safe-area-inset-bottom));border:0;background:#060916;color:white;overflow:auto;overscroll-behavior:contain}
  #market,#market *{touch-action:pan-y}#market::backdrop{background:#030511cc}
  #market .row{display:flex;align-items:center;justify-content:space-between;gap:6px;margin:9px 0}
  #market button{font-size:12px;padding:8px;letter-spacing:.02em;border-color:#404766}
  #market button:disabled{opacity:.55}
  #market .card{padding:14px;background:linear-gradient(140deg,#172340,#0b0c1e 74%);border:1px solid var(--ink);border-radius:12px}
  #market .ink{color:var(--ink)}#market .chosen{background:var(--ink);color:#060916}
  #market .wide{width:100%;margin-top:8px}
  #market h2{font:italic 1000 29px/1 Arial;letter-spacing:-.05em;margin:10px 0}
  #market .row button{flex:1}
  #market .stat{display:grid;grid-template-columns:1fr 30% 27%;gap:3px;align-items:center;margin:5px 0;font-size:12px;letter-spacing:0}
  #market .rail{height:4px;margin-top:6px;background:#ffffff25;width:90%}
  #market .rail b{display:block;height:100%;background:var(--ink)}
  #market small{letter-spacing:.04em;line-height:1.55}
  #market .funds{position:sticky;top:0;background:#060916;z-index:1}`;
  function draw(error=''){
    const {fleet,cash,id,day}=shop.data,c=fleet[i],d=shop.car(i).tune;
    const [name,rank,,,factor]=cars[i],price=100*factor**2;
    const vals=[d.acceleration,d.speed*3.6,d.steering,d.boostSpeed*3.6];
    const index=Math.round(vals[0]*12+vals[1]+vals[2]*16+vals[3]);
    const btn=(action,text,off=false,cl='')=>'<button class="'+cl+'" data-act="'+action+'" '+(off?'disabled':'')+'>'+text+'</button>';
    const due=day<shop.today();
    const ready=c.mods.every(v=>v>=c.stars);
    box.style.setProperty('--ink',colors[i]);
    box.innerHTML='<style>'+css+'</style><div class="row funds"><strong>GARAGE　/　'+cash+' FL$</strong><div>'+btn('close','RETOUR')+'</div></div>'+
      '<small aria-live="polite">'+(error||(!shop.persistent?'Session temporaire':'Sauvegarde locale · Cartes du jour à 00 h UTC'))+'</small>'+
      btn('daily',due?'RECEVOIR　'+shop.daily().map((n,j)=>cars[j][1]+' ×'+n).join('　'):'LOT DU JOUR REÇU',!due,'wide')+
      '<div class="row">'+cars.map((v,j)=>btn('pick'+j,v[1]+' · '+fleet[j].cards,false,j===i?'chosen':'')).join('')+'</div>'+
      '<div class="card"><small class="ink">CLASSE '+rank+'　/　'+labels[i].toUpperCase()+'　/　INDICE '+index+'</small><h2>'+name+'</h2>'+
      '<div class="row"><span class="ink">'+('★'.repeat(c.stars)+'☆'.repeat(3))+'</span><span>'+c.cards+(c.stars===3?'':' / '+shop.need(i))+' CARTES</span></div>'+
      stat.map((s,j)=>{
        const value=vals[j].toFixed(j===0||j===2?1:0)+[' m/s²',' km/h',' m/s',' km/h'][j];
        const max=c.mods[j]>=Math.min(3,c.stars+1);
        return '<div class="stat"><div>'+s+' · '+c.mods[j]+'<div class="rail"><b style="width:'+Math.min(100,100*vals[j]/[16,230,13,320][j])+'%"></b></div></div><small>'+value+'</small>'+
          btn(j,max?'MAX':shop.cost(i,j)+' FL$',!c.owned||max||cash<shop.cost(i,j))+'</div>';
      }).join('')+
      '<small>'+(c.owned?(c.stars===0?'Monte les quatre pièces au niveau 1 pour la première étoile.':c.stars===3?'Dernière étoile · pièces jusqu’au niveau 3.':'Monte chaque pièce au niveau '+c.stars+' et réunis '+shop.need(i)+' cartes pour la prochaine étoile.'):'Réunis '+shop.need(i)+' cartes pour débloquer cette voiture.')+'</small>'+
      (!c.owned?btn('unlock','DÉBLOQUER · '+shop.need(i)+' CARTES',c.cards<shop.need(i),'wide'):
        (c.stars>0&&c.stars<3?btn('star','ÉTOILE '+(c.stars+1)+' · '+shop.need(i)+' CARTES',!ready||c.cards<shop.need(i),'wide'):'')+
        btn('equip',i===id?'EN PISTE →':'ÉQUIPER →',false,'wide chosen'))+'</div>'+
      (c.stars<3?btn('buy','ACHETER 1 CARTE · '+price+' FL$',cash<price,'wide'):'')+
      '<small>FL$ gagnés à l’arrivée · Les cartes sont consommées au déblocage et aux passages 2 et 3 étoiles.</small>';
  }
  box.addEventListener('click',e=>{
    const a=e.target.closest('button')?.dataset.act;if(!a)return;
    if(a==='close'){box.close();return}
    if(a.startsWith('pick'))i=Number(a.slice(4));
    else if(!shop.act(i,/^\d$/.test(a)?Number(a):a)){draw('Action refusée · Vérifie le stockage ou recharge.');return}
    if(a==='equip'){box.close();return}
    draw();
  });
  box.onclose=()=>{box.remove();shop.done(shop.car())};
  draw();box.showModal();
}
