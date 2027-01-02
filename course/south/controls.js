import {beginSpin} from './spin.js';
import {queueNitro,interruptGesture,TIMING} from '../propulsion.js';

// Sample transitions at the physics clock. A short press between two
// animation frames is still a press. Separate fingers own separate brakes.
export function controls(){
  const held=new Set(),pending=[];
  let buffered=null,down=null,first=null;
  function set(key,on,ms,cancel=false){
    pending.push({key,on,ms,cancel});
  }
  function tap(ms){pending.push({nitro:true,ms})}
  function reset(r){
    held.clear();pending.length=0;buffered=down=first=null;
    interruptGesture(r);r.hold=0;
  }
  function sample(r,now){
    let pulse=false;
    while(pending.length&&pending[0].ms<=now+1e-6){
      const e=pending.shift();
      if(e.nitro){
        first=down=null;
        if(r.phase!=='DRIVE'||r.spin)continue;
        if(!held.size)queueNitro(r,e.ms);
        else if(r.drifting&&r.earned>=6&&!r.turnDirty)buffered=e.ms;
        continue;
      }
      if(e.on){
        if(held.has(e.key))continue;
        if(held.size||r.phase!=='DRIVE'||r.spin)down=first=null;
        else{
          const gap=e.ms-first;
          if(first!==null&&gap>=TIMING.debounce&&gap<=TIMING.double){
            beginSpin(r);down=first=buffered=null;
          }else down=e.ms;
        }
        held.add(e.key);pulse=true;
      }else{
        // Pointer capture loss can follow an ordinary release for the same key.
        if(!held.delete(e.key))continue;
        first=!held.size&&!e.cancel&&down!==null&&e.ms-down<=155?down:null;
        down=null;
        if(e.cancel&&held.size===0)buffered=null;
        if(!held.size&&buffered!==null){
          if(e.ms-buffered<=120&&r.phase==='DRIVE'&&!r.turnDirty)
            queueNitro(r,buffered);
          buffered=null;
        }
      }
    }
    if(r.phase!=='DRIVE')first=down=null;
    if(r.phase!=='DRIVE'||(buffered!==null&&now-buffered>120))buffered=null;
    return held.size>0||pulse;
  }
  return {set,tap,sample,reset,get braking(){return held.size>0}};
}
