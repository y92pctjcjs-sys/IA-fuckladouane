import {clamp, separation} from './track.js';

export const skillLevels = [
  {name:'Découverte', pace:.88, cruise:50, reaction:.38},
  {name:'Sport', pace:.98, cruise:58, reaction:.24},
  {name:'Expert', pace:1.10, cruise:64, reaction:.15}
];

export function draft(car, pack, track) {
  if (!track.guideAt(car.s).passing || car.speed < 23) return 0;
  let wake = 0;
  for (const other of pack) {
    if (other === car) continue;
    const gap = separation(other.s, car.s, track.length);
    const offset = Math.abs(other.x - car.x);
    if (gap > 5 && gap < 45 && offset < 1.65 && other.speed > 20) {
      wake = Math.max(wake, (1 - (gap - 5) / 40) * (1 - offset / 1.65));
    }
  }
  return wake;
}

function canMove(car, lane, pack, track, yielding = false) {
  for (const other of pack) {
    if (other === car) continue;
    const gap = separation(other.s, car.s, track.length);
    const movingAway = (car.x - other.x) * (lane - car.x) >= 0 &&
      Math.abs(other.x - lane) > Math.abs(other.x - car.x) + .08;
    const slowTrailer = gap < -4.6 && other.speed < 3 && other.speed <= car.speed + .45;
    if (yielding && (movingAway || slowTrailer)) continue;
    const inLane = Math.abs(other.x - lane) < 2.45;
    if (inLane && gap > -6 && gap < 9) return false;
    const projected = gap + (other.speed - car.speed) * .85;
    if (inLane && Math.min(gap, projected) < 13 && Math.max(gap, projected) > -10) return false;
    // Keep an occupied intermediate lane clear while crossing it.
    if (other.x > Math.min(lane, car.x) - 1.7 && other.x < Math.max(lane, car.x) + 1.7 &&
        gap > -6 && gap < 7 && Math.abs(other.x - car.x) > 1.2) return false;
  }
  return true;
}

export function drivePilot(car, race, dt) {
  const {track, settings, pack, skill, time} = race;
  const guide = track.guideAt(car.s + 4);
  const nose = track.guideAt(car.s + 27);
  const variation = car.temperament + Math.sin(car.s * .017 + car.id * 2.5) * .7;
  const wake = draft(car, pack, track) * settings.wake;
  let target = Math.min(guide.pace * skill.pace * (track.pilotPace ?? 1), skill.cruise + variation + wake * 9);
  let lead = null, gap = 64, parked = null, parkedGap = 54;
  for (const other of pack) {
    if (other === car) continue;
    const distance = separation(other.s, car.s, track.length);
    if (distance > -8 && distance < 54 && other.s > 10 && other.speed < 2.3 &&
        (other === race.player || (parked !== race.player && distance < parkedGap))) {
      parked = other;
      parkedGap = distance;
    }
    if (distance > 0 && distance < gap && Math.abs(other.x - car.x) < 2.5) {
      lead = other;
      gap = distance;
    }
  }
  car.cooldown -= dt;
  if (car.cooldown <= 0) {
    car.cooldown = skill.reaction;
    const emergency = parked ?? (lead && lead.speed < 8 && gap < Math.max(34, car.speed * 1.5) ? lead : null);
    const pass = lead && guide.passing && nose.passing && gap < 21 + settings.aggression * .42 &&
      target > lead.speed + 3.7 - settings.aggression * .024 + (car.id % 3) * .35;
    if (emergency) {
      const edge = track.width - 1.35;
      const side = Math.sign(car.x - emergency.x) || car.preferred;
      const candidates = [side * edge, -side * edge, 0].filter(lane => Math.abs(lane - emergency.x) > 2.5);
      const safe = candidates.find(lane => Math.abs(lane - car.x) < .3 || canMove(car,lane,pack,track,true));
      if (safe !== undefined) car.aim = safe;
      else car.aim = car.x;
      car.passLane = null;
    } else {
      if (car.passLane !== null && (!canMove(car,car.passLane,pack,track) ||
          (time > car.commitUntil && !pass))) car.passLane = null;
      const laneStep = track.width * .49;
      if (car.passLane === null && pass) {
        const lanes = [car.preferred * laneStep,-car.preferred * laneStep,0].filter(lane =>
          Math.abs(lane-car.x)>1.8 && Math.abs(lane-lead.x)>2.55);
        car.passLane = lanes.find(lane => canMove(car,lane,pack,track)) ?? null;
        car.commitUntil = time + 1.7;
      }
      const normal = guide.passing ? car.preferred * laneStep * .53 :
        guide.apexLine + car.preferred * Math.min(1.45,track.width*.24);
      const desired = car.passLane ?? normal;
      car.aim = canMove(car,desired,pack,track) ? desired : car.x;
    }
  }
  if (lead) {
    const safeGap = 5.2 + car.speed * .15;
    target = Math.min(target, Math.max(0, lead.speed + (gap - safeGap) * .75));
  }
  const emergencyBrake = parked && parkedGap >= 0 && Math.abs(parked.x-car.x) < 2.15;
  if (emergencyBrake) target = Math.min(target,Math.max(0,(parkedGap-5)*.8));
  car.braking = target < car.speed - 2;
  const braking = (emergencyBrake ? 33 : 20) * track.grip;
  car.speed += clamp(target - car.speed, -dt * braking, dt * (10.3 + wake * 2));
  let move = clamp((car.aim - car.x) * .9, -3.4, 3.4);
  if (parked && Math.abs(parkedGap) < 4.05) {
    const nextOffset = Math.abs(parked.x - car.x - move*dt);
    if (nextOffset < 2 && nextOffset < Math.abs(parked.x-car.x)) move = 0;
  }
  car.x += move * dt;
  car.steer = move / 8;
  if (parked && parkedGap > 0 && Math.abs(parked.x - car.x) < 2) {
    car.speed = Math.min(car.speed,Math.max(0,parkedGap-4.05)/dt);
  }
  car.s += car.speed * dt;
}
