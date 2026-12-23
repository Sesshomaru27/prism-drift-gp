// Rendering: pre-rendered world (grass, road, kerbs, shortcut gravel,
// start line, scenery) drawn once to an offscreen canvas, then a camera
// viewport each frame with karts, items, particles and HUD on top.
import { SAMPLES, ROAD_HALF, WORLD, BOOST_PADS, ITEM_ROWS, pointAt } from './track.js';
import { ITEM_KINDS } from './items.js';

let worldCanvas = null;

function pathRoad(ctx, width, style, dash) {
  ctx.beginPath();
  SAMPLES.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
  ctx.lineWidth = width; ctx.strokeStyle = style;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.stroke(); ctx.setLineDash([]);
}

export function buildWorld(rng) {
  worldCanvas = document.createElement('canvas');
  worldCanvas.width = WORLD.w; worldCanvas.height = WORLD.h;
  const c = worldCanvas.getContext('2d');
  const grad = c.createLinearGradient(0, 0, WORLD.w, WORLD.h);
  grad.addColorStop(0, '#2f9e44'); grad.addColorStop(0.55, '#37b24d');
  grad.addColorStop(1, '#2b8a3e');
  c.fillStyle = grad; c.fillRect(0, 0, WORLD.w, WORLD.h);
  // Mow stripes
  c.fillStyle = 'rgba(255,255,255,0.045)';
  for (let x = 0; x < WORLD.w; x += 160) c.fillRect(x, 0, 80, WORLD.h);
  // Shortcut gravel patch
  c.fillStyle = '#c9a86a';
  c.beginPath(); c.ellipse(1180, 470, 300, 150, 0.5, 0, 7); c.fill();
  c.fillStyle = 'rgba(120,90,40,0.5)';
  c.font = 'bold 30px system-ui'; c.textAlign = 'center';
  c.fillText('SHORTCUT', 1180, 480);
  // Kerbs then asphalt then centre dashes
  pathRoad(c, ROAD_HALF * 2 + 26, '#e03131');
  pathRoad(c, ROAD_HALF * 2 + 26, '#f8f9fa', [46, 46]);
  pathRoad(c, ROAD_HALF * 2, '#3b3f46');
  pathRoad(c, ROAD_HALF * 2 - 14, '#43484f');
  pathRoad(c, 5, 'rgba(255,255,255,0.55)', [34, 42]);
  // Boost pads
  for (const pad of BOOST_PADS) {
    c.save(); c.translate(pad.x, pad.y); c.rotate(pad.angle);
    c.fillStyle = '#ffa502';
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(i * 30 - 12, -34); c.lineTo(i * 30 + 16, 0); c.lineTo(i * 30 - 12, 34);
      c.lineTo(i * 30 - 24, 0); c.closePath(); c.fill();
    }
    c.restore();
  }
  // Start / finish checker line at s=0
  const st = pointAt(0, 0);
  c.save(); c.translate(st.x, st.y); c.rotate(st.angle);
  for (let r = 0; r < 4; r++) for (let col = 0; col < 12; col++) {
    c.fillStyle = (r + col) % 2 ? '#111' : '#fff';
    c.fillRect(-14 + r * 7, -ROAD_HALF + col * (ROAD_HALF * 2 / 12), 7, ROAD_HALF * 2 / 12);
  }
  c.restore();
  // Trees and rocks away from the road
  for (let i = 0; i < 260; i++) {
    const x = rng() * WORLD.w, y = rng() * WORLD.h;
    let nearRoad = false;
    for (let j = 0; j < SAMPLES.length; j += 6) {
      if (Math.hypot(SAMPLES[j].x - x, SAMPLES[j].y - y) < ROAD_HALF + 46) { nearRoad = true; break; }
    }
    if (nearRoad) continue;
    if (rng() < 0.78) {
      c.fillStyle = 'rgba(0,0,0,0.18)';
      c.beginPath(); c.ellipse(x + 6, y + 8, 24, 10, 0, 0, 7); c.fill();
      c.fillStyle = ['#1e7a34', '#27ae60', '#218c4a'][i % 3];
      c.beginPath(); c.arc(x, y, 17 + rng() * 13, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.16)';
      c.beginPath(); c.arc(x - 6, y - 7, 8, 0, 7); c.fill();
    } else {
      c.fillStyle = '#868e96';
      c.beginPath(); c.ellipse(x, y, 12 + rng() * 10, 8 + rng() * 6, rng() * 3, 0, 7); c.fill();
    }
  }
  // Grandstand banner by the start
  c.save(); c.translate(st.x - 40, st.y - 210); c.rotate(-0.06);
  c.fillStyle = '#1b1e3a'; c.fillRect(-230, -34, 460, 68);
  c.fillStyle = '#ffd43b'; c.font = '900 40px system-ui'; c.textAlign = 'center';
  c.fillText('PRISM DRIFT GP', 0, 14);
  c.restore();
  return worldCanvas;
}

export function drawKart(c, k, time) {
  c.save(); c.translate(k.x, k.y); c.rotate(k.angle);
  c.fillStyle = 'rgba(0,0,0,0.30)';
  c.beginPath(); c.ellipse(3, 6, 27, 15, 0, 0, 7); c.fill();
  // Wheels
  c.fillStyle = '#14161a';
  for (const [wx, wy] of [[15, -17], [15, 11], [-17, -18], [-17, 12]]) {
    c.beginPath(); c.roundRect(wx, wy, 13, 8, 3); c.fill();
  }
  // Body
  const g = c.createLinearGradient(-24, 0, 26, 0);
  g.addColorStop(0, k.color); g.addColorStop(1, '#ffffff55');
  c.fillStyle = k.color;
  c.beginPath(); c.roundRect(-24, -14, 50, 28, 10); c.fill();
  c.fillStyle = g; c.beginPath(); c.roundRect(-24, -14, 50, 28, 10); c.fill();
  // Nose stripe + spoiler
  c.fillStyle = '#fff'; c.fillRect(6, -4, 20, 8);
  c.fillStyle = '#212529'; c.fillRect(-27, -16, 7, 32);
  // Driver helmet
  c.fillStyle = '#f1f3f5'; c.beginPath(); c.arc(-4, 0, 9.5, 0, 7); c.fill();
  c.fillStyle = k.color; c.beginPath(); c.arc(-4, 0, 9.5, -0.7, 0.7); c.fill();
  c.fillStyle = '#212529'; c.fillRect(1, -6, 5, 12);
  c.restore();
  // Name plate (player gets a bouncing marker)
  c.font = '700 15px system-ui'; c.textAlign = 'center';
  c.fillStyle = 'rgba(0,0,0,0.45)';
  const w = c.measureText(k.name).width + 14;
  c.beginPath(); c.roundRect(k.x - w / 2, k.y - 52, w, 20, 9); c.fill();
  c.fillStyle = '#fff'; c.fillText(k.name, k.x, k.y - 37);
  if (k.i === 0) {
    const bob = Math.sin(time * 5) * 4;
    c.fillStyle = '#ffd43b';
    c.beginPath();
    c.moveTo(k.x - 9, k.y - 72 + bob); c.lineTo(k.x + 9, k.y - 72 + bob);
    c.lineTo(k.x, k.y - 58 + bob); c.closePath(); c.fill();
  }
  if (k.boost > 0) {
    c.save(); c.translate(k.x, k.y); c.rotate(k.angle);
    const fl = 26 + Math.random() * 22;
    const fg = c.createLinearGradient(-26, 0, -26 - fl, 0);
    fg.addColorStop(0, '#fff3bf'); fg.addColorStop(0.4, '#ffa502'); fg.addColorStop(1, 'transparent');
    c.fillStyle = fg;
    c.beginPath(); c.moveTo(-25, -8); c.lineTo(-25 - fl, 0); c.lineTo(-25, 8); c.closePath(); c.fill();
    c.restore();
  }
}

export function drawItems(c, shells, bananas, time) {
  for (const box of ITEM_ROWS) {
    if (box.taken > 0) continue;
    const bob = Math.sin(time * 3 + box.x * 0.01) * 4;
    c.save(); c.translate(box.x, box.y + bob); c.rotate(time * 1.4);
    const g = c.createLinearGradient(-16, -16, 16, 16);
    g.addColorStop(0, '#4dabf7'); g.addColorStop(0.5, '#9775fa'); g.addColorStop(1, '#f783ac');
    c.fillStyle = g; c.beginPath(); c.roundRect(-16, -16, 32, 32, 7); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.stroke();
    c.restore();
    c.fillStyle = '#fff'; c.font = '900 22px system-ui'; c.textAlign = 'center';
    c.fillText('?', box.x, box.y + bob + 8);
  }
  for (const sh of shells) {
    c.save(); c.translate(sh.x, sh.y); c.rotate(sh.angle);
    c.fillStyle = '#2f9e44'; c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fill();
    c.fillStyle = '#b2f2bb'; c.beginPath(); c.arc(0, 0, 8.5, 0, 7); c.fill();
    c.fillStyle = '#2f9e44'; c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill();
    c.restore();
  }
  for (const b of bananas) {
    c.font = '30px system-ui'; c.textAlign = 'center';
    c.fillText('🍌', b.x, b.y + 10);
  }
}

export function drawHud(c, state, W, H) {
  const p = state.karts[0];
  const place = state.places.get(0) || 8;
  c.textAlign = 'left';
  // Position + lap panel
  c.fillStyle = 'rgba(10,12,26,0.72)';
  c.beginPath(); c.roundRect(18, 16, 238, 104, 16); c.fill();
  c.fillStyle = '#ffd43b'; c.font = '900 52px system-ui';
  c.fillText(`${place}${['st', 'nd', 'rd'][place - 1] || 'th'}`, 34, 74);
  c.fillStyle = '#fff'; c.font = '700 21px system-ui';
  c.fillText(`LAP ${Math.min(p.lap, state.laps)}/${state.laps}`, 140, 52);
  c.font = '600 17px system-ui'; c.fillStyle = '#ced4da';
  c.fillText(`TIME ${fmt(state.time)}`, 140, 80);
  if (p.bestLap) c.fillText(`BEST ${fmt(p.bestLap)}`, 140, 104);
  // Speed + item, bottom right
  c.fillStyle = 'rgba(10,12,26,0.72)';
  c.beginPath(); c.roundRect(W - 252, H - 122, 234, 104, 16); c.fill();
  c.fillStyle = '#fff'; c.font = '900 46px system-ui'; c.textAlign = 'right';
  c.fillText(`${Math.round(Math.abs(p.speed) * 0.36)}`, W - 92, H - 34);
  c.font = '700 17px system-ui'; c.fillStyle = '#ced4da';
  c.fillText('km/h', W - 34, H - 34);
  c.textAlign = 'left'; c.font = '700 16px system-ui';
  if (p.item) {
    const it = ITEM_KINDS[p.item];
    c.fillStyle = it.color; c.font = '30px system-ui';
    c.fillText(it.icon, W - 238, H - 88);
    c.font = '800 17px system-ui'; c.fillText(it.label + '  [SPACE]', W - 198, H - 88);
  } else {
    c.fillStyle = '#868e96'; c.fillText('ITEM  —  hit a ? box', W - 238, H - 88);
  }
  // Drift charge bar
  if (p.drift > 0) {
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath(); c.roundRect(W / 2 - 110, H - 44, 220, 14, 7); c.fill();
    c.fillStyle = p.drift > 0.55 ? '#ffa502' : '#4dabf7';
    c.beginPath(); c.roundRect(W / 2 - 110, H - 44, 220 * Math.min(1, p.drift / 1.1), 14, 7); c.fill();
    c.fillStyle = '#fff'; c.font = '800 14px system-ui'; c.textAlign = 'center';
    c.fillText(p.drift > 0.55 ? 'RELEASE FOR BOOST!' : 'DRIFTING…', W / 2, H - 52);
  }
  drawMinimap(c, state, W);
  // Standings strip
  c.fillStyle = 'rgba(10,12,26,0.6)';
  c.beginPath(); c.roundRect(18, H - 118, 196, 100, 14); c.fill();
  c.font = '700 15px system-ui';
  state.order.slice(0, 5).forEach((k, idx) => {
    c.fillStyle = k.color; c.fillRect(32, H - 104 + idx * 19, 12, 12);
    c.fillStyle = k.i === 0 ? '#ffd43b' : '#e9ecef';
    c.fillText(`${idx + 1}. ${k.name}${k.finished ? ' 🏁' : ''}`, 52, H - 93 + idx * 19);
  });
}

function drawMinimap(c, state, W) {
  const mw = 210, mh = 140, mx = W - mw - 18, my = 16;
  c.fillStyle = 'rgba(10,12,26,0.72)';
  c.beginPath(); c.roundRect(mx, my, mw, mh, 14); c.fill();
  c.beginPath();
  SAMPLES.forEach((p, i) => {
    const x = mx + 12 + (p.x / WORLD.w) * (mw - 24);
    const y = my + 10 + (p.y / WORLD.h) * (mh - 20);
    i === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
  });
  c.closePath(); c.strokeStyle = '#dee2e6'; c.lineWidth = 5; c.stroke();
  for (const k of state.karts) {
    c.fillStyle = k.color;
    c.beginPath();
    c.arc(mx + 12 + (k.x / WORLD.w) * (mw - 24), my + 10 + (k.y / WORLD.h) * (mh - 20),
      k.i === 0 ? 5.5 : 4, 0, 7);
    c.fill();
    if (k.i === 0) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); }
  }
}

export function fmt(t) {
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
export { worldCanvas };
