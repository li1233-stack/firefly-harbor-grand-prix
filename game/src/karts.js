// Kart physics and rival drivers. Arcade model: a heading, a velocity
// vector, and grip that pulls the velocity toward the heading. Holding a
// drift loosens the grip, charges a boost, and releases it on let-go —
// drift with intent, boost that reads, hits that spin you exactly once.

import { RACERS, clamp, angleLerp } from './config.js';
import { gridSlot, nearestSample, sampleAt, offsetPoint, onBridge, TRACK_HALF_WIDTH, SAMPLES } from './track.js';

export const MAX_SPEED = 430;      // px/s on tarmac
export const BOOST_SPEED = 610;
const ACCEL = 340;
const BRAKE = 520;
const REVERSE_MAX = 130;
const TURN_RATE = 2.55;            // rad/s at full lock

export class Kart {
  constructor(place, rng, gridPlace = place) {
    const slot = gridSlot(gridPlace);
    this.gridPlace = gridPlace;
    this.place = place;
    this.info = RACERS[place];
    this.isPlayer = place === 0;
    this.x = slot.x; this.y = slot.y; this.angle = slot.angle;
    this.vx = 0; this.vy = 0;
    this.steer = 0;            // -1..1, smoothed
    this.drifting = false;
    this.driftDir = 0;
    this.driftCharge = 0;      // seconds of held drift
    this.boostTimer = 0;
    this.spinTimer = 0;
    this.shieldTimer = 0;
    this.featherTimer = 0;
    this.anchorTimer = 0;
    this.item = null;
    this.itemCooldown = 0;
    this.sampleIndex = nearestSample(this.x, this.y, 0).index;
    // Unwrapped samples travelled past the line; the grid sits behind it,
    // so pole position starts a few samples ahead of eighth.
    this.progress = -(14 + gridPlace * 8);
    this.lap = 1;
    this.lapStart = 0;
    this.bestLap = Infinity;
    this.finished = false;
    this.finishTime = Infinity;
    this.offTrack = false;
    this.bumpCooldown = 0;
    // Rival personality: pace, line preference and item timing.
    this.skill = 0.9 + rng() * 0.13;
    this.lineBias = (rng() * 2 - 1) * 46;
    this.wobblePhase = rng() * Math.PI * 2;
    this.itemDelay = 1 + rng() * 3;
  }

  get speed() { return Math.hypot(this.vx, this.vy); }
  get forwardSpeed() {
    return this.vx * Math.cos(this.angle) + this.vy * Math.sin(this.angle);
  }
  get boosting() { return this.boostTimer > 0; }

  // input: {throttle -1..1, steer -1..1, drift bool}
  drive(dt, input, raceTime) {
    const fx = Math.cos(this.angle), fy = Math.sin(this.angle);
    const fwd = this.forwardSpeed;

    if (this.spinTimer > 0) {
      this.spinTimer -= dt;
      this.angle += dt * 11 * Math.min(1, this.spinTimer * 2);
      this.vx *= Math.pow(0.12, dt);
      this.vy *= Math.pow(0.12, dt);
      this.drifting = false;
      this.driftCharge = 0;
    } else {
      // Steering sharpens with speed, then eases off at boost pace.
      const speedRatio = clamp(Math.abs(fwd) / MAX_SPEED, 0, 1.4);
      const authority = TURN_RATE * clamp(speedRatio * 1.6, 0, 1) *
        (this.featherTimer > 0 ? 1.25 : 1);
      this.steer += clamp(input.steer - this.steer, -dt * 7, dt * 7);

      const wantDrift = input.drift && Math.abs(this.steer) > 0.25 && fwd > 190;
      if (wantDrift && !this.drifting) {
        this.drifting = true;
        this.driftDir = Math.sign(this.steer);
        this.driftCharge = 0;
      }
      if (this.drifting) {
        if (!input.drift || fwd < 120) {
          // Release: a held drift pays out as a boost, in two tiers.
          if (this.driftCharge > 1.15) this.boostTimer = Math.max(this.boostTimer, 1.15);
          else if (this.driftCharge > 0.55) this.boostTimer = Math.max(this.boostTimer, 0.65);
          this.drifting = false;
          this.driftCharge = 0;
        } else {
          this.driftCharge += dt;
        }
      }
      const turn = this.drifting
        ? this.driftDir * authority * (0.72 + Math.abs(this.steer) * 0.55)
        : this.steer * authority;
      this.angle += turn * dt * (fwd < -5 ? -1 : 1);

      // Engine, brakes and reverse.
      const cap = this.boosting ? BOOST_SPEED
        : MAX_SPEED * (this.isPlayer ? 1 : this.skill) *
          (this.featherTimer > 0 ? 1.07 : 1) *
          (this.anchorTimer > 0 ? 0.55 : 1) *
          (this.offTrack ? 0.42 : 1);
      if (input.throttle > 0) {
        const push = ACCEL * input.throttle * (fwd < cap ? 1 : 0);
        this.vx += fx * push * dt;
        this.vy += fy * push * dt;
      } else if (input.throttle < 0) {
        if (fwd > 30) {
          this.vx -= fx * BRAKE * dt;
          this.vy -= fy * BRAKE * dt;
        } else if (fwd > -REVERSE_MAX) {
          this.vx -= fx * ACCEL * 0.55 * dt;
          this.vy -= fy * ACCEL * 0.55 * dt;
        }
      }
      if (this.boosting) {
        this.vx += fx * 620 * dt;
        this.vy += fy * 620 * dt;
      }
    }

    // Grip: bleed the sideways velocity. Drifting keeps the slide alive.
    const nfx = Math.cos(this.angle), nfy = Math.sin(this.angle);
    const along = this.vx * nfx + this.vy * nfy;
    let sideX = this.vx - along * nfx, sideY = this.vy - along * nfy;
    const grip = this.drifting ? 1.7 : (this.featherTimer > 0 ? 9.5 : 7.5);
    const keep = Math.exp(-grip * dt);
    sideX *= keep; sideY *= keep;
    this.vx = along * nfx + sideX;
    this.vy = along * nfy + sideY;

    // Drag and the off-track rumble strip of wet grass.
    const drag = this.offTrack ? 1.15 : 0.32;
    const damp = Math.exp(-drag * dt);
    this.vx *= damp; this.vy *= damp;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    for (const key of ['boostTimer', 'shieldTimer', 'featherTimer', 'anchorTimer', 'itemCooldown', 'bumpCooldown']) {
      if (this[key] > 0) this[key] -= dt;
    }
    this.updateProgress(raceTime);
  }

  updateProgress(raceTime) {
    const near = nearestSample(this.x, this.y, this.sampleIndex);
    const n = SAMPLES.length;
    let delta = near.index - this.sampleIndex;
    if (delta > n / 2) delta -= n;
    if (delta < -n / 2) delta += n;
    // Ignore wild snaps (a shove across the infield is not progress).
    if (Math.abs(delta) < 160) this.progress += delta;
    this.sampleIndex = near.index;
    this.offTrack = near.dist > TRACK_HALF_WIDTH && !onBridge(this.x, this.y);
    const lapNow = Math.floor(this.progress / n) + 1;
    if (lapNow > this.lap && this.progress > 0) {
      const lapTime = raceTime - this.lapStart;
      if (this.lapStart > 0 && lapTime > 5) this.bestLap = Math.min(this.bestLap, lapTime);
      this.lapStart = raceTime;
      this.lap = lapNow;
      this.justLapped = true;
    }
  }

  // A hit spins the kart once — unless a soap bubble pops instead.
  takeHit() {
    if (this.shieldTimer > 0) {
      this.shieldTimer = 0;
      return 'shielded';
    }
    if (this.spinTimer <= 0) {
      this.spinTimer = 1.15;
      this.item = null;
      return 'spun';
    }
    return 'already';
  }
}

// Rival brain: chase a point on the racing line, brake for curvature,
// drift the long bends, and keep the pack honest with mild rubber-banding.
export function aiInput(kart, raceTime, playerProgress) {
  const lookAhead = 26 + Math.floor(kart.speed / 14);
  const wobble = Math.sin(raceTime * 0.35 + kart.wobblePhase) * 22;
  const target = offsetPoint(kart.sampleIndex + lookAhead, kart.lineBias + wobble);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  // Curvature ahead decides the throttle: lift early, never park it.
  const here = sampleAt(kart.sampleIndex + 12).angle;
  const ahead = sampleAt(kart.sampleIndex + 64).angle;
  let bend = Math.abs(ahead - here);
  if (bend > Math.PI) bend = Math.PI * 2 - bend;
  let throttle = bend > 1.15 ? 0.25 : bend > 0.75 ? 0.6 : 1;
  if (Math.abs(diff) > 1.1) throttle = Math.min(throttle, 0.1);

  // Rubber band, kept gentle so positions still mean something.
  const gap = kart.progress - playerProgress;
  kart.skill = clamp(kart.skill + (gap > 260 ? -0.0006 : gap < -260 ? 0.0006 : 0), 0.86, 1.06);

  const drift = bend > 0.55 && kart.speed > 300 && Math.abs(diff) > 0.18;
  return { throttle, steer: clamp(diff * 2.1, -1, 1), drift };
}

// Kart-to-kart contact: shove apart, trade a little speed, no tunnelling.
export function resolveCollisions(karts, onBump) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 44;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
        if (onBump && (a.isPlayer || b.isPlayer) && Math.abs(rel) > 60) onBump();
      }
    }
  }
}
