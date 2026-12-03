export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const wrap = (value, length) => ((value % length) + length) % length;
export const separation = (a, b, length) => wrap(a - b + length / 2, length) - length / 2;
const heading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const angleDelta = (a, b) => separation(a, b, 2 * Math.PI);

export function buildTrack(config) {
  const anchors = config.points.map(([x, z, y = 0]) => ({x, y, z}));
  const index = i => config.open ? clamp(i,0,anchors.length-1) : wrap(i, anchors.length);
  const tangents = anchors.map((_, i) => heading(anchors[index(i - 1)], anchors[index(i + 1)]));
  const points = [];
  const nodes = [];
  let length = 0;
  anchors.forEach((start, i) => {
    if (config.open && i === anchors.length-1) return;
    const end = anchors[index(i + 1)];
    const chord = Math.hypot(end.x - start.x, end.z - start.z);
    const steps = Math.ceil(chord / 1.7);
    const ax = Math.sin(tangents[i]) * chord * .83;
    const az = Math.cos(tangents[i]) * chord * .83;
    const bx = Math.sin(tangents[index(i + 1)]) * chord * .83;
    const bz = Math.cos(tangents[index(i + 1)]) * chord * .83;
    nodes.push(length);
    for (let j = 0; j <= steps; j++) {
      if (i && j === 0) continue;
      const t = j / steps, t2 = t * t, t3 = t2 * t;
      const a = 2 * t3 - 3 * t2 + 1, b = 1 - a, c = t3 - 2 * t2 + t, d = t3 - t2;
      const slopeA = (end.y - anchors[index(i - 1)].y) * .5;
      const slopeB = (anchors[index(i + 2)].y - start.y) * .5;
      const x = a * start.x + b * end.x + c * ax + d * bx;
      const z = a * start.z + b * end.z + c * az + d * bz;
      const y = a * start.y + b * end.y + c * slopeA + d * slopeB;
      const angle = Math.atan2((6*t2-6*t)*(start.x-end.x)+(3*t2-4*t+1)*ax+(3*t2-2*t)*bx,
        (6*t2-6*t)*(start.z-end.z)+(3*t2-4*t+1)*az+(3*t2-2*t)*bz);
      if (points.length) {
        const last = points.at(-1);
        length += Math.hypot(x - last.x, y - last.y, z - last.z);
      }
      points.push({x, y, z, s:length, angle});
    }
  });

  if (config.open) nodes.push(length);
  const position = s => config.open ? clamp(s,0,length) : wrap(s,length);
  const gap = (a,b) => config.open ? a-b : separation(a,b,length);

  function sample(distance, lateral = 0) {
    const s = position(distance);
    let lo = 0, hi = points.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (points[mid].s <= s) lo = mid;
      else hi = mid;
    }
    const a = points[lo], b = points[hi], t = (s - a.s) / (b.s - a.s);
    const angle = a.angle + angleDelta(b.angle, a.angle) * t;
    return {
      x:a.x + (b.x - a.x) * t - Math.cos(angle) * lateral,
      y:a.y + (b.y - a.y) * t,
      z:a.z + (b.z - a.z) * t + Math.sin(angle) * lateral,
      angle,
      pitch:Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z))
    };
  }
  const wet = config.conditions?.wet ?? config.kind === 'rain';
  const weather = {...config.conditions, wet, rain:config.conditions?.rain ?? Number(config.kind === 'rain')};
  const poster = config.poster && {...config.poster, s:wrap(nodes[config.poster.node]+config.poster.offset,length)};
  const cornerGrip = config.variant ? 13 + 4*clamp((config.grip-.77)/.22,0,1) : wet ? 13 : 17;
  const bends = config.turns.map(({apex, limit, span}) => {
    const s = nodes[apex], entry = position(s-span);
    return {apex:s, entry, exit:position(s+span), span, limit,
      brake100:position(entry-100), brake50:position(entry-50)};
  });
  const between = (s, [a, b]) => config.open ? s >= nodes[a] && s <= nodes[b] : wrap(s - nodes[a], length) <= wrap(nodes[b] - nodes[a], length);
  const counts = Math.ceil(length / 3), stride = length / counts;
  const guide = Array.from({length:counts}, (_, i) => {
    const s = i * stride;
    const curve = angleDelta(sample(s + 10).angle, sample(s - 10).angle) / 20;
    const zone = bends.find(bend => Math.abs(gap(s,bend.apex)) < bend.span);
    const passing = config.passes.some(range => between(s, range)) && Math.abs(curve) < .0022;
    const styleSpeed = zone
      ? zone.limit + Math.pow(Math.abs(gap(s,zone.apex)) / zone.span, 1.5) * 7
      : 65;
    const curveSpeed = Math.sqrt(cornerGrip / Math.max(.001, Math.abs(curve)));
    return {curve, passing, pace:clamp(Math.min(styleSpeed, curveSpeed), 24, 65),
      apexLine:zone ? -Math.sign(curve) * config.width * .29 : 0};
  });
  // Apply a braking envelope backwards, including the seam between laps.
  for (let i = config.open ? counts-2 : 2*counts-1; i >= 0; i--) {
    const here = guide[i % counts], ahead = guide[(i + 1) % counts];
    here.pace = Math.min(here.pace, Math.sqrt(ahead.pace ** 2 + 2 * stride * 10 * config.grip));
  }
  return {...config, weather, poster, length, nodes, bends, sample, gap, finishDistance:config.open ? nodes[config.finishNode] : length,
    guideAt:s => guide[Math.min(counts-1,Math.floor(position(s)/stride))],
    inside:s => config.tunnel ? between(s, config.tunnel) : false};
}
