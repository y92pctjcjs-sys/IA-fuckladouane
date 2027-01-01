// node course/tools/transit-pilot.mjs
// CPU-only. All cars, purchases and receipts use an ephemeral career; no live storage.
// The AI reads world state at the fixed tick. It does not measure human play or input latency.
import assert from 'node:assert/strict';
import {configureRace,createRace,createClock,emptyInput,start,FIXED_DT} from '../simulation.js';
import {createCareer,recordKey,CATALOG,PRICES,reward} from '../career.js';
import {BLOCKADES,LENGTH} from '../track.js';
import {SHORTCUT,drivingCurvature} from '../route-options.js';
import {driver} from './driver.mjs';
import {sweptContact} from '../contacts.js';
import {randomFor} from '../pursuit.js';

// Cross-check continuous detection independently. Membership in an open box
// cannot change between two consecutive border intersections.
function checkSweeps(seed,trials){
  const random=randomFor(seed);
  let contacts=0;
  for(let i=0;i<trials;i++){
    const s=(random()-.5)*60,x=(random()-.5)*20;
    const endS=i%11===0?s:(random()-.5)*60,endX=i%7===0?x:(random()-.5)*20;
    const l=2+random()*3,w=1+random()*2,ds=endS-s,dx=endX-x;
    const cuts=[0,1];
    for(const [a,d,h] of [[s,ds,l],[x,dx,w]]){
      if(!d)continue;
      for(const edge of [-h,h]){
        const t=(edge-a)/d;
        if(t>0&&t<1)cuts.push(t);
      }
    }
    cuts.sort((a,b)=>a-b);
    const touched=cuts.some((cut,k)=>{
      if(!k)return false;
      const t=(cuts[k-1]+cut)/2;
      return Math.abs(s+t*ds)<l&&Math.abs(x+t*dx)<w;
    });
    assert.equal(sweptContact(s,x,endS,endX,l,w),touched,'sweep '+i);
    if(touched)contacts++;
  }
  return {seed,trials,contacts};
}

const seeds=[1,37,96];
function aim(r,x){
  return -Math.max(-1,Math.min(1,(x-r.x)*.38-r.vx*.12+drivingCurvature(r)*r.speed*r.speed*.065));
}
function pilot(r,profile){
  let secondTap=-1;
  return ()=>{
    if(r.state!=='RACE'||profile==='straight')return emptyInput();
    const input=driver(r,profile!=='trafficOnly');
    if(profile==='driver'||profile==='trafficOnly')return input;
    if(profile==='forest'){
      if(!r.shortcutUsed&&r.s>SHORTCUT.entry-180&&r.s<SHORTCUT.entry){
        input.steer=aim(r,SHORTCUT.offset);input.nitro=false;
      }
      return input;
    }
    input.nitro=false;
    if(profile==='timed'||profile==='pursuit'){
      // Prefer line and braking over a bonus. A second press is a single fixed tick.
      const clear=!r.branch&&!BLOCKADES.some(b=>b.s>r.s-10&&b.s-r.s<180);
      const mode=r.propulsion.mode;
      if(profile==='pursuit'&&clear&&(r.nitro===100||mode==='standard'||mode==='collapse')){
        const target=r.cops.find(c=>!c.disabled&&c.s>r.s-3&&c.s-r.s<75);
        if(target){input.steer=aim(r,target.x);input.brake=false;}
      }
      if(mode==='standard'&&r.time>=secondTap&&secondTap>=0){
        input.nitro=true;secondTap=-1;
      }else if(mode==='idle'&&r.speed>32&&clear&&!input.brake){
        const trigger=profile==='timed'?r.nitro>=60:
          r.nitro===100&&r.cops.some(c=>!c.disabled&&c.s>r.s&&c.s-r.s<48);
        if(trigger){
          input.nitro=true;
          const quick=profile==='pursuit'||(r.nitro<100&&r.s>LENGTH/2);
          secondTap=r.time+(quick ? .16 : .58);
        }
      }
    }
    return input;
  };
}

function simulate({model,level},seed,profile,hz=60){
  const r=configureRace(createRace(()=>'escape',seed),{model,level});
  const read=pilot(r,profile),modes={};
  let health=100,hits=0;
  const clock=createClock(r,()=>{
    assert.ok(r.nitro>=0&&r.nitro<=100&&Number.isFinite(r.speed)&&Number.isFinite(r.x));
    assert.ok(r.health>=0&&r.health<=health);
    if(r.health<health)assert.ok(r.hitSerial>hits,'unreported damage');
    health=r.health;hits=r.hitSerial;
    const mode=r.propulsion.mode;
    if(r.state==='RACE')modes[mode]=(modes[mode]||0)+1;
    return read();
  });
  start(r);
  for(let n=0;n<hz*420&&r.state!=='RESULTS';n++)clock.advance(1/hz);
  assert.equal(r.state,'RESULTS',model+' '+profile+' '+seed+' timed out');
  const result=r.result;
  assert.ok(result.distance>0&&result.distance<=LENGTH+1);
  assert.ok(result.cleanGates<=BLOCKADES.length);
  assert.ok(r.customsDown<=r.takedownSerial);
  if(result.won){
    assert.equal(result.progress,LENGTH);
    assert.equal(result.crossings,1);
    assert.ok(result.controlled&&result.health>0);
  }
  if(profile==='straight'||profile==='coast'||profile==='trafficOnly'){
    assert.deepEqual(Object.keys(modes),['idle']);
    assert.equal(r.nitro,100);
  }
  if(profile==='straight'){
    assert.equal(result.controlled,false);
    assert.equal(reward(result).total,0);
  }
  if(profile==='forest')assert.equal(result.shortcut,true);
  return {result,modes,hits:r.hitSerial,down:r.takedownSerial,customs:r.customsDown};
}

const sweeps=checkSweeps(19012027,50000);
const memory=new Map();
const storage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
const career=createCareer(storage);
const runs=[];
let credits=0,debits=0;
async function spend(action,model,cost){
  const receipt=await career.act(action,model);
  assert.ok(receipt.ok,receipt.message);
  debits+=cost;
  assert.equal(career.data.balance,credits-debits);
}
async function run(profile,seed,replay=false){
  const before=career.data,{session}=await career.begin();
  const {model,level}=session;
  const actual=simulate(session,seed,profile);
  if(replay)for(const hz of [30,144])assert.deepEqual(simulate(session,seed,profile,hz),actual);
  const {result:r,modes,hits,down,customs}=actual;
  const receipt=await career.finish(session.id,r);
  assert.ok(receipt.ok,receipt.message);
  assert.equal(receipt.delta,reward(r).total);
  assert.equal(receipt.pay.route,r.controlled?r.cleanGates*75:0);
  assert.equal(receipt.pay.arrival,r.won&&r.controlled?600:0);
  credits+=receipt.delta;
  const after=career.data,car=after.cars[model];
  assert.equal(after.balance,credits-debits);
  assert.equal(after.history[0].reference,session.id);
  assert.equal(after.history[0].balance,after.balance);
  assert.equal(car.races,before.cars[model].races+1);
  assert.equal(car.wins,before.cars[model].wins+Number(r.won&&r.controlled));
  assert.equal(car.metres,before.cars[model].metres+Math.round(r.distance));
  assert.equal(after.rare,Object.values(after.cars).filter(c=>c.wins>0).length);
  if(r.won)assert.ok(after.records[recordKey(session)].score>=r.score);
  const reloaded=createCareer(storage);
  assert.equal((await reloaded.finish(session.id,r)).ok,false);
  assert.deepEqual(reloaded.data,after);
  runs.push({profile,seed,model,level,won:r.won,seconds:+r.time.toFixed(3),
    metres:Math.round(r.distance),health:r.health,hits,down,customs,score:r.score,
    gates:r.cleanGates,FL$:receipt.delta,visas:receipt.rare,modes});
}

// Replay the original 18 expert drives. Both gearing options and both extra
// cars must be accessible using actual in-game credits from previous drives.
for(const model of ['gt','civil','interceptor']){
  if(model!=='gt')await spend('buy',model,CATALOG[model].price);
  for(const seed of seeds)await run('driver',seed);
  for(const profile of ['trafficOnly','straight','forest'])await run(profile,37);
  await spend('upgrade',model,PRICES.upgrade);
  for(const seed of seeds)await run('driver',seed);
}
await spend('equip','gt',0);
await spend('gear','gt',0);
await spend('paint','gt',PRICES.paint);
for(const profile of ['coast','timed','pursuit'])
  for(const seed of seeds)await run(profile,seed,profile==='timed'&&seed===37);

const summary={kind:'AUTOMATED_FIXED_STEP_CPU',step:FIXED_DT,sweeps,credits,debits,
  balance:career.data.balance,visas:career.data.rare,attempts:runs.length,
  hits:runs.reduce((n,r)=>n+r.hits,0),takedowns:runs.reduce((n,r)=>n+r.down,0),
  customs:runs.reduce((n,r)=>n+r.customs,0),
  wins:runs.filter(x=>x.won).length,matchedHz:[30,60,144],replayed:'timed/gt/0/37'};

for(const mode of ['standard','perfect','overdrive','collapse'])
  assert.ok(runs.some(r=>r.modes[mode]),'mode never reached: '+mode);
assert.ok(runs.some(r=>r.customs>0),'no customs takedown');
assert.ok(runs.some(r=>r.hits>0),'no impacts');
for(const model of Object.keys(CATALOG))assert.ok(career.data.cars[model].wins>0,'no win observed: '+model);
console.log(JSON.stringify({summary,runs},null,2));
