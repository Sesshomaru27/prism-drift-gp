// Items: mystery boxes grant boost / shell / banana, weighted by race
// position so trailing racers get comeback tools. Shells home loosely on
// the kart ahead; bananas sit where dropped. A hit spins a kart once.
import { ITEM_ROWS } from './track.js';

export const ITEM_KINDS = {
  boost: { label: 'BOOST', icon: '⚡', color: '#ffd32a' },
  shell: { label: 'SHELL', icon: '◎', color: '#2ed573' },
  banana: { label: 'BANANA', icon: '🍌', color: '#f9ca24' },
};

export function rollItem(place, total, rng) {
  const back = total <= 1 ? 0 : (place - 1) / (total - 1); // 0 leader, 1 last
  const r = rng();
  if (r < 0.25 + back * 0.45) return 'boost';
  if (r < 0.72) return 'shell';
  return 'banana';
}

export function updateBoxes(karts, dt, rng, places) {
  for (const box of ITEM_ROWS) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const k of karts) {
      if (k.item || k.finished) continue;
      if (Math.hypot(k.x - box.x, k.y - box.y) < 34) {
        k.item = rollItem(places.get(k.i) || 4, karts.length, rng);
        box.taken = 6;
        break;
      }
    }
  }
}

export function useItem(k, shells, bananas) {
  if (!k.item) return null;
  const kind = k.item; k.item = null;
  if (kind === 'boost') { k.boost = Math.max(k.boost, 1.25); }
  if (kind === 'shell') {
    shells.push({
      x: k.x + Math.cos(k.angle) * 34, y: k.y + Math.sin(k.angle) * 34,
      angle: k.angle, speed: 620, owner: k.i, life: 7,
    });
  }
  if (kind === 'banana') {
    bananas.push({
      x: k.x - Math.cos(k.angle) * 36, y: k.y - Math.sin(k.angle) * 36,
      owner: k.i, life: 45,
    });
  }
  return kind;
}

export function updateProjectiles(shells, bananas, karts, dt, onHit) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const sh = shells[i];
    sh.life -= dt;
    // Loose homing on the nearest kart ahead of the owner.
    let target = null, bd = 520;
    for (const k of karts) {
      if (k.i === sh.owner || k.finished || k.spin > 0) continue;
      const d = Math.hypot(k.x - sh.x, k.y - sh.y);
      if (d < bd) { bd = d; target = k; }
    }
    if (target) {
      const want = Math.atan2(target.y - sh.y, target.x - sh.x);
      let diff = want - sh.angle;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      while (diff < -Math.PI) diff += 2 * Math.PI;
      sh.angle += Math.max(-2.4 * dt, Math.min(2.4 * dt, diff));
    }
    sh.x += Math.cos(sh.angle) * sh.speed * dt;
    sh.y += Math.sin(sh.angle) * sh.speed * dt;
    let dead = sh.life <= 0;
    for (const k of karts) {
      if (k.i === sh.owner || k.spin > 0) continue;
      if (Math.hypot(k.x - sh.x, k.y - sh.y) < 30) {
        k.spin = 1.15; onHit(k, 'shell'); dead = true; break;
      }
    }
    if (dead) shells.splice(i, 1);
  }
  for (let i = bananas.length - 1; i >= 0; i--) {
    const b = bananas[i];
    b.life -= dt;
    let dead = b.life <= 0;
    for (const k of karts) {
      if (k.spin > 0) continue;
      if (Math.hypot(k.x - b.x, k.y - b.y) < 28) {
        k.spin = 0.95; onHit(k, 'banana'); dead = true; break;
      }
    }
    if (dead) bananas.splice(i, 1);
  }
}
