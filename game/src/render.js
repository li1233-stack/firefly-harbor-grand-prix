// All painting: the harbour circuit is pre-rendered once to an offscreen
// canvas (water, island, asphalt, kerbs, bridge, landmarks), then each
// frame draws the camera slice, karts, crates, particles and the HUD.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, PALETTE, ITEMS, clamp, formatTime, makeRng } from './config.js';
import { SAMPLES, TRACK_HALF_WIDTH, START_INDEX, BRIDGE, LANDMARKS, sampleAt } from './track.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strokePath(ctx, width, style, offset = 0) {
  ctx.beginPath();
  const n = SAMPLES.length;
  for (let i = 0; i <= n; i += 2) {
    const s = SAMPLES[i % n];
    const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
    const x = s.x + nx * offset, y = s.y + ny * offset;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = this.paintWorld();
    this.minimap = this.paintMinimap();
  }

  paintWorld() {
    const c = document.createElement('canvas');
    c.width = WORLD_W; c.height = WORLD_H;
    const g = c.getContext('2d');
    const rng = makeRng(20261223);

    // Night harbour water with moonlit ripples.
    const grad = g.createLinearGradient(0, 0, 0, WORLD_H);
    grad.addColorStop(0, PALETTE.deepWater);
    grad.addColorStop(1, PALETTE.water);
    g.fillStyle = grad;
    g.fillRect(0, 0, WORLD_W, WORLD_H);
    g.strokeStyle = 'rgba(184,241,255,0.16)';
    g.lineWidth = 2;
    for (let i = 0; i < 260; i++) {
      const x = rng() * WORLD_W, y = rng() * WORLD_H, w = 18 + rng() * 46;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.stroke();
    }

    // The island: sand rim, then grass, both following a fat track stroke.
    strokePath(g, (TRACK_HALF_WIDTH + 150) * 2, PALETTE.sand);
    strokePath(g, (TRACK_HALF_WIDTH + 108) * 2, PALETTE.grassDark);
    strokePath(g, (TRACK_HALF_WIDTH + 84) * 2, PALETTE.grass);
    // Infield meadow blobs so the middle is not bare water.
    g.fillStyle = PALETTE.grass;
    for (const [x, y, r] of [[1300, 950, 430], [900, 700, 300], [1750, 1000, 280], [1350, 480, 210]]) {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let i = 0; i < 500; i++) {
      g.beginPath();
      g.arc(rng() * WORLD_W, rng() * WORLD_H, 2 + rng() * 5, 0, Math.PI * 2);
      g.fill();
    }

    // Kerbs: alternating red/white blocks along both edges.
    for (let i = 0; i < SAMPLES.length; i += 6) {
      const s = SAMPLES[i];
      const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
      g.fillStyle = (i / 6) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      for (const side of [-1, 1]) {
        g.save();
        g.translate(s.x + nx * side * (TRACK_HALF_WIDTH + 9), s.y + ny * side * (TRACK_HALF_WIDTH + 9));
        g.rotate(s.angle);
        g.fillRect(-14, -9, 28, 18);
        g.restore();
      }
    }

    // Asphalt with a pale centre dashes line.
    strokePath(g, TRACK_HALF_WIDTH * 2, PALETTE.asphalt);
    strokePath(g, TRACK_HALF_WIDTH * 2 - 26, '#454c63');
    g.setLineDash([34, 40]);
    strokePath(g, 5, 'rgba(255,248,231,0.55)');
    g.setLineDash([]);
    // Tyre-worn racing line.
    strokePath(g, 64, 'rgba(20,24,43,0.13)');

    // Start/finish checker band and the gantry posts.
    const st = sampleAt(START_INDEX);
    g.save();
    g.translate(st.x, st.y);
    g.rotate(st.angle);
    const cell = 16;
    for (let row = 0; row < 2; row++) {
      for (let col = -6; col < 6; col++) {
        g.fillStyle = (row + col) % 2 === 0 ? '#14182b' : '#fff8e7';
        g.fillRect(row * cell - cell, col * cell, cell, cell);
      }
    }
    g.restore();

    // Plank-bridge shortcut over the shallows.
    g.save();
    g.strokeStyle = '#8a5a33';
    g.lineWidth = BRIDGE.halfWidth * 2 + 14;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(BRIDGE.x1, BRIDGE.y1); g.lineTo(BRIDGE.x2, BRIDGE.y2); g.stroke();
    g.strokeStyle = '#b07a45';
    g.lineWidth = BRIDGE.halfWidth * 2;
    g.beginPath(); g.moveTo(BRIDGE.x1, BRIDGE.y1); g.lineTo(BRIDGE.x2, BRIDGE.y2); g.stroke();
    const bang = Math.atan2(BRIDGE.y2 - BRIDGE.y1, BRIDGE.x2 - BRIDGE.x1);
    g.strokeStyle = 'rgba(90,55,25,0.6)';
    g.lineWidth = 3;
    for (let t = 0.03; t < 1; t += 0.045) {
      const x = BRIDGE.x1 + (BRIDGE.x2 - BRIDGE.x1) * t;
      const y = BRIDGE.y1 + (BRIDGE.y2 - BRIDGE.y1) * t;
      const nx = Math.cos(bang + Math.PI / 2), ny = Math.sin(bang + Math.PI / 2);
      g.beginPath();
      g.moveTo(x - nx * BRIDGE.halfWidth, y - ny * BRIDGE.halfWidth);
      g.lineTo(x + nx * BRIDGE.halfWidth, y + ny * BRIDGE.halfWidth);
      g.stroke();
    }
    g.restore();

    this.paintLandmarks(g, rng);

    // Lanterns ringing the circuit: the fireflies of the title.
    for (let i = 0; i < SAMPLES.length; i += 24) {
      const s = SAMPLES[i];
      const nx = Math.cos(s.angle + Math.PI / 2), ny = Math.sin(s.angle + Math.PI / 2);
      for (const side of [-1, 1]) {
        const x = s.x + nx * side * (TRACK_HALF_WIDTH + 34);
        const y = s.y + ny * side * (TRACK_HALF_WIDTH + 34);
        g.strokeStyle = '#3a2c1c';
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(x, y + 16); g.lineTo(x, y - 8); g.stroke();
        const glow = g.createRadialGradient(x, y - 14, 2, x, y - 14, 30);
        glow.addColorStop(0, 'rgba(255,217,122,0.95)');
        glow.addColorStop(1, 'rgba(255,217,122,0)');
        g.fillStyle = glow;
        g.beginPath(); g.arc(x, y - 14, 30, 0, Math.PI * 2); g.fill();
        g.fillStyle = PALETTE.lantern;
        g.beginPath(); g.arc(x, y - 14, 6, 0, Math.PI * 2); g.fill();
      }
    }
    return c;
  }

  paintLandmarks(g, rng) {
    const L = LANDMARKS;
    // Lighthouse on the hairpin point, beam sweeping the water.
    g.save();
    g.translate(L.lighthouse.x, L.lighthouse.y);
    g.fillStyle = 'rgba(255,240,180,0.13)';
    g.beginPath();
    g.moveTo(0, -70); g.lineTo(-420, -190); g.lineTo(-420, 30); g.closePath(); g.fill();
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? '#e84a4a' : '#fff8e7';
      const w = 54 - i * 5;
      g.fillRect(-w / 2, -i * 26, w, 27);
    }
    g.fillStyle = '#2b2f45';
    g.fillRect(-17, -152, 34, 24);
    g.fillStyle = PALETTE.lantern;
    g.beginPath(); g.arc(0, -140, 10, 0, Math.PI * 2); g.fill();
    g.restore();

    // Grandstand along the start straight, crowd as confetti dots.
    g.save();
    g.translate(L.grandstand.x, L.grandstand.y);
    g.fillStyle = '#5b4a8a';
    roundRect(g, -330, -52, 660, 104, 14); g.fill();
    const crowd = ['#ffd97a', '#ff6b9d', '#7be0d3', '#fff8e7', '#f28c28', '#b8f1ff'];
    for (let i = 0; i < 420; i++) {
      g.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      g.beginPath();
      g.arc(-315 + rng() * 630, -40 + rng() * 80, 3.4, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#fff8e7';
    g.font = 'bold 30px "Trebuchet MS", sans-serif';
    g.textAlign = 'center';
    g.fillText('FIREFLY HARBOR GRAND PRIX', 0, -66);
    g.restore();

    // Fish-market stalls inside the S-bend.
    g.save();
    g.translate(L.market.x, L.market.y);
    const awnings = ['#e84a6f', '#12b5a5', '#f28c28', '#7c5cd6', '#4a90d9', '#58b368'];
    for (let i = 0; i < 6; i++) {
      const x = (i % 3) * 92 - 92, y = Math.floor(i / 3) * 84 - 42;
      g.fillStyle = '#6b4a2f';
      g.fillRect(x - 34, y - 8, 68, 40);
      g.fillStyle = awnings[i];
      g.beginPath();
      g.moveTo(x - 42, y - 8); g.lineTo(x, y - 38); g.lineTo(x + 42, y - 8);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,248,231,0.85)';
      for (let sIdx = -1; sIdx <= 1; sIdx++) g.fillRect(x + sIdx * 22 - 5, y - 22, 10, 14);
    }
    g.restore();

    // Ferris wheel by the last corner.
    g.save();
    g.translate(L.ferris.x, L.ferris.y);
    g.strokeStyle = 'rgba(255,248,231,0.8)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(0, -90, 86, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = Math.cos(a) * 86, y = -90 + Math.sin(a) * 86;
      g.beginPath(); g.moveTo(0, -90); g.lineTo(x, y); g.stroke();
      g.fillStyle = ['#ffd97a', '#ff6b9d', '#7be0d3', '#f28c28'][i % 4];
      g.beginPath(); g.arc(x, y + 10, 11, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = '#2b2f45';
    g.lineWidth = 8;
    g.beginPath(); g.moveTo(0, -90); g.lineTo(-44, 30); g.moveTo(0, -90); g.lineTo(44, 30); g.stroke();
    g.restore();

    // Moored boats with lanterns.
    for (const [x, y] of L.boats) {
      g.save();
      g.translate(x, y);
      g.rotate(rng() * Math.PI);
      g.fillStyle = '#7a4a2b';
      g.beginPath();
      g.moveTo(-52, 0); g.lineTo(52, 0); g.lineTo(34, 22); g.lineTo(-34, 22);
      g.closePath(); g.fill();
      g.strokeStyle = '#3a2c1c'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -58); g.stroke();
      g.fillStyle = '#fff8e7';
      g.beginPath(); g.moveTo(0, -58); g.lineTo(0, -4); g.lineTo(34, -4); g.closePath(); g.fill();
      g.fillStyle = PALETTE.lantern;
      g.beginPath(); g.arc(-40, -8, 6, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    // Pine trees scattered on the grass (kept off the asphalt by distance).
    for (let i = 0; i < 240; i++) {
      const x = 80 + rng() * (WORLD_W - 160), y = 80 + rng() * (WORLD_H - 160);
      let clear = true;
      for (let s = 0; s < SAMPLES.length; s += 10) {
        const dx = SAMPLES[s].x - x, dy = SAMPLES[s].y - y;
        if (dx * dx + dy * dy < 150 * 150) { clear = false; break; }
      }
      if (!clear) continue;
      g.fillStyle = '#5a3d22';
      g.fillRect(x - 3, y, 6, 12);
      g.fillStyle = ['#1f5c38', '#27754a', '#2e8b57'][Math.floor(rng() * 3)];
      g.beginPath();
      g.moveTo(x, y - 34); g.lineTo(x - 17, y + 4); g.lineTo(x + 17, y + 4);
      g.closePath(); g.fill();
    }
  }

  paintMinimap() {
    const c = document.createElement('canvas');
    c.width = 248; c.height = 168;
    const g = c.getContext('2d');
    const sx = c.width / WORLD_W, sy = c.height / WORLD_H;
    g.beginPath();
    SAMPLES.forEach((s, i) => {
      if (i === 0) g.moveTo(s.x * sx, s.y * sy); else g.lineTo(s.x * sx, s.y * sy);
    });
    g.closePath();
    g.lineWidth = 9;
    g.strokeStyle = 'rgba(255,248,231,0.9)';
    g.lineJoin = 'round';
    g.stroke();
    g.lineWidth = 5;
    g.strokeStyle = '#3c4257';
    g.stroke();
    return c;
  }

  draw(state) {
    const g = this.ctx;
    const { camera, karts, crates, particles, time } = state;
    g.fillStyle = PALETTE.night;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.save();
    g.translate(-camera.x, -camera.y);
    g.drawImage(this.world, 0, 0);
    for (const crate of crates) if (crate.taken <= 0) this.drawCrate(g, crate, time);
    for (const p of particles) {
      g.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.85;
      g.fillStyle = p.color;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
    g.globalAlpha = 1;
    const sorted = [...karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(g, kart, time);
    g.restore();

    // Vignette to keep the eye on the racing.
    const vg = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(5,8,25,0.42)');
    g.fillStyle = vg;
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    if (state.mode === 'title') this.drawTitle(state);
    else if (state.mode === 'results') this.drawResults(state);
    else this.drawHud(state);
    if (state.mode === 'countdown') this.drawCountdown(state);
    if (state.mode === 'paused') this.drawPaused(state);
  }

  drawCrate(g, crate, time) {
    const bob = Math.sin(time * 3 + crate.x * 0.01) * 4;
    g.save();
    g.translate(crate.x, crate.y + bob);
    const glow = g.createRadialGradient(0, 0, 4, 0, 0, 44);
    glow.addColorStop(0, 'rgba(255,217,122,0.75)');
    glow.addColorStop(1, 'rgba(255,217,122,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill();
    g.rotate(Math.sin(time * 2 + crate.y * 0.01) * 0.18);
    g.fillStyle = '#ffcf4d';
    roundRect(g, -19, -19, 38, 38, 8); g.fill();
    g.strokeStyle = '#b97e10'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff8e7';
    g.font = 'bold 26px "Trebuchet MS", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('?', 0, 1);
    g.restore();
  }

  drawKart(g, kart, time) {
    g.save();
    g.translate(kart.x, kart.y);
    // Soft shadow.
    g.fillStyle = 'rgba(8,10,25,0.35)';
    g.beginPath(); g.ellipse(3, 8, 30, 17, 0, 0, Math.PI * 2); g.fill();
    g.rotate(kart.angle);
    const lean = kart.drifting ? kart.driftDir * 0.16 : kart.steer * 0.05;
    g.rotate(lean);

    // Boost flames read before anything else.
    if (kart.boosting) {
      const flick = 26 + Math.sin(time * 42 + kart.place) * 9;
      for (const side of [-9, 9]) {
        const flame = g.createLinearGradient(-24, side, -24 - flick, side);
        flame.addColorStop(0, '#fff3b0');
        flame.addColorStop(0.45, '#ff9f43');
        flame.addColorStop(1, 'rgba(232,74,74,0)');
        g.fillStyle = flame;
        g.beginPath();
        g.moveTo(-22, side - 6); g.lineTo(-24 - flick, side); g.lineTo(-22, side + 6);
        g.closePath(); g.fill();
      }
    }
    // Wheels.
    g.fillStyle = '#191c2b';
    for (const [wx, wy] of [[16, -17], [16, 17], [-16, -18], [-16, 18]]) {
      roundRect(g, wx - 8, wy - 6, 16, 12, 4); g.fill();
    }
    // Body: nose cone, side pods, seat and spoiler in the racer's colours.
    g.fillStyle = kart.info.body;
    roundRect(g, -24, -16, 48, 32, 12); g.fill();
    g.beginPath();
    g.moveTo(14, -11); g.lineTo(34, 0); g.lineTo(14, 11);
    g.closePath(); g.fill();
    g.fillStyle = kart.info.trim;
    roundRect(g, -6, -16, 12, 32, 5); g.fill();
    g.fillStyle = kart.info.body;
    roundRect(g, -30, -20, 9, 40, 4); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    roundRect(g, 2, -13, 18, 7, 3); g.fill();
    // Driver: helmet, visor and a scarf that streams with speed.
    g.strokeStyle = kart.info.trim;
    g.lineWidth = 5;
    g.lineCap = 'round';
    const scarf = 12 + kart.speed / 26;
    g.beginPath();
    g.moveTo(-6, 0);
    g.quadraticCurveTo(-6 - scarf * 0.6, Math.sin(time * 9 + kart.place * 2) * 5, -6 - scarf, Math.sin(time * 7 + kart.place) * 7);
    g.stroke();
    g.fillStyle = kart.info.hat;
    g.beginPath(); g.arc(-2, 0, 11, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b8f1ff';
    g.beginPath(); g.arc(3, 0, 6.5, -1.1, 1.1); g.fill();
    g.restore();

    // Status tells float above the kart so they read at a glance.
    if (kart.shieldTimer > 0) {
      g.save();
      g.translate(kart.x, kart.y);
      const r = 40 + Math.sin(time * 5) * 3;
      const bubble = g.createRadialGradient(-12, -14, 4, 0, 0, r);
      bubble.addColorStop(0, 'rgba(255,255,255,0.5)');
      bubble.addColorStop(0.7, 'rgba(150,220,255,0.14)');
      bubble.addColorStop(1, 'rgba(150,220,255,0.45)');
      g.fillStyle = bubble;
      g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    if (kart.spinTimer > 0) {
      g.save();
      g.translate(kart.x, kart.y - 34);
      g.fillStyle = PALETTE.lantern;
      g.font = 'bold 20px "Trebuchet MS", sans-serif';
      g.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const a = time * 7 + (i / 3) * Math.PI * 2;
        g.fillText('★', Math.cos(a) * 20, Math.sin(a) * 7);
      }
      g.restore();
    }
    if (kart.anchorTimer > 0) {
      g.save();
      g.translate(kart.x, kart.y - 46);
      g.font = '26px "Trebuchet MS", sans-serif';
      g.textAlign = 'center';
      g.fillText('⚓', 0, 0);
      g.restore();
    }
    if (!kart.isPlayer) {
      g.save();
      g.font = 'bold 13px "Trebuchet MS", sans-serif';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(10,13,32,0.55)';
      const w = g.measureText(kart.info.name).width + 12;
      roundRect(g, kart.x - w / 2, kart.y - 52, w, 18, 8); g.fill();
      g.fillStyle = '#fff8e7';
      g.fillText(kart.info.name, kart.x, kart.y - 39);
      g.restore();
    } else {
      // A bobbing arrow so the player never loses their own kart.
      g.save();
      g.translate(kart.x, kart.y - 52 + Math.sin(time * 4) * 4);
      g.fillStyle = '#ffe066';
      g.strokeStyle = '#8a6d00'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 10); g.lineTo(-10, -6); g.lineTo(10, -6);
      g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
  }

  panel(g, x, y, w, h) {
    g.fillStyle = 'rgba(13,17,40,0.78)';
    roundRect(g, x, y, w, h, 16); g.fill();
    g.strokeStyle = 'rgba(255,217,122,0.5)';
    g.lineWidth = 2; g.stroke();
  }

  drawHud(state) {
    const g = this.ctx;
    const p = state.player;
    g.textBaseline = 'alphabetic';

    // Position and lap, big enough to read at thumbnail size.
    this.panel(g, 22, 20, 252, 108);
    g.fillStyle = '#ffd97a';
    g.font = 'bold 58px "Trebuchet MS", sans-serif';
    g.textAlign = 'left';
    g.fillText(`${state.playerPosition}`, 42, 84);
    g.font = 'bold 24px "Trebuchet MS", sans-serif';
    g.fillStyle = '#fff8e7';
    g.fillText(`/ 8`, 92, 84);
    g.font = 'bold 27px "Trebuchet MS", sans-serif';
    g.fillText(`LAP ${Math.min(p.lap, 3)}/3`, 140, 62);
    g.font = '19px "Trebuchet MS", sans-serif';
    g.fillStyle = '#b8f1ff';
    g.fillText(formatTime(state.raceTime), 140, 94);
    if (p.bestLap < Infinity) {
      g.font = '15px "Trebuchet MS", sans-serif';
      g.fillText(`best ${formatTime(p.bestLap)}`, 42, 116);
    }

    // Held item slot, top centre, with its name and the fire key.
    this.panel(g, VIEW_W / 2 - 150, 20, 300, 84);
    g.textAlign = 'center';
    if (p.item) {
      this.drawItemIcon(g, p.item, VIEW_W / 2 - 96, 62, 30);
      g.fillStyle = '#fff8e7';
      g.font = 'bold 25px "Trebuchet MS", sans-serif';
      g.fillText(ITEMS[p.item].label, VIEW_W / 2 + 34, 58);
      g.font = '16px "Trebuchet MS", sans-serif';
      g.fillStyle = '#ffd97a';
      g.fillText('press E or click to use', VIEW_W / 2 + 34, 84);
    } else {
      g.fillStyle = 'rgba(255,248,231,0.65)';
      g.font = 'bold 22px "Trebuchet MS", sans-serif';
      g.fillText('grab a glowing ? crate', VIEW_W / 2, 58);
      g.font = '15px "Trebuchet MS", sans-serif';
      g.fillText('items turn races around', VIEW_W / 2, 82);
    }

    // Live standings, right side.
    this.panel(g, VIEW_W - 226, 20, 204, 252);
    g.textAlign = 'left';
    g.fillStyle = '#ffd97a';
    g.font = 'bold 17px "Trebuchet MS", sans-serif';
    g.fillText('STANDINGS', VIEW_W - 206, 48);
    state.standings.forEach((kart, i) => {
      const y = 78 + i * 24;
      g.fillStyle = kart.info.body;
      g.beginPath(); g.arc(VIEW_W - 196, y - 5, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = kart.isPlayer ? '#ffe066' : '#fff8e7';
      g.font = `${kart.isPlayer ? 'bold ' : ''}17px "Trebuchet MS", sans-serif`;
      g.fillText(`${i + 1}. ${kart.info.name}`, VIEW_W - 180, y);
      g.fillStyle = 'rgba(255,248,231,0.6)';
      g.font = '14px "Trebuchet MS", sans-serif';
      g.textAlign = 'right';
      g.fillText(kart.finished ? 'FIN' : `L${Math.min(kart.lap, 3)}`, VIEW_W - 40, y);
      g.textAlign = 'left';
    });

    // Minimap with every kart as a coloured dot.
    this.panel(g, 22, VIEW_H - 196, 268, 176);
    g.drawImage(this.minimap, 32, VIEW_H - 186);
    for (const kart of state.karts) {
      const x = 32 + (kart.x / WORLD_W) * 248;
      const y = VIEW_H - 186 + (kart.y / WORLD_H) * 168;
      g.fillStyle = kart.info.body;
      g.strokeStyle = kart.isPlayer ? '#ffe066' : 'rgba(10,13,32,0.7)';
      g.lineWidth = kart.isPlayer ? 3 : 1.5;
      g.beginPath(); g.arc(x, y, kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    // Speedometer and drift charge, bottom right.
    this.panel(g, VIEW_W - 226, VIEW_H - 132, 204, 112);
    g.textAlign = 'center';
    g.fillStyle = '#fff8e7';
    g.font = 'bold 44px "Trebuchet MS", sans-serif';
    g.fillText(`${Math.round(p.speed * 0.36)}`, VIEW_W - 150, VIEW_H - 66);
    g.font = '16px "Trebuchet MS", sans-serif';
    g.fillStyle = '#b8f1ff';
    g.fillText('km/h', VIEW_W - 78, VIEW_H - 66);
    const charge = clamp(p.driftCharge / 1.15, 0, 1);
    g.fillStyle = 'rgba(255,248,231,0.18)';
    roundRect(g, VIEW_W - 206, VIEW_H - 50, 164, 14, 7); g.fill();
    if (charge > 0) {
      g.fillStyle = charge >= 1 ? '#ff9f43' : charge > 0.48 ? '#ffd97a' : '#7be0d3';
      roundRect(g, VIEW_W - 206, VIEW_H - 50, 164 * charge, 14, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,248,231,0.75)';
    g.font = '13px "Trebuchet MS", sans-serif';
    g.fillText(p.drifting ? 'DRIFT — release for boost!' : 'hold SHIFT in bends to drift', VIEW_W - 124, VIEW_H - 26);

    // Centre announcements: lap calls, item hits, final lap.
    if (state.message && state.time < state.messageUntil) {
      const alpha = clamp((state.messageUntil - state.time) / 0.5, 0, 1);
      g.globalAlpha = alpha;
      g.textAlign = 'center';
      g.font = 'bold 46px "Trebuchet MS", sans-serif';
      g.lineWidth = 8;
      g.strokeStyle = 'rgba(10,13,32,0.85)';
      g.strokeText(state.message, VIEW_W / 2, 190);
      g.fillStyle = '#ffe066';
      g.fillText(state.message, VIEW_W / 2, 190);
      if (state.subMessage) {
        g.font = 'bold 22px "Trebuchet MS", sans-serif';
        g.strokeText(state.subMessage, VIEW_W / 2, 226);
        g.fillStyle = '#fff8e7';
        g.fillText(state.subMessage, VIEW_W / 2, 226);
      }
      g.globalAlpha = 1;
    }
    if (p.offTrack && state.mode === 'race') {
      g.textAlign = 'center';
      g.font = 'bold 20px "Trebuchet MS", sans-serif';
      g.fillStyle = '#ffb3b3';
      g.fillText('wet grass — back on the tarmac!', VIEW_W / 2, VIEW_H - 34);
    }
  }

  drawItemIcon(g, key, x, y, size) {
    g.save();
    g.translate(x, y);
    const s = size / 30;
    g.scale(s, s);
    if (key === 'pepper') {
      g.fillStyle = '#e84a4a';
      g.beginPath();
      g.moveTo(-6, -16);
      g.quadraticCurveTo(20, -8, 12, 16);
      g.quadraticCurveTo(8, 26, -2, 22);
      g.quadraticCurveTo(-16, 4, -6, -16);
      g.fill();
      g.strokeStyle = '#2e8b57'; g.lineWidth = 5; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-6, -16); g.quadraticCurveTo(-2, -26, 8, -26); g.stroke();
    } else if (key === 'bubble') {
      const bubble = g.createRadialGradient(-8, -10, 3, 0, 0, 24);
      bubble.addColorStop(0, 'rgba(255,255,255,0.9)');
      bubble.addColorStop(0.7, 'rgba(150,220,255,0.25)');
      bubble.addColorStop(1, 'rgba(150,220,255,0.7)');
      g.fillStyle = bubble;
      g.beginPath(); g.arc(0, 0, 23, 0, Math.PI * 2); g.fill();
    } else if (key === 'ink') {
      g.fillStyle = '#2b2f45';
      g.beginPath(); g.arc(0, -4, 15, 0, Math.PI * 2); g.fill();
      for (let i = -2; i <= 2; i++) {
        g.strokeStyle = '#2b2f45'; g.lineWidth = 5; g.lineCap = 'round';
        g.beginPath();
        g.moveTo(i * 7, 8);
        g.quadraticCurveTo(i * 9, 18, i * 6, 26);
        g.stroke();
      }
      g.fillStyle = '#fff8e7';
      g.beginPath(); g.arc(-5, -8, 3.4, 0, Math.PI * 2); g.arc(5, -8, 3.4, 0, Math.PI * 2); g.fill();
    } else if (key === 'anchor') {
      g.font = '44px "Trebuchet MS", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('⚓', 0, 2);
    } else if (key === 'feather') {
      g.fillStyle = '#fff8e7';
      g.save();
      g.rotate(-0.6);
      g.beginPath();
      g.moveTo(0, -26);
      g.quadraticCurveTo(20, -8, 6, 18);
      g.quadraticCurveTo(0, 26, -4, 18);
      g.quadraticCurveTo(-14, -6, 0, -26);
      g.fill();
      g.strokeStyle = '#d9c9a3'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, -24); g.lineTo(-2, 26); g.stroke();
      g.restore();
    }
    g.restore();
  }

  drawCountdown(state) {
    const g = this.ctx;
    const n = Math.ceil(state.countdown);
    g.textAlign = 'center';
    g.font = 'bold 150px "Trebuchet MS", sans-serif';
    g.lineWidth = 16;
    g.strokeStyle = 'rgba(10,13,32,0.85)';
    const label = state.countdown <= 0 ? 'GO!' : `${n}`;
    g.strokeText(label, VIEW_W / 2, VIEW_H / 2 - 40);
    g.fillStyle = state.countdown <= 0 ? '#7be0d3' : '#ffe066';
    g.fillText(label, VIEW_W / 2, VIEW_H / 2 - 40);
    g.font = 'bold 24px "Trebuchet MS", sans-serif';
    g.fillStyle = '#fff8e7';
    g.fillText('3 laps · 8 karts · first across the line wins', VIEW_W / 2, VIEW_H / 2 + 6);
  }

  drawTitle(state) {
    const g = this.ctx;
    g.fillStyle = 'rgba(8,11,30,0.45)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(g, VIEW_W / 2 - 430, 64, 860, 470);
    g.textAlign = 'center';
    g.fillStyle = '#ffd97a';
    g.font = 'bold 64px "Trebuchet MS", sans-serif';
    g.fillText('FIREFLY HARBOR', VIEW_W / 2, 152);
    g.fillStyle = '#7be0d3';
    g.font = 'bold 44px "Trebuchet MS", sans-serif';
    g.fillText('G R A N D   P R I X', VIEW_W / 2, 206);
    g.fillStyle = '#fff8e7';
    g.font = '21px "Trebuchet MS", sans-serif';
    g.fillText('Eight karts, three lantern-lit laps, one plank-bridge shortcut.', VIEW_W / 2, 248);
    g.fillText('Drift the bends to charge a boost, grab ? crates, and cross first.', VIEW_W / 2, 278);

    // Item legend with icons.
    const keys = Object.keys(ITEMS);
    keys.forEach((key, i) => {
      const x = VIEW_W / 2 - 320 + i * 160;
      this.drawItemIcon(g, key, x, 340, 30);
      g.fillStyle = '#fff8e7';
      g.font = 'bold 15px "Trebuchet MS", sans-serif';
      g.fillText(ITEMS[key].label, x, 392);
    });

    g.font = '19px "Trebuchet MS", sans-serif';
    g.fillStyle = '#b8f1ff';
    g.fillText('Drive: WASD / arrows    Drift: hold SHIFT    Item: E or click', VIEW_W / 2, 442);
    g.fillText('Pause: P    Mute: M    Restart: R', VIEW_W / 2, 472);

    const hover = state.mouseInButton;
    g.fillStyle = hover ? '#12b5a5' : '#0e7c72';
    roundRect(g, VIEW_W / 2 - 170, 556, 340, 72, 18); g.fill();
    g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff8e7';
    g.font = 'bold 34px "Trebuchet MS", sans-serif';
    g.fillText('▶  START RACE', VIEW_W / 2, 604);
    g.font = '16px "Trebuchet MS", sans-serif';
    g.fillStyle = 'rgba(255,248,231,0.8)';
    g.fillText('or press Enter — you drive Pip\'s teal kart, 8th on the grid', VIEW_W / 2, 662);
  }

  drawResults(state) {
    const g = this.ctx;
    g.fillStyle = 'rgba(8,11,30,0.5)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(g, VIEW_W / 2 - 400, 48, 800, 560);
    g.textAlign = 'center';
    const place = state.playerPosition;
    g.fillStyle = place === 1 ? '#ffe066' : '#ffd97a';
    g.font = 'bold 52px "Trebuchet MS", sans-serif';
    g.fillText(place === 1 ? '🏆 YOU WIN THE HARBOR!' : `FINISHED ${place}${['st', 'nd', 'rd'][place - 1] || 'th'}`, VIEW_W / 2, 122);
    g.fillStyle = '#fff8e7';
    g.font = '20px "Trebuchet MS", sans-serif';
    g.fillText(`Your time ${formatTime(state.player.finishTime)} · best lap ${formatTime(state.player.bestLap)}`, VIEW_W / 2, 156);

    // Podium blocks for the top three.
    const heights = [118, 84, 62];
    const xs = [VIEW_W / 2, VIEW_W / 2 - 190, VIEW_W / 2 + 190];
    for (let i = 0; i < 3; i++) {
      const kart = state.standings[i];
      if (!kart) continue;
      const x = xs[i], top = 420 - heights[i];
      g.fillStyle = ['#d9a441', '#9aa5b1', '#b0763c'][i];
      roundRect(g, x - 78, top, 156, heights[i], 8); g.fill();
      g.fillStyle = '#14182b';
      g.font = 'bold 44px "Trebuchet MS", sans-serif';
      g.fillText(`${i + 1}`, x, top + 52);
      // Mini kart portrait above the block.
      g.save();
      g.translate(x, top - 34);
      g.fillStyle = kart.info.body;
      roundRect(g, -30, -18, 60, 36, 12); g.fill();
      g.fillStyle = kart.info.trim;
      roundRect(g, -7, -18, 14, 36, 5); g.fill();
      g.fillStyle = kart.info.hat;
      g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.fill();
      g.restore();
      g.fillStyle = kart.isPlayer ? '#ffe066' : '#fff8e7';
      g.font = 'bold 22px "Trebuchet MS", sans-serif';
      g.fillText(kart.info.name, x, top - 62);
    }

    // Full classification.
    state.standings.forEach((kart, i) => {
      const y = 462 + i * 17;
      g.fillStyle = kart.isPlayer ? '#ffe066' : 'rgba(255,248,231,0.85)';
      g.font = `${kart.isPlayer ? 'bold ' : ''}16px "Trebuchet MS", sans-serif`;
      g.textAlign = 'left';
      g.fillText(`${i + 1}. ${kart.info.name} — “${kart.info.motto}”`, VIEW_W / 2 - 330, y);
      g.textAlign = 'right';
      g.fillText(kart.finished ? formatTime(kart.finishTime) : 'still racing', VIEW_W / 2 + 330, y);
      g.textAlign = 'center';
    });

    g.fillStyle = '#0e7c72';
    roundRect(g, VIEW_W / 2 - 170, 622, 340, 64, 16); g.fill();
    g.strokeStyle = '#ffe066'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#fff8e7';
    g.font = 'bold 29px "Trebuchet MS", sans-serif';
    g.fillText('↻  RACE AGAIN', VIEW_W / 2, 664);
  }

  drawPaused(state) {
    const g = this.ctx;
    g.fillStyle = 'rgba(8,11,30,0.55)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    this.panel(g, VIEW_W / 2 - 240, VIEW_H / 2 - 130, 480, 260);
    g.textAlign = 'center';
    g.fillStyle = '#ffd97a';
    g.font = 'bold 46px "Trebuchet MS", sans-serif';
    g.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 52);
    g.fillStyle = '#fff8e7';
    g.font = '20px "Trebuchet MS", sans-serif';
    g.fillText('P — resume      R — restart      M — mute', VIEW_W / 2, VIEW_H / 2 + 2);
    g.fillText('WASD / arrows drive · SHIFT drifts · E uses item', VIEW_W / 2, VIEW_H / 2 + 38);
    g.fillStyle = '#b8f1ff';
    g.fillText(state.muted ? 'sound: off' : 'sound: on', VIEW_W / 2, VIEW_H / 2 + 80);
  }
}
