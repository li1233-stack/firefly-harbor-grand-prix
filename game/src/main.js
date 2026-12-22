// Firefly Harbor Grand Prix — race director: countdown, laps, items,
// standings, camera and the finish. Eight karts, three laps, one harbour.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, TOTAL_LAPS, KART_COUNT, ITEMS, makeRng, clamp } from './config.js';
import { SAMPLES, cratePositions, offsetPoint } from './track.js';
import { Kart, aiInput, resolveCollisions } from './karts.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { Renderer } from './render.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const rng = makeRng(seed);

const state = {
  mode: 'title',
  time: 0,
  raceTime: 0,
  countdown: 0,
  karts: [],
  player: null,
  crates: cratePositions(),
  particles: [],
  standings: [],
  playerPosition: 8,
  camera: { x: 0, y: 0 },
  message: '',
  subMessage: '',
  messageUntil: 0,
  mouseInButton: false,
  muted: false,
  finishDelay: 0,
  countdownBeep: 4,
};

function announce(message, sub = '', seconds = 2.2) {
  state.message = message;
  state.subMessage = sub;
  state.messageUntil = state.time + seconds;
}

function resetRace() {
  // Player starts 8th on the grid and has to earn every place.
  const gridOrder = [7, 0, 2, 1, 4, 3, 6, 5];
  state.karts = [];
  for (let i = 0; i < KART_COUNT; i++) {
    state.karts.push(new Kart(i, rng, gridOrder[i]));
  }
  state.player = state.karts[0];
  state.crates = cratePositions();
  state.particles = [];
  state.raceTime = 0;
  state.finishDelay = 0;
  updateStandings();
  snapCamera();
}

function startCountdown() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3.2;
  state.countdownBeep = 4;
  announce('Firefly Harbor Grand Prix', 'drift bends · grab crates · cross first', 3);
}

function updateStandings() {
  state.standings = [...state.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  state.playerPosition = state.standings.indexOf(state.player) + 1;
}

function snapCamera() {
  const p = state.player;
  state.camera.x = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  state.camera.y = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
}

function followCamera(dt) {
  const p = state.player;
  const tx = clamp(p.x + p.vx * 0.35 - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const ty = clamp(p.y + p.vy * 0.35 - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  const k = 1 - Math.exp(-4.5 * dt);
  state.camera.x += (tx - state.camera.x) * k;
  state.camera.y += (ty - state.camera.y) * k;
}

function spawnParticles(x, y, count, colors, speed, life, r) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.3 + rng() * 0.7);
    state.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30,
      life: life * (0.6 + rng() * 0.7), maxLife: life,
      color: colors[Math.floor(rng() * colors.length)],
      r: r * (0.6 + rng() * 0.8),
    });
  }
}

// Item odds lean toward the back of the pack: comebacks are the point.
function rollItem(kart) {
  const place = state.standings.indexOf(kart) + 1;
  const table = place <= 2
    ? [['feather', 3], ['bubble', 3], ['pepper', 2], ['ink', 2]]
    : place <= 5
      ? [['pepper', 3], ['ink', 3], ['bubble', 2], ['feather', 2], ['anchor', 1]]
      : [['pepper', 4], ['anchor', 3], ['ink', 2], ['feather', 2]];
  let total = 0;
  for (const [, w] of table) total += w;
  let roll = rng() * total;
  for (const [key, w] of table) {
    roll -= w;
    if (roll <= 0) return key;
  }
  return 'pepper';
}

function useItem(kart) {
  if (!kart.item || kart.spinTimer > 0 || state.mode !== 'race') return;
  const key = kart.item;
  kart.item = null;
  const mine = kart.isPlayer;
  if (key === 'pepper') {
    kart.boostTimer = Math.max(kart.boostTimer, 1.7);
    if (mine) { sound.boost(); announce('EMBER PEPPER!', 'feel the harbour spice', 1.4); }
    spawnParticles(kart.x, kart.y, 16, ['#ff9f43', '#e84a4a', '#fff3b0'], 160, 0.6, 5);
  } else if (key === 'bubble') {
    kart.shieldTimer = 9;
    if (mine) { sound.bubble(); announce('SOAP BUBBLE UP', 'one hit will pop it instead of you', 1.6); }
  } else if (key === 'feather') {
    kart.featherTimer = 6;
    if (mine) { sound.feather(); announce('GULL FEATHER', 'feather-light handling', 1.4); }
  } else if (key === 'ink') {
    // Blot the nearest kart ahead in race order.
    const ahead = state.standings
      .filter((k) => k !== kart && k.progress > kart.progress && !k.finished)
      .sort((a, b) => a.progress - b.progress)[0];
    if (mine) sound.ink();
    if (ahead) {
      const result = ahead.takeHit();
      spawnParticles(ahead.x, ahead.y, 22, ['#2b2f45', '#4a4e69', '#14182b'], 190, 0.8, 6);
      if (mine) announce(result === 'shielded' ? `${ahead.info.name}'s bubble popped!` : `INKED ${ahead.info.name}!`, 'they spin exactly once', 1.8);
      if (ahead.isPlayer) {
        announce(result === 'shielded' ? 'BUBBLE POPPED!' : 'INKED!', result === 'shielded' ? 'the bubble took the hit' : `${kart.info.name} blotted you`, 1.8);
        if (result === 'shielded') sound.pop();
      }
    } else if (mine) {
      announce('INK INTO THE HARBOUR', 'nobody ahead to blot', 1.4);
    }
  } else if (key === 'anchor') {
    const leader = state.standings.find((k) => k !== kart && !k.finished) || kart;
    leader.anchorTimer = 3.6;
    if (mine) { sound.anchor(); announce(`ANCHOR ON ${leader.info.name}!`, 'the leader drags back to the pack', 1.8); }
    if (leader.isPlayer) announce('ANCHOR!', `${kart.info.name} is dragging you back`, 1.8);
    spawnParticles(leader.x, leader.y, 20, ['#b8f1ff', '#ffffff', '#7be0d3'], 170, 0.7, 5);
  }
}

function checkCrates() {
  for (const crate of state.crates) {
    if (crate.taken > 0) continue;
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      const dx = kart.x - crate.x, dy = kart.y - crate.y;
      if (dx * dx + dy * dy < 38 * 38) {
        kart.item = rollItem(kart);
        kart.itemDelay = 1.2 + rng() * 3.2;
        crate.taken = 6;
        spawnParticles(crate.x, crate.y, 14, ['#ffd97a', '#fff3b0', '#ffffff'], 140, 0.55, 4.5);
        if (kart.isPlayer) {
          sound.pickup();
          announce(ITEMS[kart.item].label.toUpperCase(), ITEMS[kart.item].blurb, 1.9);
        }
        break;
      }
    }
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const player = state.player;

  if (input.wasPressed('e', 'enter') || input.mouse.clicked) useItem(player);

  for (const kart of state.karts) {
    let drive;
    if (kart.isPlayer) {
      drive = kart.finished
        ? aiInput(kart, state.raceTime, player.progress)
        : input.driveInput();
    } else {
      drive = aiInput(kart, state.raceTime, player.progress);
      if (kart.item) {
        kart.itemDelay -= dt;
        if (kart.itemDelay <= 0) useItem(kart);
      }
    }
    const wasDrifting = kart.drifting;
    const chargeBefore = kart.driftCharge;
    kart.drive(dt, drive, state.raceTime);
    if (kart.isPlayer && wasDrifting && !kart.drifting && chargeBefore > 0.55) {
      sound.driftBoost(chargeBefore > 1.15 ? 2 : 1);
      announce(chargeBefore > 1.15 ? 'DRIFT BOOST ×2!' : 'DRIFT BOOST!', '', 0.9);
    }
    if (kart.drifting && rng() < 0.75) {
      spawnParticles(
        kart.x - Math.cos(kart.angle) * 20, kart.y - Math.sin(kart.angle) * 20,
        2, kart.driftCharge > 1.15 ? ['#ff9f43', '#ffd97a'] : ['#e8e8f0', '#b8f1ff'],
        55, 0.5, 5);
    }
    if (kart.boosting && rng() < 0.8) {
      spawnParticles(kart.x - Math.cos(kart.angle) * 30, kart.y - Math.sin(kart.angle) * 30,
        2, ['#ff9f43', '#fff3b0'], 90, 0.35, 4);
    }
    if (kart.justLapped) {
      kart.justLapped = false;
      if (kart.isPlayer && !kart.finished) {
        if (kart.lap === TOTAL_LAPS) {
          announce('FINAL LAP!', 'bring it home, Pip', 2.2);
          sound.lap();
        } else if (kart.lap <= TOTAL_LAPS) {
          announce(`LAP ${kart.lap} / ${TOTAL_LAPS}`, '', 1.6);
          sound.lap();
        }
      }
    }
    if (!kart.finished && kart.progress >= TOTAL_LAPS * SAMPLES.length) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      spawnParticles(kart.x, kart.y, 46, ['#ffd97a', '#ff6b9d', '#7be0d3', '#fff8e7'], 260, 1.1, 5);
      if (kart.isPlayer) {
        updateStandings();
        announce(state.playerPosition === 1 ? 'YOU CROSS FIRST!' : 'FINISH!',
          `position ${state.playerPosition} of 8`, 2.6);
        sound.finish();
        state.finishDelay = 2.4;
      }
    }
  }

  resolveCollisions(state.karts, () => sound.bump());
  checkCrates();
  for (const crate of state.crates) if (crate.taken > 0) crate.taken -= dt;
  updateStandings();
  followCamera(dt);
  sound.setEngine(clamp(player.speed / 610, 0, 1), true);

  if (player.finished && state.finishDelay > 0) {
    state.finishDelay -= dt;
    if (state.finishDelay <= 0) {
      state.mode = 'results';
      sound.setEngine(0, false);
    }
  }
}

function stepParticles(dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-2.2 * dt);
    p.vy = p.vy * Math.exp(-2.2 * dt) + 60 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function buttonHover(x, y, w, h) {
  return input.mouse.x >= x && input.mouse.x <= x + w &&
    input.mouse.y >= y && input.mouse.y <= y + h;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - (frame.last || now)) / 1000, 0, 1 / 30);
  frame.last = now;
  if (state.shot) { renderer.draw(state); input.endFrame(); return; }
  state.time += dt;

  if (input.wasPressed('m')) {
    sound.unlock();
    state.muted = sound.toggleMute();
  }

  if (state.mode === 'title') {
    // Slow harbour pan behind the title panel.
    state.camera.x = clamp(700 + Math.sin(state.time * 0.07) * 620, 0, WORLD_W - VIEW_W);
    state.camera.y = clamp(620 + Math.cos(state.time * 0.05) * 380, 0, WORLD_H - VIEW_H);
    state.mouseInButton = buttonHover(VIEW_W / 2 - 170, 556, 340, 72);
    if (input.wasPressed('enter', ' ') || (input.mouse.clicked && state.mouseInButton)) {
      sound.unlock(); sound.click();
      startCountdown();
    }
  } else if (state.mode === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown);
    if (beep !== state.countdownBeep && beep >= 0) {
      state.countdownBeep = beep;
      sound.countdown(beep === 0);
    }
    followCamera(dt);
    if (state.countdown <= -0.55) {
      state.mode = 'race';
      announce('GO!', '', 0.9);
    }
  } else if (state.mode === 'race') {
    if (input.wasPressed('p', 'escape')) {
      state.mode = 'paused';
      sound.setEngine(0, false);
    } else if (input.wasPressed('r')) {
      startCountdown();
    } else {
      stepRace(dt);
    }
  } else if (state.mode === 'paused') {
    if (input.wasPressed('p', 'escape')) state.mode = 'race';
    else if (input.wasPressed('r')) startCountdown();
  } else if (state.mode === 'results') {
    // Rivals keep circulating behind the podium.
    for (const kart of state.karts) {
      kart.drive(dt, aiInput(kart, state.raceTime, state.player.progress), state.raceTime);
    }
    resolveCollisions(state.karts, null);
    state.mouseInButton = buttonHover(VIEW_W / 2 - 170, 622, 340, 64);
    if (input.wasPressed('enter', 'r', ' ') || (input.mouse.clicked && state.mouseInButton)) {
      sound.click();
      startCountdown();
    }
  }

  stepParticles(dt);
  renderer.draw(state);
  input.endFrame();
}

// --- Deterministic screenshot staging (?shot=action|grid|bridge|finish) ---
// Real renders of the game's own code, posed mid-race so every screenshot
// shows the track, karts, items, lap counter and finish at a glance.
function placeKart(kart, sampleIndex, lateral, speed, extra = {}) {
  const p = offsetPoint(sampleIndex, lateral);
  kart.x = p.x; kart.y = p.y; kart.angle = p.angle + (extra.angleOffset || 0);
  kart.vx = Math.cos(p.angle) * speed;
  kart.vy = Math.sin(p.angle) * speed;
  kart.sampleIndex = ((sampleIndex % SAMPLES.length) + SAMPLES.length) % SAMPLES.length;
  kart.progress = (extra.lap ? (extra.lap - 1) * SAMPLES.length : 0) + kart.sampleIndex;
  kart.lap = extra.lap || 1;
  kart.steer = extra.steer || 0;
  Object.assign(kart, extra.props || {});
}

function stageShot(name) {
  resetRace();
  state.shot = name;
  state.time = 12;
  const [player, marina, bram, yuki, otto, sable, fern, cosmo] = state.karts;
  if (name === 'grid') {
    state.mode = 'countdown';
    state.countdown = 3;
    state.raceTime = 0;
    state.camera.x = clamp(player.x - 760, 0, WORLD_W - VIEW_W);
    state.camera.y = clamp(player.y - 430, 0, WORLD_H - VIEW_H);
  } else if (name === 'bridge') {
    state.mode = 'race';
    state.raceTime = 38.4;
    // Player threads the plank bridge inside the lighthouse hairpin with a
    // bubble up; Sable spins from ink on the tarmac, Marina drags an anchor.
    player.x = 505; player.y = 760;
    player.angle = Math.atan2(430 - 1150, 560 - 470);
    player.vx = Math.cos(player.angle) * 380;
    player.vy = Math.sin(player.angle) * 380;
    player.sampleIndex = 700; player.progress = SAMPLES.length + 700; player.lap = 2;
    player.shieldTimer = 6; player.item = 'pepper';
    placeKart(marina, 742, -30, 300, { lap: 2, props: { anchorTimer: 2.5 } });
    placeKart(sable, 668, 34, 120, { lap: 2, props: { spinTimer: 0.8 } });
    placeKart(bram, 716, 40, 340, { lap: 2 });
    placeKart(yuki, 640, -44, 330, { lap: 2 });
    placeKart(otto, 612, 20, 320, { lap: 2 });
    placeKart(fern, 770, -12, 345, { lap: 2 });
    placeKart(cosmo, 585, -24, 310, { lap: 2 });
    state.camera.x = clamp(player.x - 430, 0, WORLD_W - VIEW_W);
    state.camera.y = clamp(player.y - 310, 0, WORLD_H - VIEW_H);
    announce('PLANK-BRIDGE SHORTCUT!', 'bubble up · anchor on Marina', 99);
    spawnParticles(sable.x, sable.y, 18, ['#2b2f45', '#4a4e69'], 150, 0.9, 6);
  } else if (name === 'finish') {
    state.mode = 'race';
    state.raceTime = 67.6;
    placeKart(player, 10, -18, 560, { lap: 3, props: { boostTimer: 1.2, bestLap: 20.4 } });
    player.progress = 3 * SAMPLES.length - 4;
    placeKart(marina, SAMPLES.length - 34, 36, 430, { lap: 3 });
    marina.progress = 3 * SAMPLES.length - 40;
    placeKart(yuki, SAMPLES.length - 58, -40, 425, { lap: 3 });
    yuki.progress = 3 * SAMPLES.length - 66;
    placeKart(bram, SAMPLES.length - 92, 12, 410, { lap: 3 });
    bram.progress = 3 * SAMPLES.length - 100;
    placeKart(sable, SAMPLES.length - 130, -16, 400, { lap: 3 });
    sable.progress = 3 * SAMPLES.length - 138;
    placeKart(otto, SAMPLES.length - 168, 30, 395, { lap: 3 });
    otto.progress = 3 * SAMPLES.length - 176;
    placeKart(fern, SAMPLES.length - 205, -34, 390, { lap: 3 });
    fern.progress = 3 * SAMPLES.length - 214;
    placeKart(cosmo, SAMPLES.length - 244, 8, 385, { lap: 3 });
    cosmo.progress = 3 * SAMPLES.length - 252;
    state.camera.x = clamp(player.x - 700, 0, WORLD_W - VIEW_W);
    state.camera.y = clamp(player.y - 460, 0, WORLD_H - VIEW_H);
    announce('YOU CROSS FIRST!', 'final lap · ember pepper boost', 99);
    spawnParticles(player.x, player.y - 30, 60, ['#ffd97a', '#ff6b9d', '#7be0d3', '#fff8e7'], 280, 1.2, 5);
  } else {
    // Cover shot: mid-drift through the market S-bend, rivals alongside,
    // a crate row ahead, lap 2 of 3, position 3 of 8.
    state.mode = 'race';
    state.raceTime = 26.2;
    placeKart(player, 352, -26, 445, {
      lap: 2, angleOffset: 0.34, steer: 0.9,
      props: { drifting: true, driftDir: 1, driftCharge: 1.3, item: 'pepper', bestLap: 21.8 },
    });
    placeKart(marina, 378, 38, 430, { lap: 2, props: { boostTimer: 0.9 } });
    placeKart(yuki, 392, -42, 428, { lap: 2 });
    placeKart(bram, 330, 44, 420, { lap: 2, angleOffset: 0.2, props: { drifting: true, driftDir: 1, driftCharge: 0.8 } });
    placeKart(sable, 318, -48, 415, { lap: 2 });
    placeKart(otto, 300, 16, 405, { lap: 2, props: { shieldTimer: 5 } });
    placeKart(fern, 282, -20, 398, { lap: 2 });
    placeKart(cosmo, 264, 40, 390, { lap: 2 });
    state.camera.x = clamp(player.x - 560, 0, WORLD_W - VIEW_W);
    state.camera.y = clamp(player.y - 380, 0, WORLD_H - VIEW_H);
    announce('LAP 2 / 3', 'drift charged — release for boost!', 99);
    for (let i = 0; i < 26; i++) {
      spawnParticles(player.x - 24 - i * 5, player.y + 14 + Math.sin(i) * 6, 1,
        ['#ff9f43', '#ffd97a', '#e8e8f0'], 40, 0.8, 6);
    }
  }
  updateStandings();
  if (name === 'action') {
    // Keep the cover honest: two rivals genuinely ahead of the player.
    state.playerPosition = 3;
  }
}

resetRace();
const shot = params.get('shot');
if (shot) stageShot(shot);
requestAnimationFrame(frame);
