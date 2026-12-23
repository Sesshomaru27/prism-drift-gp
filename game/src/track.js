// Track geometry: a closed Catmull-Rom spline through control points.
// Everything (AI lines, lap progress, off-track slowdown, minimap) reads
// from the sampled centerline built here.
export const WORLD = { w: 2400, h: 1600 };
export const ROAD_HALF = 92;

const CONTROL = [
  [420, 1180], [760, 1260], [1150, 1180], [1420, 1320], [1780, 1240],
  [2050, 980], [1960, 660], [2140, 420], [1820, 250], [1420, 360],
  [1120, 220], [780, 330], [520, 210], [300, 430], [430, 700],
  [280, 940],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export const SAMPLES = [];
{
  const n = CONTROL.length, per = 28;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / per);
      SAMPLES.push({ x, y, s: 0, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
    }
  }
  let total = 0;
  for (let i = 0; i < SAMPLES.length; i++) {
    const a = SAMPLES[i], b = SAMPLES[(i + 1) % SAMPLES.length];
    a.s = total;
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < SAMPLES.length; i++) {
    const prev = SAMPLES[(i - 2 + SAMPLES.length) % SAMPLES.length];
    const next = SAMPLES[(i + 2) % SAMPLES.length];
    const a = SAMPLES[i];
    let tx = next.x - prev.x, ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    a.tx = tx / m; a.ty = ty / m; a.nx = -a.ty; a.ny = a.tx;
    const ahead = SAMPLES[(i + 14) % SAMPLES.length];
    a.curve = Math.abs(Math.atan2(ahead.ty, ahead.tx) - Math.atan2(a.ty, a.tx));
    if (a.curve > Math.PI) a.curve = 2 * Math.PI - a.curve;
  }
  SAMPLES.total = total;
}
export const TRACK_LEN = SAMPLES.total;

// Nearest centerline sample near a hint index (karts move continuously,
// so a local window search is enough and keeps 8 karts cheap).
export function nearest(x, y, hint = 0) {
  let best = hint, bd = Infinity;
  const n = SAMPLES.length;
  for (let k = -26; k <= 40; k++) {
    const i = ((hint + k) % n + n) % n;
    const d = (SAMPLES[i].x - x) ** 2 + (SAMPLES[i].y - y) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  const p = SAMPLES[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { idx: best, dist: Math.sqrt(bd), lateral, s: p.s };
}

export function pointAt(s, lateral = 0) {
  const n = SAMPLES.length;
  let target = ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN;
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SAMPLES[mid].s <= target) lo = mid; else hi = mid - 1;
  }
  const a = SAMPLES[lo], b = SAMPLES[(lo + 1) % n];
  const seg = ((b.s - a.s) + TRACK_LEN) % TRACK_LEN || 1;
  const t = Math.min(1, (target - a.s) / seg);
  return {
    x: a.x + (b.x - a.x) * t + a.nx * lateral,
    y: a.y + (b.y - a.y) * t + a.ny * lateral,
    angle: Math.atan2(a.ty, a.tx), idx: lo, curve: a.curve,
  };
}

// Item box rows and boost pads, placed by arc length so they always sit
// on the road whatever the spline does.
export const ITEM_ROWS = [0.10, 0.34, 0.57, 0.82].map(f =>
  [-52, 0, 52].map(lat => ({ ...pointAt(TRACK_LEN * f, lat), taken: 0 }))).flat();
export const BOOST_PADS = [0.22, 0.47, 0.70, 0.93].map(f =>
  ({ ...pointAt(TRACK_LEN * f, 0), s: TRACK_LEN * f }));
// A gravel shortcut cuts the hairpin near s=0.62: off-road there is fast.
export const SHORTCUT = { from: 0.60, to: 0.66 };
