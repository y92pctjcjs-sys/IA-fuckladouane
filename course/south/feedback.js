// Short mechanical transients. Build once on first use, then reuse PCM.
// Layers = offset, length, start/end Hz (zero for filtered air), peak.
const layers={
  spin:[[0,.32,0,0,.12],[.015,.19,620,170,.056],[.11,.16,0,0,.09]],
  land:[[0,.18,148,42,.16],[0,.055,0,0,.11],[.053,.11,88,49,.06]],
  clean:[[0,.045,0,0,.06],[0,.17,460,1720,.10],[.01,.12,890,2450,.04]],
  turn:[[0,.062,1280,790,.12],[.09,.054,1280,790,.10]]
};
function render(context,name){
  const rate=Math.min(24000,context.sampleRate);
  // A landing and a successful aerial spin commonly occupy one physics step.
  const parts=name==='aerial'?[...layers.land,...layers.clean.map(([t,...rest])=>[t+.078,...rest])]:layers[name];
  const size=Math.ceil(rate*Math.max(...parts.map(([t,len])=>t+len)));
  const buffer=context.createBuffer(1,size,rate),data=buffer.getChannelData(0);
  let seed=89,air=0;
  for(const [t,len,start,end,level] of parts){
    const offset=Math.floor(t*rate),length=Math.floor(len*rate);
    let phase=0;
    for(let i=0;i<length;i++){
      const u=i/length,edge=Math.min(1,i/(.004*rate),(length-1-i)/(.012*rate));
      if(start)phase+=Math.PI*2*(start+u*(end-start))/rate;
      else{
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        air=.61*air+.39*(seed/2147483648-1);
      }
      data[offset+i]+=edge*level*(1-u)*(start?Math.sin(phase):air);
    }
  }
  return buffer;
}

export function feedback(context,fxBus){
  const bank=new Map();
  let race,spin,land,completed,warned,voice;
  function stop(){
    if(!voice)return;
    const {source,pan}=voice;
    source.onended=null;
    try{source.stop()}catch{}
    source.disconnect();pan.disconnect();voice=null;
  }
  function play(name,side=0){
    stop();
    if(!bank.has(name))bank.set(name,render(context,name));
    const source=context.createBufferSource(),pan=context.createStereoPanner();
    source.buffer=bank.get(name);pan.pan.value=side*.58;
    source.connect(pan);pan.connect(fxBus);
    voice={source,pan};
    source.onended=()=>{
      source.disconnect();pan.disconnect();
      if(voice?.source===source)voice=null;
    };
    source.start(context.currentTime);
  }
  function update(r,enabled=true){
    if(!r.route)return;
    if(r!==race){
      stop();race=r;spin=null;land=-1;completed=0;warned=-1;
    }
    const initiated=r.spin&&r.spin!==spin;
    const landed=r.landTime>=0&&r.landTime!==land;
    const earned=r.spins>completed;
    spin=r.spin;land=r.landTime;completed=r.spins??0;
    let side=0;
    if(r.climb){
      const turn=r.route.turns().find(t=>t.start>r.s);
      if(turn&&turn.start>warned){
        const distance=r.route.distanceAt(turn.start)-r.route.distanceAt(r.s);
        const limit2=14*turn.grip/Math.abs(turn.k);
        const brakeMetres=Math.max(0,(r.speed*r.speed-limit2)/(2*r.drive.braking*turn.grip));
        if(distance<=Math.max(1.7*r.speed,brakeMetres+.75*r.speed)){
          warned=turn.start;side=Math.sign(turn.k);
        }
      }
    }
    // Consume edges even while muted or suspended. Never replay a stale cue.
    if(!enabled||context.state!=='running'||r.state!=='RACE'||r.phase!=='DRIVE'){
      stop();return;
    }
    if(landed)play(earned?'aerial':'land');
    else if(earned)play('clean');
    else if(side)play('turn',side);
    else if(initiated)play('spin',spin.direction);
  }
  update.stop=stop;
  return update;
}
