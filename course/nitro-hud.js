import {TIMING} from './propulsion.js?v=genesis-7a';

export function indicator(r){
  const p=r.propulsion,ms=p.elapsed*1000;
  if(p.mode==='standard'&&p.first!==null&&ms<=TIMING.close){
    return {key:ms>=TIMING.open?'window':'armed',label:ms>=TIMING.open?'TAPEZ MAINTENANT':'VISEZ LE BLEU',cursor:ms/TIMING.close};
  }
  if(p.mode==='idle'&&r.nitro>=100-1e-8)return {key:'full',label:'×2  COLLAPSE'};
  const labels={idle:'×2  OVERDRIVE',standard:'NITRO',perfect:'PERFECT NITRO',overdrive:'OVERDRIVE',
    collapse:'COLLAPSE',depleted:'RÉSERVE VIDE',recovery:'RECHARGE'};
  return {key:p.mode,label:labels[p.mode]};
}

// Only animate the timing strip every frame. Avoid laying out text at 120 Hz.
export function createNitroHud(get){
  const strip=get('boostStrip'),label=get('boostState'),button=get('nitroButton'),hint=get('tapHint'),
    marker=get('timingMark'),fuel=get('fuel'),value=get('nitroValue'),meter=get('nitro');
  strip.style.setProperty('--window-start',100*TIMING.open/TIMING.close+'%');
  let lastKey='',lastAmount=-1;
  return function paint(r){
    const status=indicator(r),amount=Math.floor(r.nitro+1e-8);
    if(lastKey!==status.key){
      lastKey=status.key;
      strip.dataset.state=button.dataset.state=status.key;
      label.textContent=status.label;
      hint.textContent=status.key==='window'?'TAPEZ !':status.key==='full'?'×2 MAX':status.key==='idle'?'×2':'';
    }
    if(status.cursor!==undefined)marker.style.left=(100*status.cursor).toFixed(2)+'%';
    if(lastAmount!==amount){
      lastAmount=amount;value.textContent=String(amount);meter.value=amount;
      fuel.style.transform='scaleX('+r.nitro/100+')';
      strip.classList.toggle('ending',amount<=12&&r.boosting);
    }
  };
}
