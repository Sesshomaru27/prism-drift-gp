// Kart physics and AI drivers. A kart is a point with velocity, heading
// and a drift state; grip pulls velocity toward heading, drift loosens it
// and charges a boost. AI karts chase a point on the racing line whose
// lateral offset wobbles per driver, brake for curvature, and rubber-band
// gently so the pack stays a race instead of a parade.
import { nearest, pointAt, TRACK_LEN, ROAD_HALF, SHORTCUT } from './track.js';

export const RACERS = [
  { name: 'YOU', color: '#ff4757', skill: 1.0 },
  { name: 'MIO', color: '#ffa502', skill: 0.97 },
  { name: 'KAI', color: '#2ed573', skill: 0.95 },
  { name: 'ZED', color: '#1e90ff', skill: 0.96 },
  { name: 'PIP', color: '#eccc68', skill: 0.92 },
  { name: 'NOVA', color: '#a55eea', skill: 0.98 },
  { name: 'REX', color: '#ff6b81', skill: 0.93 },
  { name: 'IVY', color: '#7bed9f', skill: 0.94 },
];

export function makeKart(i, gridS) {
  const row = Math.floor(i / 2), col = i % 2;
  const start = pointAt(gridS - row * 64, col === 0 ? -38 : 38);
  return {
    i, name: RACERS[i].name, color: RACERS[i].color, skill: RACERS[i].skill,
    x: start.x, y: start.y, vx: 0, vy: 0, angle: start.angle,
    idx: start.idx, s: gridS - row * 64, lap: 1, progress: -row * 64,
    speed: 0, drift: 0, driftDir: 0, boost: 0, spin: 0, item: null,
    finished: 0, offroad: false, wobble: (i * 1.7) % 6.28, itemTimer: 2 + i,
    bestLap: 0, lapStart: 0,
  };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function angDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export function stepKart(k, input, dt, raceTime) {
  const near = nearest(k.x, k.y, k.idx);
  k.idx = near.idx;
  const frac = near.s / TRACK_LEN;
  const inShortcut = frac > SHORTCUT.from && frac < SHORTCUT.to;
  k.offroad = near.dist > ROAD_HALF && !inShortcut;
  // Lap / progress from unwrapped arc length.
  let ds = near.s - k.s;
  if (ds < -TRACK_LEN / 2) ds += TRACK_LEN;
  if (ds > TRACK_LEN / 2) ds -= TRACK_LEN;
  k.progress += ds; k.s = near.s;
  const lapNow = Math.floor(k.progress / TRACK_LEN) + 1;
  if (lapNow > k.lap && !k.finished) {
    const lt = raceTime - k.lapStart;
    if (k.lapStart > 0 && (!k.bestLap || lt < k.bestLap)) k.bestLap = lt;
    k.lapStart = raceTime;
    k.lap = lapNow;
  }

  if (k.spin > 0) {
    k.spin -= dt;
    k.angle += dt * 11;
    k.vx *= Math.pow(0.25, dt); k.vy *= Math.pow(0.25, dt);
    k.x += k.vx * dt; k.y += k.vy * dt;
    k.speed = Math.hypot(k.vx, k.vy);
    return;
  }

  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  let vf = k.vx * fx + k.vy * fy;          // forward speed
  let vl = -k.vx * fy + k.vy * fx;         // lateral slide
  const topSpeed = (k.offroad ? 215 : 430) * (k.boost > 0 ? 1.45 : 1);
  if (input.throttle) vf += (k.boost > 0 ? 520 : 340) * dt;
  if (input.brake) vf -= (vf > 12 ? 460 : 190) * dt;
  vf -= vf * (k.offroad ? 0.9 : 0.32) * dt;
  vf = clamp(vf, -130, topSpeed);
  if (k.boost > 0) k.boost -= dt;

  // Steering scales with speed; drifting turns harder and slides.
  const steerAuthority = clamp(Math.abs(vf) / 190, 0, 1) * Math.sign(vf || 1);
  const wantDrift = input.drift && Math.abs(vf) > 210 && input.steer !== 0;
  if (wantDrift && k.drift === 0) k.driftDir = input.steer;
  if (wantDrift) k.drift = Math.min(1.6, k.drift + dt);
  else if (k.drift > 0) {
    if (k.drift > 0.55) k.boost = Math.max(k.boost, 0.55 + k.drift * 0.45);
    k.drift = 0; k.driftDir = 0;
  }
  const turnRate = (k.drift > 0 ? 2.55 : 1.95) * steerAuthority;
  k.angle += input.steer * turnRate * dt;
  if (k.drift > 0) k.angle += k.driftDir * 0.55 * dt * steerAuthority;

  const grip = k.drift > 0 ? 2.1 : 9.5;
  vl *= Math.exp(-grip * dt);
  if (k.drift > 0) vl += k.driftDir * 130 * dt;
  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx = nfx * vf - nfy * vl;
  k.vy = nfy * vf + nfx * vl;
  k.x += k.vx * dt; k.y += k.vy * dt;
  k.x = clamp(k.x, 30, 2370); k.y = clamp(k.y, 30, 1570);
  k.speed = vf;
}

// AI: aim at a lookahead point on the line, offset per driver.
export function aiInput(k, playerProgress, dt, rng) {
  const look = 150 + Math.abs(k.speed) * 0.55;
  const lat = Math.sin(k.wobble + k.progress * 0.00045) * 46;
  const target = pointAt(k.s + look, lat);
  const want = Math.atan2(target.y - k.y, target.x - k.x);
  const diff = angDiff(want, k.angle);
  // Rubber-band: trailing AI gets a little pace, leaders ease off.
  const gap = playerProgress - k.progress;
  const pace = clamp(1 + gap * 0.000012, 0.94, 1.07) * k.skill;
  const curveBrake = target.curve > 0.55 ? 0.62 : target.curve > 0.3 ? 0.8 : 1;
  const cruise = 430 * pace * curveBrake;
  return {
    steer: clamp(diff * 2.4, -1, 1),
    throttle: k.speed < cruise,
    brake: Math.abs(diff) > 1.15 && k.speed > 240,
    drift: Math.abs(diff) > 0.62 && k.speed > 300 && rng() < 0.85,
  };
}
export { angDiff, clamp };
