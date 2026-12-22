// The Firefly Harbor circuit: one closed spline around the harbour, a
// lighthouse hairpin, an S-bend over the fish market and a plank-bridge
// shortcut for drivers brave enough to thread it.

export const TRACK_HALF_WIDTH = 96;

// Control points of the racing line, clockwise from the start straight.
const CONTROL = [
  [620, 1420], [1180, 1460], [1760, 1400], [2200, 1180], [2320, 820],
  [2060, 560], [1620, 680], [1240, 470], [1420, 230], [1020, 170],
  [620, 300], [360, 610], [400, 1010], [470, 1280],
];

function catmullRom(p0, p1, p2, p3, t) {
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

// Densely sampled centreline: position, tangent angle and arc length.
export const SAMPLES = (() => {
  const pts = [];
  const n = CONTROL.length;
  const per = 60;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) pts.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  let length = 0;
  const samples = pts.map(([x, y], i) => {
    const [nx, ny] = pts[(i + 1) % pts.length];
    const [px, py] = pts[(i - 1 + pts.length) % pts.length];
    if (i > 0) length += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    return { x, y, angle: Math.atan2(ny - py, nx - px), s: length };
  });
  samples.totalLength = length + Math.hypot(
    pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  return samples;
})();

export const TRACK_LENGTH = SAMPLES.totalLength;

// The start/finish line sits on the harbour straight; sample 0 is just
// past it, so grid slots wrap to the end of the sample list.
export const START_INDEX = 8;

// Plank-bridge shortcut across the lighthouse hairpin (inside the bend).
export const BRIDGE = { x1: 470, y1: 1150, x2: 560, y2: 430, halfWidth: 44 };

export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

export function onBridge(x, y) {
  return distToSegment(x, y, BRIDGE.x1, BRIDGE.y1, BRIDGE.x2, BRIDGE.y2) < BRIDGE.halfWidth;
}

// Nearest centreline sample near a hint index (window search keeps parallel
// straights from stealing a kart's progress; the bridge still advances it).
export function nearestSample(x, y, hint) {
  const n = SAMPLES.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 90; k++) {
    const i = ((hint + k) % n + n) % n;
    const dx = SAMPLES[i].x - x, dy = SAMPLES[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

export function sampleAt(index) {
  const n = SAMPLES.length;
  return SAMPLES[((index % n) + n) % n];
}

// A point offset sideways from the centreline (grid slots, AI racing lines).
export function offsetPoint(index, lateral) {
  const s = sampleAt(index);
  const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
  return { x: s.x + nx * lateral, y: s.y + ny * lateral, angle: s.angle };
}

// Eight grid slots in two staggered columns behind the start line.
export function gridSlot(place) {
  const row = Math.floor(place / 2);
  const col = place % 2 === 0 ? -42 : 42;
  return offsetPoint(START_INDEX - 14 - row * 16, col);
}

// Item crate rows: across the track at four spots, so a driver must choose
// a line to grab one. Crates respawn a few seconds after being taken.
export const CRATE_ROWS = [120, 330, 520, 720];
export function cratePositions() {
  const out = [];
  for (const idx of CRATE_ROWS) {
    for (const lat of [-58, 0, 58]) {
      const p = offsetPoint(idx, lat);
      out.push({ x: p.x, y: p.y, taken: 0 });
    }
  }
  return out;
}

// Decorative anchors the renderer paints around the circuit.
export const LANDMARKS = {
  lighthouse: { x: 215, y: 800 },
  grandstand: { x: 1180, y: 1585 },
  market: { x: 1420, y: 880 },
  ferris: { x: 2280, y: 1430 },
  boats: [[250, 1560], [2380, 250], [150, 240], [2450, 980]],
};
