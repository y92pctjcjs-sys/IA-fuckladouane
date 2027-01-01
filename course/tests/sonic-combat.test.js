import test from 'node:test';
import assert from 'node:assert/strict';
import {createAudio} from '../audio.js';
import {configureRace,createClock,createRace,emptyInput,hit} from '../simulation.js';
import {queueNitro} from '../propulsion.js';

// Inspect the mono PCM, wiring and start times without needing an audio device.
function rig(t,sampleRate=48000){
 const shots=[],gains=[];
 const param=()=>({value:0,setTargetAtTime(v){this.target=v;},setValueAtTime(){},linearRampToValueAtTime(v){this.peak=v;},exponentialRampToValueAtTime(){}});
 const node=()=>({gain:param(),pan:param(),frequency:param(),detune:param(),Q:param(),delayTime:param(),threshold:param(),
  ratio:param(),attack:param(),release:param(),knee:param(),connect(to){this.to=to;},disconnect(){this.to=null;},
  start(at){if(this.buffer&&!this.loop){this.at=at;shots.push(this);}},stop(at){if(at===undefined)this.onended?.();}});
 const context={
  currentTime:1,state:'suspended',sampleRate,destination:node(),createStereoPanner:node,
  createGain(){const g=node();g.gain.value=1;gains.push(g);return g;},
  createOscillator:node,createBufferSource:node,createDelay:node,createBiquadFilter:node,createDynamicsCompressor:node,
  createBuffer(channels,length,rate){assert.equal(channels,1);const pcm=new Float32Array(length);return {rate,getChannelData:()=>pcm};},
  async suspend(){this.state='suspended';this.onstatechange();},
  async resume(){this.state='running';this.onstatechange();},
  async close(){this.state='closed';}
 };
 let interruptions=0;
 const audio=createAudio(()=>interruptions++,()=>context);
 t.after(()=>audio.dispose());
 const race={state:'RACE',s:160,speed:45,pressure:10,time:4,nitroSerial:0,takedownSerial:0};
 function send(name,side=0){
  if(name==='takedown'){race.takedownSide=side;race.takedownSerial++;}
  else{race.nitroCue=name;race.nitroSerial++;}
  audio.update(race);
 }
 return {context,audio,race,send,shots,gains,interruptions:()=>interruptions};
}

test('a saved mute starts at zero before the first sound reaches the echo',async t=>{
 const {audio,gains}=rig(t,8000);
 audio.configure({master:0,music:0,effects:0,engineEnabled:false});
 await audio.toggle();
 assert.deepEqual(gains.slice(0,4).map(n=>n.gain.value),[0,0,0,0]);
});

test('relative speed shapes the vehicle impact and a wall scrape skips the low thump',async t=>{
 const {audio,gains}=rig(t,8000);
 await audio.toggle();
 const race=Object.assign(configureRace(createRace()),{state:'RACE',playTaunts:false});
 function impact(kind,otherSpeed){
  race.invulnerable=0;race.speed=50;
  assert.ok(hit(race,8,2,kind,otherSpeed));
  const start=gains.length;
  audio.update(race);
  return gains.slice(start).map(g=>g.gain.peak);
 }
 const light=impact('vehicle',45),heavy=impact('vehicle',15);
 assert.ok(light[0]<heavy[0]&&light[1]<heavy[1]);
 assert.equal(impact('scrape').length,1);
});

test('real simulation edges drive SCN once each and avoid stale cues after a slow frame',async t=>{
 const {audio,context,shots}=rig(t,8000);
 await audio.toggle();
 function collect(reserve,taps,hz=60){
  audio.reset();shots.length=0;
  const race=Object.assign(configureRace(createRace()),{state:'RACE',nitro:reserve,cops:[],traffic:[],obstacles:[]});
  const clock=createClock(race,emptyInput),heard=[];
  let next=0;
  for(let i=1;i<=hz;i++){
   const now=i*1000/hz;
   while(next<taps.length&&taps[next]<=now)queueNitro(race,taps[next++]);
   clock.advance(1/hz,now);context.currentTime+=1/hz;
   audio.update(race);audio.update(race);
   if(shots.length>heard.length){heard.push(audio.diagnostics.lastCue);shots.at(-1).onended();}
  }
  assert.equal(heard.length,audio.diagnostics.cueCount);
  return heard;
 }
 assert.deepEqual(collect(100,[0,505]),['standard','window','perfect']);
 assert.deepEqual(collect(100,[0,148]),['standard','collapse']);
 assert.deepEqual(collect(77,[0,172]),['standard','overdrive']);
 assert.deepEqual(collect(100,[0,115],5),['collapse']);
 assert.deepEqual(collect(100,[0,300,550]),['standard']);
 assert.deepEqual(collect(5,[0,180]),[]);
});

test('six bounded SCN signatures are cached once, panned and routed through effects',async t=>{
 const {audio,shots,send,race,context}=rig(t);
 assert.equal(audio.diagnostics.cueBytes,0);
 audio.configure({effects:.42,music:0,engineEnabled:false});
 await audio.toggle();shots.length=0;
 const buffers=new Set(),lengths=new Set();
 for(const name of ['standard','window','perfect','overdrive','collapse','takedown']){
  send(name,-1);
  for(let i=0;i<60;i++)audio.update(race);
  assert.equal(audio.diagnostics.lastCue,name);assert.equal(audio.diagnostics.cueVoices,1);
  assert.equal(shots.length,buffers.size+1);
  const src=shots.at(-1),pcm=src.buffer.getChannelData(0);
  buffers.add(src.buffer);lengths.add(pcm.length);
  assert.equal(src.at,context.currentTime);assert.equal(src.to.to.gain.target,.42);
  assert.equal(src.to.pan.value,name==='takedown'?-.62:0);
  assert.equal(pcm[0],0);assert.equal(pcm.at(-1),0);
  assert.ok(pcm.length/src.buffer.rate<=.53);
  const peak=pcm.reduce((n,x)=>Math.max(n,Math.abs(x)),0);
  assert.ok(peak>.08&&peak<.95,name+' peak '+peak);
  src.onended();assert.equal(audio.diagnostics.cueVoices,0);context.currentTime+=.6;
 }
 assert.equal(lengths.size,6);assert.equal(audio.diagnostics.cueCount,6);
 assert.ok(audio.diagnostics.cueBytes>0&&audio.diagnostics.cueBytes<160000);
 send('standard');assert.equal(shots.at(-1).buffer,shots[0].buffer);
 audio.reset();assert.equal(audio.diagnostics.cueCount,0);assert.equal(audio.diagnostics.voices,0);
 race.nitroSerial=0;race.takedownSerial=0;send('perfect');
 assert.equal(audio.diagnostics.cueCount,1);
});

test('silent, paused and interrupted SCN events cannot replay on reactivation',async t=>{
 const {audio,send,race,context,interruptions}=rig(t,8000);
 send('standard');send('takedown');await audio.toggle();audio.update(race);
 assert.equal(audio.diagnostics.cueCount,0);
 for(const key of ['effects','master']){
  audio.configure({[key]:0});send('window');send('takedown');
  audio.configure({[key]:.7});audio.update(race);assert.equal(audio.diagnostics.cueCount,0);
 }
 send('perfect');audio.suspend();assert.equal(audio.diagnostics.cueVoices,0);
 send('collapse');await audio.resume();audio.update(race);assert.equal(audio.diagnostics.cueCount,1);
 send('overdrive');context.state='interrupted';context.onstatechange();
 assert.equal(interruptions(),1);assert.equal(audio.diagnostics.cueVoices,0);
 send('takedown');await audio.resume();audio.update(race);assert.equal(audio.diagnostics.cueCount,2);
 send('collapse');audio.configure({effects:0});assert.equal(audio.diagnostics.cueVoices,0);
 audio.configure({effects:.8});await audio.toggle();send('perfect');await audio.toggle();audio.update(race);
 assert.equal(audio.diagnostics.cueCount,3);
});

test('pile-ups are coalesced, the timing cue has a reserved voice and the global cap holds',async t=>{
 const {audio,send,race,context}=rig(t,8000);
 await audio.toggle();
 for(let i=0;i<150;i++)audio.courseCue(0,true);
 for(let i=0;i<100;i++)send('takedown',1);
 assert.equal(audio.diagnostics.cueVoices,1);
 context.currentTime+=.15;send('takedown',-1);context.currentTime+=.15;send('takedown',1);
 assert.equal(audio.diagnostics.cueVoices,2);
 send('window');assert.equal(audio.diagnostics.lastCue,'window');
 for(let i=0;i<100;i++)send('standard');
 assert.equal(audio.diagnostics.cueVoices,3);assert.equal(audio.diagnostics.voices,96);
 audio.suspend();await audio.resume();audio.update(race);
 assert.equal(audio.diagnostics.cueVoices,0);assert.equal(audio.diagnostics.cueCount,3);
 audio.reset();race.nitroSerial=race.takedownSerial=0;
 send('standard');send('collapse');send('takedown',1);
 assert.equal(audio.diagnostics.lastCue,'takedown');assert.equal(audio.diagnostics.cueCount,3);
});
