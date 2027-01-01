// Standard mapping. Sample once per animation frame, not once per physics tick.
export function readPad(pad){
  const button=n=>!!pad.buttons[n]?.pressed;
  const x=Number.isFinite(pad.axes[0])?Math.min(1,Math.max(-1,pad.axes[0])):0;
  const stick=Math.abs(x)<=.15?0:Math.sign(x)*(Math.abs(x)-.15)/.85;
  return {steer:Number(button(15))-Number(button(14))||stick,brake:button(6)||button(1),
    drift:button(2),nitro:button(0),pause:button(9),accept:button(0),back:button(1),
    next:button(13)||button(15)||pad.axes[1]>.6||x>.6,
    prev:button(12)||button(14)||pad.axes[1]<-.6||x<-.6};
}
export function attachController(state,togglePause,onInspect,onNitro){
  let last=null,index=null,active=null,armed=false;
  function clear(){last=active=null;armed=false;}
  function navigate(action){
    const modal=document.querySelector('dialog[open]');
    const root=modal||document;
    const items=[...root.querySelectorAll('button:enabled,a[href],select,input')].filter(el=>el.getClientRects().length);
    if(!items.length)return;
    const selected=items.indexOf(document.activeElement);
    const primary=items.find(el=>['start','resume','replay','drive'].includes(el.id));
    const first=items.includes(primary)?primary:items[0];
    if(action==='accept'){
      const el=items[selected]||first;
      if(el.matches('select')){
        el.selectedIndex=(el.selectedIndex+1)%el.options.length;
        el.dispatchEvent(new Event('change'));
      }else if(el.matches('input[type=range]')){
        if(+el.value>=+el.max)el.value=el.min;else el.stepUp(5);
        el.dispatchEvent(new Event('input'));
      }else el.click();
    }else if(action==='back'){
      if(modal)modal.close('cancel');
      else if(state()==='PAUSE')togglePause();
      else document.querySelector('.back,.brand')?.click();
    }else{
      const move=action==='next'?1:-1;
      const focus=selected<0?first:items[(selected+items.length+move)%items.length];
      focus.focus();focus.scrollIntoView({block:'nearest'});
    }
  }
  function poll(){
    if(document.hidden||!document.hasFocus()){clear();return;}
    let pad;
    try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected&&p.mapping==='standard');}
    catch{clear();return;}
    if(!pad){
      if(index!==null&&['COUNTDOWN','RACE'].includes(state()))togglePause();
      index=null;clear();return;
    }
    if(index!==pad.index){index=pad.index;clear();}
    const now=readPad(pad);
    if(!armed){
      if(!Object.values(now).some(Boolean))armed=true;
      return;
    }
    const edge=k=>now[k]&&!last?.[k];
    const dialog=document.querySelector('dialog[open]');
    if(!dialog&&state()==='GARAGE')onInspect?.(pad.axes[2]||0,pad.axes[3]||0);
    const driving=['RACE','COUNTDOWN','ARRIVAL','INTERCEPTION'].includes(state());
    active=driving&&!dialog?now:null;
    if(!dialog&&state()==='RACE'&&edge('nitro'))onNitro?.(performance.now());
    if(edge('pause')&&!dialog&&(driving||state()==='PAUSE')){
      togglePause();clear();return;
    }
    if(!driving||dialog){
      const action=['back','accept','next','prev'].find(edge);
      if(action){navigate(action);clear();return;}
    }
    last=now;
  }
  return {poll,clear,merge(input){
    if(!active)return input;
    return {steer:input.steer||active.steer,brake:input.brake||active.brake,
      drift:input.drift||active.drift,nitro:input.nitro||active.nitro};
  }};
}
