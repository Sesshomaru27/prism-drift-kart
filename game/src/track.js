// Sunset Bay circuit geometry: a closed Catmull-Rom centreline sampled into
// arc-length points, plus the item rows, boost pads, dirt shortcut and scenery
// anchors that the renderer and the race rules share.
export const WORLD = { width: 2480, height: 1680 };
export const TRACK_HALF = 96;
export const TOTAL_LAPS = 3;

// Control points run clockwise from the start straight along the bottom.
const CONTROL = [
  [760, 1330], [1240, 1330], [1660, 1300], [1980, 1150], [2110, 880],
  [1980, 620], [1680, 540], [1430, 700], [1180, 760], [980, 560],
  [760, 400], [470, 380], [290, 560], [270, 880], [420, 1140], [560, 1280],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample the spline densely, then resample evenly by arc length.
function buildCentreline() {
  const dense = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < 40; j++) dense.push(catmull(p0, p1, p2, p3, j / 40));
  }
  const cumulative = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cumulative[dense.length];
  const count = 720;
  const points = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * length;
    while (seg < dense.length - 1 && cumulative[seg + 1] < target) seg++;
    const a = dense[seg % dense.length], b = dense[(seg + 1) % dense.length];
    const span = cumulative[seg + 1] - cumulative[seg] || 1;
    const f = (target - cumulative[seg]) / span;
    points.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, s: target });
  }
  for (let i = 0; i < count; i++) {
    const prev = points[(i - 1 + count) % count], next = points[(i + 1) % count];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / m; points[i].ty = dy / m;       // tangent (direction of travel)
    points[i].nx = -dy / m; points[i].ny = dx / m;      // left normal
    points[i].angle = Math.atan2(dy, dx);
  }
  // Curvature ahead of each point, used by AI braking and racing-line offsets.
  for (let i = 0; i < count; i++) {
    let worst = 0;
    for (const ahead of [14, 28, 44, 62]) {
      const q = points[(i + ahead) % count];
      let d = Math.abs(q.angle - points[i].angle);
      if (d > Math.PI) d = 2 * Math.PI - d;
      worst = Math.max(worst, d);
    }
    points[i].curve = worst;
  }
  return { points, length };
}

export const CENTRELINE = buildCentreline();
export const TRACK_LENGTH = CENTRELINE.length;
const PTS = CENTRELINE.points;

/** Point at arc length s (wraps), shifted sideways by `lateral` pixels. */
export function pointAt(s, lateral = 0) {
  const wrapped = ((s % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH;
  const idx = Math.floor((wrapped / TRACK_LENGTH) * PTS.length) % PTS.length;
  const p = PTS[idx];
  return { x: p.x + p.nx * lateral, y: p.y + p.ny * lateral, angle: p.angle, curve: p.curve, index: idx };
}

/** Nearest centreline sample to (x, y): arc length, signed lateral offset, distance. */
export function nearestOnTrack(x, y) {
  let best = 0, bestD2 = Infinity;
  for (let i = 0; i < PTS.length; i++) {
    const dx = x - PTS[i].x, dy = y - PTS[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const p = PTS[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { s: p.s, lateral, distance: Math.sqrt(bestD2), index: best, curve: p.curve, angle: p.angle };
}

// The dirt shortcut: a chord across the infield hairpin (roughly s 2150 -> 2750).
// Riding it counts as on-surface, so cutting the hairpin is a real, risky line.
export const SHORTCUT = (() => {
  const a = pointAt(2180, -40), b = pointAt(2720, 30);
  return { ax: a.x, ay: a.y, bx: b.x, by: b.y, half: 52 };
})();

export function distanceToShortcut(x, y) {
  const { ax, ay, bx, by } = SHORTCUT;
  const vx = bx - ax, vy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(x - (ax + vx * t), y - (ay + vy * t));
}

/** True when (x, y) is on asphalt or on the dirt shortcut. */
export function onSurface(x, y, trackDistance) {
  return trackDistance <= TRACK_HALF || distanceToShortcut(x, y) <= SHORTCUT.half;
}

// Item rows: three rows of four boxes spread across the road.
export const ITEM_ROWS = [980, 3050, 4650];
export function itemBoxPositions() {
  const boxes = [];
  for (const s of ITEM_ROWS) {
    for (const lateral of [-63, -21, 21, 63]) {
      const p = pointAt(s, lateral);
      boxes.push({ x: p.x, y: p.y, s, active: true, respawn: 0, spin: Math.random() * 6 });
    }
  }
  return boxes;
}

// Boost pads sit on the fast line out of three corners.
export const BOOST_PADS = [420, 1750, 3620].map((s) => {
  const p = pointAt(s, 0);
  return { x: p.x, y: p.y, angle: p.angle, s };
});

// Deterministic scenery: trees, flowers and rocks kept clear of the road.
function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const SCENERY = (() => {
  const rand = seededRandom(20261222);
  const trees = [], flowers = [], rocks = [];
  let guard = 0;
  while (trees.length < 150 && guard++ < 4000) {
    const x = 60 + rand() * (WORLD.width - 120);
    const y = 60 + rand() * (WORLD.height - 120);
    if (nearestOnTrack(x, y).distance < TRACK_HALF + 70) continue;
    if (distanceToShortcut(x, y) < SHORTCUT.half + 46) continue;
    trees.push({ x, y, r: 20 + rand() * 26, tone: rand() });
  }
  guard = 0;
  while (flowers.length < 260 && guard++ < 4000) {
    const x = 40 + rand() * (WORLD.width - 80);
    const y = 40 + rand() * (WORLD.height - 80);
    if (nearestOnTrack(x, y).distance < TRACK_HALF + 16) continue;
    flowers.push({ x, y, tone: rand() });
  }
  guard = 0;
  while (rocks.length < 36 && guard++ < 2000) {
    const x = 60 + rand() * (WORLD.width - 120);
    const y = 60 + rand() * (WORLD.height - 120);
    if (nearestOnTrack(x, y).distance < TRACK_HALF + 42) continue;
    rocks.push({ x, y, r: 8 + rand() * 14, tone: rand() });
  }
  return { trees, flowers, rocks };
})();

// The finish line sits partway down the start straight so the whole grid
// lines up on straight asphalt behind it.
export const START_S = 300;
export const START = pointAt(START_S, 0);
export const GRID_SLOTS = (() => {
  const slots = [];
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const lateral = i % 2 === 0 ? -42 : 42;
    const behind = 70 + row * 86;
    const p = pointAt(START_S - behind, lateral);
    slots.push({ x: p.x, y: p.y, angle: p.angle, behind });
  }
  return slots;
})();
