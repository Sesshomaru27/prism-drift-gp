// Prism Drift GP — race orchestration: countdown, 3 laps against 7 AI
// karts, items, collisions, particles, finish standings. Shot modes
// (?shot=grid|race|drift|finish) stage deterministic scenes so the
// entry screenshots show the real game mid-action.
import { makeKart, stepKart, aiInput } from './karts.js';
import { updateBoxes, useItem, updateProjectiles } from './items.js';
import { buildWorld, drawKart, drawItems, drawHud, fmt } from './render.js';
import { pointAt, TRACK_LEN, BOOST_PADS, WORLD } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed') || 7);
function rng() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

const LAPS = 3;
const state = {
  karts: [], shells: [], bananas: [], particles: [],
  time: 0, phase: 'countdown', count: 3.2, laps: LAPS,
  places: new Map(), order: [], message: '', messageT: 0, shake: 0,
};
const world = buildWorld(rng);
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR' && state.phase === 'done') location.reload();
});
addEventListener('keyup', e => { keys[e.code] = false; });

function reset() {
  state.karts = Array.from({ length: 8 }, (_, i) => makeKart(i, 0));
  state.shells = []; state.bananas = []; state.particles = [];
  state.time = 0; state.phase = 'countdown'; state.count = 3.2;
  rank();
}
function rank() {
  state.order = [...state.karts].sort((a, b) =>
    (b.finished ? 1e9 - b.finished : b.progress) - (a.finished ? 1e9 - a.finished : a.progress));
  state.places = new Map(state.order.map((k, i) => [k.i, i + 1]));
}
function say(msg) { state.message = msg; state.messageT = 2.2; }

function playerInput() {
  return {
    throttle: !!(keys.ArrowUp || keys.KeyW),
    brake: !!(keys.ArrowDown || keys.KeyS),
    steer: (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0),
    drift: !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyJ),
  };
}

let itemLatch = false;
function step(dt) {
  if (state.phase === 'countdown') {
    state.count -= dt;
    if (state.count <= 0) { state.phase = 'race'; say('GO!'); }
    return;
  }
  if (state.phase !== 'race') return;
  state.time += dt;
  const player = state.karts[0];
  for (const k of state.karts) {
    if (k.finished) { stepKart(k, aiInput(k, player.progress, dt, rng), dt, state.time); continue; }
    const input = k.i === 0 ? playerInput() : aiInput(k, player.progress, dt, rng);
    stepKart(k, input, dt, state.time);
    // Boost pads
    for (const pad of BOOST_PADS) {
      if (Math.hypot(k.x - pad.x, k.y - pad.y) < 62) k.boost = Math.max(k.boost, 0.9);
    }
    // AI uses items on a timer; player on Space.
    if (k.i !== 0 && k.item) {
      k.itemTimer -= dt;
      if (k.itemTimer <= 0) { useItem(k, state.shells, state.bananas); k.itemTimer = 3 + rng() * 5; }
    }
    if (k.drift > 0.15 && Math.abs(k.speed) > 200) {
      state.particles.push({
        x: k.x - Math.cos(k.angle) * 22, y: k.y - Math.sin(k.angle) * 22,
        vx: (rng() - 0.5) * 60, vy: (rng() - 0.5) * 60, life: 0.5,
        color: k.drift > 0.55 ? '#ffa502' : '#e9ecef', r: 3 + rng() * 4,
      });
    }
    if (!k.finished && k.progress >= LAPS * TRACK_LEN) {
      k.finished = state.time;
      if (k.i === 0) {
        state.phase = 'done';
        say(`FINISH ${state.places.get(0)}${['st', 'nd', 'rd'][state.places.get(0) - 1] || 'th'}!`);
      } else say(`${k.name} finished!`);
    }
    if (k.i === 0 && k.lap > 1 && k.lap <= LAPS && !k['lapMsg' + k.lap]) {
      k['lapMsg' + k.lap] = true;
      say(k.lap === LAPS ? 'FINAL LAP!' : `LAP ${k.lap}`);
    }
  }
  // Kart-kart bumps: soft separation, faster kart keeps momentum.
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) {
    const A = state.karts[a], B = state.karts[b];
    const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy);
    if (d > 0.01 && d < 44) {
      const push = (44 - d) / 2, ux = dx / d, uy = dy / d;
      A.x -= ux * push; A.y -= uy * push;
      B.x += ux * push; B.y += uy * push;
      const rel = (B.vx - A.vx) * ux + (B.vy - A.vy) * uy;
      if (rel < 0) {
        A.vx += ux * rel * 0.4; A.vy += uy * rel * 0.4;
        B.vx -= ux * rel * 0.4; B.vy -= uy * rel * 0.4;
      }
    }
  }
  const wantItem = !!(keys.Space || keys.KeyK);
  if (wantItem && !itemLatch) useItem(player, state.shells, state.bananas);
  itemLatch = wantItem;
  updateBoxes(state.karts, dt, rng, state.places);
  updateProjectiles(state.shells, state.bananas, state.karts, dt, k => {
    if (k.i === 0) { state.shake = 0.35; say('SPUN OUT!'); }
    for (let i = 0; i < 16; i++) state.particles.push({
      x: k.x, y: k.y, vx: (rng() - 0.5) * 320, vy: (rng() - 0.5) * 320,
      life: 0.6, color: '#ffd43b', r: 3 + rng() * 4,
    });
  });
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  if (state.messageT > 0) state.messageT -= dt;
  if (state.shake > 0) state.shake -= dt;
  rank();
}

function draw() {
  const player = state.karts[0];
  const lookX = player.x + Math.cos(player.angle) * 90;
  const lookY = player.y + Math.sin(player.angle) * 90;
  let camX = Math.max(0, Math.min(WORLD.w - W, lookX - W / 2));
  let camY = Math.max(0, Math.min(WORLD.h - H, lookY - H / 2));
  if (state.shake > 0) {
    camX += (rng() - 0.5) * 14; camY += (rng() - 0.5) * 14;
  }
  ctx.drawImage(world, camX, camY, W, H, 0, 0, W, H);
  ctx.save(); ctx.translate(-camX, -camY);
  drawItems(ctx, state.shells, state.bananas, state.time + performance.now() / 1000);
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.6);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const k of [...state.karts].sort((a, b) => a.y - b.y)) {
    drawKart(ctx, k, performance.now() / 1000);
  }
  ctx.restore();
  drawHud(ctx, state, W, H);
  ctx.textAlign = 'center';
  if (state.phase === 'countdown') {
    ctx.fillStyle = 'rgba(10,12,26,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = '900 54px system-ui';
    ctx.fillText('PRISM DRIFT GP', W / 2, H / 2 - 90);
    ctx.font = '700 22px system-ui'; ctx.fillStyle = '#ced4da';
    ctx.fillText('WASD / arrows drive · SHIFT drift · SPACE item · 3 laps, 8 karts', W / 2, H / 2 - 48);
    ctx.fillStyle = '#ffd43b'; ctx.font = '900 130px system-ui';
    ctx.fillText(state.count > 0.2 ? String(Math.ceil(state.count)) : 'GO!', W / 2, H / 2 + 90);
  }
  if (state.messageT > 0 && state.phase === 'race') {
    ctx.fillStyle = '#ffd43b'; ctx.font = '900 56px system-ui';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 8;
    ctx.strokeText(state.message, W / 2, 120);
    ctx.fillText(state.message, W / 2, 120);
  }
  if (state.phase === 'done') {
    ctx.fillStyle = 'rgba(10,12,26,0.68)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffd43b'; ctx.font = '900 64px system-ui';
    ctx.fillText('🏁 RESULTS', W / 2, 130);
    ctx.font = '800 30px system-ui';
    state.order.forEach((k, i) => {
      ctx.fillStyle = k.i === 0 ? '#ffd43b' : '#f1f3f5';
      const t = k.finished ? fmt(k.finished) : 'racing…';
      ctx.fillText(`${i + 1}.  ${k.name}   ${t}`, W / 2, 200 + i * 46);
    });
    ctx.fillStyle = '#ced4da'; ctx.font = '700 22px system-ui';
    ctx.fillText(`Your best lap ${player.bestLap ? fmt(player.bestLap) : '—'} · press R to race again`, W / 2, H - 56);
  }
}

// Deterministic staged scenes for screenshots: simulate the real race
// with an autopilot player, then freeze on a photogenic frame.
function stageShot(kind) {
  reset();
  state.phase = 'race'; state.count = 0;
  const autopilot = () => {
    const p = state.karts[0];
    const inp = aiInput(p, p.progress, 1 / 60, rng);
    keys.ArrowUp = inp.throttle; keys.ArrowDown = inp.brake;
    keys.ArrowLeft = inp.steer < -0.15; keys.ArrowRight = inp.steer > 0.15;
    keys.ShiftLeft = inp.drift;
    if (p.item && state.time > 6) keys.Space = true; else keys.Space = false;
  };
  const run = seconds => {
    for (let t = 0; t < seconds * 60; t++) { autopilot(); step(1 / 60); }
  };
  if (kind === 'grid') { state.phase = 'countdown'; state.count = 2.4; }
  else if (kind === 'race') { run(16); say(''); state.messageT = 0; }
  else if (kind === 'drift') {
    run(24);
    const p = state.karts[0];
    p.drift = 1.0; p.boost = 0.8; p.item = 'shell';
    say(''); state.messageT = 0;
  } else if (kind === 'finish') {
    run(30);
    const p = state.karts[0];
    p.progress = LAPS * TRACK_LEN; p.finished = state.time; p.lap = LAPS;
    p.bestLap = 41.2;
    state.karts.forEach((k, i) => { if (i > 0 && i < 4) k.finished = state.time + i * 2.7; });
    rank(); state.phase = 'done';
  }
  draw();
}

reset();
if (shot) {
  stageShot(shot);
} else {
  let last = performance.now(), acc = 0;
  function frame(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
