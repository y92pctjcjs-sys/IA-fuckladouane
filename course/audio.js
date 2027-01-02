import {sectorAt,stageAt} from './track.js?v=fld-route-003';
import {BPM,STEP_SECONDS,scoreEvents,frequency} from './score.js?v=fld-route-003';
import {TAUNTS,synthesizeTaunt,tauntIndex} from './oculaire-taunts.js?v=fld-route-003';
import {victoryPose} from './victory-drive.js?v=oculaire-victory-006';
export {BPM};

// SCN® — render once on sound activation. Each row is a transient:
// start, duration (seconds), initial Hz, final Hz, amplitude. Zero Hz = air.
const IMPULSES={
 standard:[[0,.09,0,0,.22],[.008,.16,180,590,.15]],
 window:[[0,.075,1280,1190,.20],[0,.04,2250,1980,.07]],
 perfect:[[0,.085,0,0,.11],[0,.19,620,1650,.18],[.057,.18,1030,2100,.11]],
 overdrive:[[0,.14,300,75,.22],[0,.11,0,0,.24],[.085,.18,440,110,.25],[.088,.1,0,0,.21]],
 collapse:[[0,.09,1240,270,.22],[.115,.4,142,41,.32],[.115,.31,0,0,.22],[.12,.4,230,1360,.15]],
 takedown:[[0,.09,0,0,.31],[0,.29,175,44,.32],[.009,.25,790,510,.12],[.02,.16,1421,1060,.08],
           [.085,.15,0,0,.20],[.133,.18,325,113,.14],[.195,.06,0,0,.14],[.27,.09,0,0,.09]]
};
const VOICE_LIMIT=96,CUE_LIMIT=3;
function buildCues(context){
 const bank=new Map(),rate=Math.min(context.sampleRate,24000);
 let seed=0x5c0089;
 for(const [name,layers] of Object.entries(IMPULSES)){
  const samples=Math.max(...layers.map(([start,length])=>Math.floor(start*rate)+Math.floor(length*rate)));
  const buffer=context.createBuffer(1,samples,rate),pcm=buffer.getChannelData(0);
  for(const [start,length,from,to,amplitude] of layers){
   const offset=Math.floor(start*rate),count=Math.floor(length*rate);
   let phase=0,air=0;
   for(let i=0;i<count;i++){
    const u=i/count,edge=Math.min(1,i/(.002*rate),(count-1-i)/(.006*rate));
    if(from)phase+=2*Math.PI*(from+(to-from)*u)/rate;
    else{
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     air=.55*air+.45*(seed/2147483648-1);
    }
    pcm[offset+i]+=(from?Math.sin(phase):air)*amplitude*edge*(1-u)**2;
   }
  }
  bank.set(name,buffer);
 }
 return bank;
}

export function engineTone(speed,previousGear=1){
 const limits=[0,10,21,33,46,61,76];let gear=Math.max(1,Math.min(6,previousGear));
 while(gear<6&&speed>limits[gear]+.6)gear++;
 while(gear>1&&speed<limits[gear-1]-2.2)gear--;
 const load=Math.max(0,Math.min(1,(speed-limits[gear-1])/(limits[gear]-limits[gear-1])));
 return {gear,hz:34+load*40+gear*1.5,cutoff:180+load*160};
}
export function createAudio(onInterruption=()=>{},makeContext=()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)(),feedback){
 let eventFX;
 let context,master,musicBus,fxBus,engineBus,engineFilter,compressor,engine,sub,siren,wind,skid,boost,tunnel,tunnelEcho;
 let active=false,userSuspended=false,timer=null,nextTime=0,nextStep=0,lastHit=0,lastSector=-1,lastArrival=false,lastReveal=0,gear=1;
 let latest={state:'MENU',s:0,time:0,speed:0,pressure:0,drifting:false,boosting:false,hitSerial:0};
 let volumes={master:.75,music:.72,effects:.7,engine:.28,engineEnabled:true},noiseBuffer,tauntBuffers=[],lastTaunt=null,tauntCount=0;
 const voices=new Set(),loops=[],cueVoices=new Set();
 let cues=new Map(),lastNitro=0,lastTakedown=0,lastStamp=-Infinity,lastCue=null,cueCount=0,cueBytes=0;
 function smooth(param,value,tau=.08){param.setTargetAtTime(value,context.currentTime,tau);}
 function oscillator(type,bus){
  const node=context.createOscillator(),gain=context.createGain();node.type=type;gain.gain.value=0;node.connect(gain);gain.connect(bus);node.start();loops.push(node,gain);return {node,gain};
 }
 function noiseLoop(filterType,freq){
  const node=context.createBufferSource(),filter=context.createBiquadFilter(),gain=context.createGain();
  node.buffer=noiseBuffer;node.loop=true;filter.type=filterType;filter.frequency.value=freq;gain.gain.value=0;
  node.connect(filter);filter.connect(gain);gain.connect(fxBus);node.start();loops.push(node,filter,gain);return {node,filter,gain};
 }
 function initialize(){
  context=makeContext();master=context.createGain();musicBus=context.createGain();fxBus=context.createGain();engineBus=context.createGain();engineFilter=context.createBiquadFilter();compressor=context.createDynamicsCompressor();
  compressor.threshold.value=-14;compressor.knee.value=16;compressor.ratio.value=5;compressor.attack.value=.008;compressor.release.value=.18;
  musicBus.connect(master);fxBus.connect(master);engineFilter.connect(engineBus);engineBus.connect(master);master.connect(compressor);compressor.connect(context.destination);
  eventFX=feedback?.(context,fxBus);
  engineFilter.type='lowpass';engineFilter.frequency.value=260;engineFilter.Q.value=.45;
  // A quiet stereo echo gives the original arpeggios space without an external reverb file.
  for(const side of [-1,1]){
   const delay=context.createDelay(1),feedback=context.createGain(),lowpass=context.createBiquadFilter(),pan=context.createStereoPanner(),wet=context.createGain();
   delay.delayTime.value=60/BPM*(side<0?.75:1.25);feedback.gain.value=.24;wet.gain.value=.16;pan.pan.value=side*.75;lowpass.type='lowpass';lowpass.frequency.value=2100;
   musicBus.connect(delay);delay.connect(lowpass);lowpass.connect(feedback);feedback.connect(delay);lowpass.connect(wet);wet.connect(pan);pan.connect(master);loops.push(delay,feedback,lowpass,pan,wet);
  }
  const echo=context.createDelay(.4), echoFilter=context.createBiquadFilter();
  tunnelEcho=context.createGain();
  echo.delayTime.value=.117;echoFilter.type='lowpass';echoFilter.frequency.value=1250;tunnelEcho.gain.value=0;
  fxBus.connect(echo);echo.connect(echoFilter);echoFilter.connect(tunnelEcho);tunnelEcho.connect(master);
  loops.push(echo,echoFilter,tunnelEcho);
  noiseBuffer=context.createBuffer(1,context.sampleRate*2,context.sampleRate);const bytes=noiseBuffer.getChannelData(0);
  let random=0x89f1;for(let i=0;i<bytes.length;i++){random=(Math.imul(random,1664525)+1013904223)>>>0;bytes[i]=random/2147483648-1;}
  tauntBuffers=TAUNTS.map((_,i)=>{const data=synthesizeTaunt(i,context.sampleRate),buffer=context.createBuffer(1,data.length,context.sampleRate);buffer.getChannelData(0).set(data);return buffer;});
  cues=buildCues(context);
  for(const buffer of cues.values())cueBytes+=buffer.getChannelData(0).byteLength;
  engine=oscillator('triangle',engineFilter);sub=oscillator('sine',engineFilter);siren=oscillator('sine',fxBus);
  wind=noiseLoop('lowpass',1400);skid=noiseLoop('bandpass',1700);boost=noiseLoop('highpass',600);tunnel=noiseLoop('lowpass',220);
  context.onstatechange=()=>{if(active&&!userSuspended&&['interrupted','suspended'].includes(context.state)){stopTimer();cancelVoices(cueVoices);onInterruption();}};
  // GainNode defaults to unity. Start at the saved levels so a muted track
  // cannot leak its first transient into the delay line during the ramp.
  applyVolumes(true);
 }
 function applyVolumes(initial=false){
  if(!context)return;
  const set=(bus,level)=>{if(initial)bus.gain.value=level;smooth(bus.gain,level);};
  set(master,volumes.master*.65);set(musicBus,volumes.music);set(fxBus,volumes.effects);
  set(engineBus,volumes.engineEnabled?volumes.engine:0);
 }
 function stopTimer(){eventFX?.stop();if(timer!==null){clearInterval(timer);timer=null;}}
 function cancelVoices(group=voices){for(const voice of [...group]){try{voice.source.stop();}catch{}voice.cleanup();}}
 function cue(name,now,side=0){
  const buffer=cues.get(name);
  if(!buffer||cueVoices.size>=CUE_LIMIT||voices.size>=VOICE_LIMIT||volumes.master<=0||volumes.effects<=0)return;
  // Combine a pile-up into a single spatial impact. Do not mask the timing signal.
  if(name==='takedown'){
   if(now-lastStamp<.14||[...cueVoices].filter(v=>v.name==='takedown').length>=CUE_LIMIT-1)return;
   lastStamp=now;
  }
  const source=context.createBufferSource(),pan=context.createStereoPanner();
  source.buffer=buffer;pan.pan.value=Number.isFinite(side)?Math.max(-1,Math.min(1,side))*.62:0;
  source.connect(pan);pan.connect(fxBus);
  const entry={source,name,cleanup(){
   source.onended=null;source.disconnect();pan.disconnect();voices.delete(entry);cueVoices.delete(entry);
  }};
  voices.add(entry);cueVoices.add(entry);source.onended=entry.cleanup;source.start(now);
  lastCue=name;cueCount++;
 }
 function voice(event,time,bus=musicBus){
  if(voices.size>=VOICE_LIMIT-CUE_LIMIT)return;
  const gain=context.createGain(),filter=context.createBiquadFilter(),pan=context.createStereoPanner(),duration=event.duration;
  const noise=['hat','snare','scrape','crash','boost'].includes(event.kind),source=noise?context.createBufferSource():context.createOscillator();
  source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(bus);pan.pan.value=event.pan||0;
  filter.type=noise?'highpass':'lowpass';filter.frequency.value=noise?(event.kind==='hat'?6500:event.kind==='snare'?1700:240):event.kind==='bass'?650:event.kind==='pad'?1450:event.kind==='lead'?1800:3200;
  filter.Q.value=event.kind==='bass'?2:.5;
  if(noise)source.buffer=noiseBuffer;
  else{
   source.type=['pad','lead'].includes(event.kind)?'sawtooth':event.kind==='bass'?'triangle':event.kind==='kick'?'sine':'triangle';
   const hz=frequency(event.midi);source.frequency.setValueAtTime(event.kind==='kick'?140:hz,time);
   if(event.kind==='kick')source.frequency.exponentialRampToValueAtTime(38,time+.14);
   if(event.kind==='pad')source.detune.value=(event.midi%3-1)*7;
   if(event.kind==='lead'){source.detune.value=-4;filter.frequency.setValueAtTime(850,time);filter.frequency.linearRampToValueAtTime(2100,time+.22);}
   if(event.kind==='impact'){source.frequency.setValueAtTime(90,time);source.frequency.exponentialRampToValueAtTime(29,time+.22);}
  }
  const attack=event.kind==='pad'?.32:event.kind==='lead'?.045:.008,release=event.kind==='pad'?.55:event.kind==='lead'?.32:.09;
  gain.gain.setValueAtTime(.0001,time);gain.gain.linearRampToValueAtTime(event.volume,time+attack);gain.gain.exponentialRampToValueAtTime(.0001,time+duration+release);
  const entry={source,cleanup(){source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();voices.delete(entry);}};
  voices.add(entry);source.onended=entry.cleanup;source.start(time);source.stop(time+duration+release+.02);
 }
 function taunt(index,time){
  if(voices.size>=VOICE_LIMIT-CUE_LIMIT||volumes.master<=0||volumes.effects<=0)return;
  const source=context.createBufferSource(),gain=context.createGain();source.buffer=tauntBuffers[index];gain.gain.value=.34;source.connect(gain);gain.connect(fxBus);
  const entry={source,cleanup(){source.disconnect();gain.disconnect();voices.delete(entry);}};voices.add(entry);source.onended=entry.cleanup;
  source.start(time);source.stop(time+TAUNTS[index].duration+.02);lastTaunt=TAUNTS[index].id;tauntCount++;
 }
 function tick(){
  if(!active||context?.state!=='running'||userSuspended)return;
  // Drop late notes after an OS stall; never fire a burst of old beats.
  if(nextTime<context.currentTime-.1){const skipped=Math.ceil((context.currentTime-nextTime)/STEP_SECONDS);nextStep+=skipped;nextTime+=skipped*STEP_SECONDS;}
  let budget=8;
  while(nextTime<context.currentTime+.12&&budget-->0){
   const arrival=Boolean(latest.result?.won),sector=latest.audioSector??sectorAt(latest.s);
   for(const event of scoreEvents(nextStep,sector,latest.pressure,arrival))voice(event,nextTime+event.offset);
   nextStep++;nextTime+=STEP_SECONDS;
  }
 }
 function startTimer(){stopTimer();if(!active||userSuspended||context.state!=='running')return;tick();timer=setInterval(tick,25);}
 function silenceLoops(){if(!context)return;for(const layer of[engine,sub,siren,wind,skid,boost,tunnel])smooth(layer.gain.gain,0,.03);}
 return {get enabled(){return active;},get status(){return !active?'off':context?.state||'off';},
  get diagnostics(){return {voices:voices.size,scheduler:timer!==null,bpm:BPM,step:nextStep,state:context?.state||'uninitialized',engineLevel:volumes.engineEnabled?volumes.engine:0,effectsLevel:volumes.effects,musicLevel:volumes.music,gear,tauntCount,lastTaunt,tauntVariants:TAUNTS.length,tauntBytes:tauntBuffers.reduce((n,b)=>n+b.getChannelData(0).byteLength,0),
   cueCount,lastCue,cueVoices:cueVoices.size,cueBytes};},
  courseCue(offset, city=false){
   if(!active||!context||context.state!=='running'||userSuspended)return;
   const pan=Math.max(-.8,Math.min(.8,-offset));
   for(const [i,midi] of (city?[57,65,69]:[61]).entries())voice({kind:'bell',midi,duration:city?.43:.22,volume:.085,pan},context.currentTime+i*.14,fxBus);
  },
  configure(settings){volumes={...volumes,...settings};if(volumes.master<=0||volumes.effects<=0)cancelVoices(cueVoices);applyVolumes();},
  async toggle(){
   try{
    if(active){active=false;userSuspended=true;stopTimer();cancelVoices();silenceLoops();await context.suspend();return false;}
    if(!context)initialize();active=true;userSuspended=false;nextTime=context.currentTime+.045;await context.resume();startTimer();return true;
   }catch{active=false;stopTimer();return false;}
  },
  suspend(){userSuspended=true;stopTimer();cancelVoices(cueVoices);if(context&&context.state!=='closed')context.suspend().catch(()=>{});},
  async resume(){if(!active||!context)return;userSuspended=false;try{await context.resume();if(nextTime<context.currentTime)nextTime=context.currentTime+.035;startTimer();}catch{userSuspended=true;onInterruption();}},
  reset(){stopTimer();cancelVoices();lastNitro=lastTakedown=cueCount=0;lastStamp=-Infinity;lastCue=null;
   nextStep=0;lastHit=0;lastSector=-1;lastArrival=false;lastReveal=0;gear=1;lastTaunt=null;tauntCount=0;if(context){nextTime=context.currentTime+.045;silenceLoops();}latest={state:'COUNTDOWN',s:0,speed:0,pressure:0,time:0,hitSerial:0,revealSerial:0};},
  update(r){
   // Consume the event even while silent. Enabling sound must not replay an old hit.
   const serial=r.hitSerial||0,hitChanged=serial>lastHit;lastHit=serial;
   const nitroChanged=r.nitroSerial>lastNitro,downChanged=r.takedownSerial>lastTakedown;
   if(nitroChanged)lastNitro=r.nitroSerial;
   if(downChanged)lastTakedown=r.takedownSerial;
   if(r.route)eventFX?.(r,active&&!userSuspended&&volumes.effects>0&&volumes.master>0);
   latest=r;if(!active||!context||context.state!=='running'||userSuspended)return;
   const on=r.state==='RACE',drive=victoryPose(r),departure=Boolean(drive?.departing&&r.state==='ARRIVAL'),fade=departure?Math.exp(-drive.elapsed*.42)*.5:0,now=context.currentTime,tone=engineTone(departure?drive.speed:r.speed,gear);gear=tone.gear;
   smooth(engine.node.frequency,tone.hz,.11);smooth(sub.node.frequency,tone.hz*.5,.14);smooth(engineFilter.frequency,tone.cutoff*(r.climb?.68+.65*r.load:1),.12);
   smooth(engine.gain.gain,on?(r.climb?.014+.017*r.load:.024):.024*fade);smooth(sub.gain.gain,on?.020:.020*fade);
   const inTunnel=r.inTunnel??(stageAt(r.s).kind==='tunnel');
   smooth(wind.gain.gain,on?(inTunnel?.008:.016)*(r.speed/55)**2:0);smooth(wind.filter.frequency,(inTunnel?280:500)+r.speed*(inTunnel?11:24));
   smooth(tunnelEcho.gain,on&&inTunnel?.25:0,.35);
   smooth(skid.gain.gain,on&&r.spin&&!r.airborne?.033:on&&r.drifting?.026*r.driftBlend: r.scraping?.015:0);
   if(on&&nitroChanged)cue(r.nitroCue,now);
   if(on&&downChanged)cue('takedown',now,r.takedownSide);
   const mode=r.propulsion?.mode;
   smooth(boost.filter.frequency,mode==='collapse'?260:mode==='perfect'?1650:mode==='overdrive'?950:600,.045);
   smooth(boost.gain.gain,on&&r.boosting?(mode==='collapse'?.047:mode==='perfect'?.030:.038):0);
   smooth(tunnel.gain.gain,on&&inTunnel?.018:0,.3);
   const proximity=Math.max(0,...(r.cops||[]).filter(c=>c.active&&!c.disabled).map(c=>1-Math.abs(r.s-c.s)/95));
   const sirenGate=(Math.sin(r.time*1.6)>-.3?1:.22);smooth(siren.node.frequency,600+Math.sin(r.time*4.2)*180,.07);smooth(siren.gain.gain,on?.013*proximity*sirenGate:0,.25);
   if(on&&r.revealSerial&&r.revealSerial!==lastReveal){lastReveal=r.revealSerial;for(const [i,n] of [57,64,69].entries())voice({kind:'bell',midi:n,duration:.24,volume:.065},now+i*.085,fxBus);}
   if(hitChanged&&(on||r.state==='INTERCEPTION')){
    const scrape=r.impactKind==='scrape';
    const strength=r.drive&&r.impactKind==='vehicle'&&Number.isFinite(r.impact)?Math.max(.35,Math.min(1,r.impact)):1;
    voice({kind:scrape?'scrape':'crash',midi:0,duration:.16,volume:.13*Math.sqrt(strength)},now,fxBus);
    if(!scrape||!r.drive)voice({kind:'impact',midi:40,duration:.22,volume:.22*strength},now,fxBus);
    if(r.playTaunts!==false)taunt(tauntIndex(r.seed,serial),now+.035);
   }
   const sector=r.audioSector??sectorAt(r.s);if(on&&sector!==lastSector){if(lastSector>=0)for(const [i,n] of[64,67,71].entries())voice({kind:'bell',midi:n,duration:.25,volume:.07},now+i*.09,fxBus);lastSector=sector;}
   if(r.result?.won&&!lastArrival){lastArrival=true;cancelVoices();nextTime=now+.04;nextStep=Math.ceil(nextStep/16)*16;for(const [i,n] of[52,59,64,67].entries())voice({kind:'bell',midi:n,duration:1.8,volume:.08},now+i*.12,fxBus);}
  },
  dispose(){active=false;stopTimer();cancelVoices();tauntBuffers=[];cues.clear();cueBytes=0;for(const node of loops){try{node.stop?.();}catch{}node.disconnect();}if(context){context.onstatechange=null;context.close().catch(()=>{});}}
 };
}
