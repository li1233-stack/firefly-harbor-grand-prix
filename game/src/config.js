// Firefly Harbor Grand Prix — shared constants, palette and the seeded RNG.
// Everything in the game is original: the harbor, the karts, the items and
// the names were invented for this entry.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1750;
export const TOTAL_LAPS = 3;
export const KART_COUNT = 8;

export const PALETTE = {
  night: '#101a3d',
  deepWater: '#123a5e',
  water: '#17557f',
  waterLight: '#2b7fa8',
  sand: '#e8cf9a',
  grass: '#2e7d4f',
  grassDark: '#256b42',
  asphalt: '#3c4257',
  asphaltEdge: '#f4f1e6',
  kerbRed: '#d84a4a',
  kerbWhite: '#f7f3e8',
  lantern: '#ffd97a',
  ink: '#14182b',
  paper: '#fff8e7',
};

// The eight racers: name, kart colours and a one-line personality the
// results screen quotes. The player always drives Pip's teal kart.
export const RACERS = [
  { name: 'Pip',    body: '#12b5a5', trim: '#ffe066', skin: '#f2c49b', hat: '#0e7c72', motto: 'Lanterns up, throttle down!' },
  { name: 'Marina', body: '#e84a6f', trim: '#ffffff', skin: '#8a5a3b', hat: '#b03050', motto: 'The tide waits for nobody.' },
  { name: 'Bram',   body: '#f28c28', trim: '#3c2a1a', skin: '#f2c49b', hat: '#8a4b12', motto: 'Brakes are just a suggestion.' },
  { name: 'Yuki',   body: '#7c5cd6', trim: '#b8f1ff', skin: '#ffe0bd', hat: '#4b348f', motto: 'Quiet kart, loud finish.' },
  { name: 'Otto',   body: '#4a90d9', trim: '#ffd97a', skin: '#c68642', hat: '#274b73', motto: 'Measured twice, drifted once.' },
  { name: 'Sable',  body: '#2f3542', trim: '#ff6b9d', skin: '#8a5a3b', hat: '#14182b', motto: 'You saw me. Briefly.' },
  { name: 'Fern',   body: '#58b368', trim: '#fff3b0', skin: '#ffe0bd', hat: '#2e6b3e', motto: 'Grown, not built.' },
  { name: 'Cosmo',  body: '#e6e6fa', trim: '#ff9f43', skin: '#f2c49b', hat: '#5b5bd6', motto: 'Orbiting the podium.' },
];

// Items you pick up from the glowing crates. Each one reads at a glance:
// a pepper boosts, a bubble shields, ink blinds the kart ahead of you and
// the anchor drags the race leader back toward the pack.
export const ITEMS = {
  pepper: { label: 'Ember Pepper', blurb: 'A mouthful of harbour spice: big boost, brief flames.' },
  bubble: { label: 'Soap Bubble',  blurb: 'A wobbling shield that pops instead of you.' },
  ink:    { label: 'Squid Ink',    blurb: 'Blots the kart ahead: it spins once, exactly once.' },
  anchor: { label: 'Harbour Anchor', blurb: 'Drops on the leader and drags them back to the pack.' },
  feather:{ label: 'Gull Feather', blurb: 'Feather-light handling and a gentle tailwind.' },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Deterministic RNG so screenshot staging and AI habits are reproducible.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}
export function formatTime(seconds) {
  if (!isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
