// Canvas renderer: sunset bay scenery, kerbed asphalt, detailed karts and
// particles. Draws in world space under a camera transform the caller sets.
import { BOOST_PADS, CENTRELINE, SCENERY, SHORTCUT, START, START_S, TRACK_HALF, WORLD, pointAt } from './track.js';

const PTS = CENTRELINE.points;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function trackPath(ctx, halfWidth) {
  ctx.beginPath();
  for (let i = 0; i <= PTS.length; i++) {
    const p = PTS[i % PTS.length];
    const x = p.x + p.nx * halfWidth, y = p.y + p.ny * halfWidth;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawGrass(ctx, view) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD.height);
  grad.addColorStop(0, '#3f9e4d');
  grad.addColorStop(0.55, '#359145');
  grad.addColorStop(1, '#2c7a3a');
  ctx.fillStyle = grad;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  // Mowing stripes.
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  const stripe = 150;
  for (let x = Math.floor(view.x / stripe) * stripe; x < view.x + view.w; x += stripe * 2) {
    ctx.fillRect(x, view.y, stripe, view.h);
  }
  // The bay: a lake in the infield with a sandy rim.
  ctx.save();
  ctx.translate(1230, 1010);
  ctx.rotate(-0.12);
  ctx.fillStyle = '#e8d28a';
  ctx.beginPath(); ctx.ellipse(0, 0, 330, 165, 0, 0, Math.PI * 2); ctx.fill();
  const water = ctx.createLinearGradient(0, -150, 0, 150);
  water.addColorStop(0, '#4fc3e8');
  water.addColorStop(1, '#1d7fb8');
  ctx.fillStyle = water;
  ctx.beginPath(); ctx.ellipse(0, 0, 305, 142, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(-140 + i * 66, -52 + (i % 3) * 46, 34, 7, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  ctx.restore();
}

function drawShortcut(ctx) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#b98a52';
  ctx.lineWidth = SHORTCUT.half * 2 + 14;
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay);
  ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.stroke();
  ctx.strokeStyle = '#cfa15f';
  ctx.lineWidth = SHORTCUT.half * 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,82,40,0.55)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 30]);
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.ax, SHORTCUT.ay);
  ctx.lineTo(SHORTCUT.bx, SHORTCUT.by);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawTrack(ctx) {
  // Kerbs: alternate red and white dashes just outside the asphalt edge.
  for (const side of [1, -1]) {
    for (let i = 0; i < PTS.length; i += 6) {
      const a = PTS[i], b = PTS[(i + 6) % PTS.length];
      ctx.strokeStyle = (i / 6) % 2 === 0 ? '#e63946' : '#f1faee';
      ctx.lineWidth = 15;
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * side * (TRACK_HALF + 6), a.y + a.ny * side * (TRACK_HALF + 6));
      ctx.lineTo(b.x + b.nx * side * (TRACK_HALF + 6), b.y + b.ny * side * (TRACK_HALF + 6));
      ctx.stroke();
    }
  }
  // Asphalt ribbon: stroke the centreline with a round join.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#3a3f4a';
  ctx.lineWidth = TRACK_HALF * 2;
  ctx.beginPath();
  PTS.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = TRACK_HALF * 2 - 46;
  ctx.stroke();
  // Edge lines and centre dashes.
  for (const side of [1, -1]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    trackPath(ctx, side * (TRACK_HALF - 7));
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,230,109,0.75)';
  ctx.lineWidth = 5;
  ctx.setLineDash([34, 40]);
  ctx.beginPath();
  PTS.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

function drawStartFinish(ctx) {
  // Chequered finish line across the road.
  ctx.save();
  ctx.translate(START.x, START.y);
  ctx.rotate(START.angle);
  const cell = 16;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 12; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-cell * 1.5 + row * cell, -TRACK_HALF + col * cell, cell, cell);
    }
  }
  ctx.restore();
  // Grid slots behind the line.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2);
    const lateral = i % 2 === 0 ? -42 : 42;
    const p = pointAt(START_S - 70 - row * 86, lateral);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    ctx.strokeRect(-30, -24, 60, 48);
    ctx.restore();
  }
  ctx.restore();
  // Gantry over the line with the race name.
  const left = pointAt(START_S, TRACK_HALF + 26);
  const right = pointAt(START_S, -TRACK_HALF - 26);
  ctx.save();
  ctx.strokeStyle = '#22223b';
  ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(left.x, left.y); ctx.lineTo(right.x, right.y); ctx.stroke();
  ctx.fillStyle = '#22223b';
  for (const post of [left, right]) { ctx.beginPath(); ctx.arc(post.x, post.y, 15, 0, Math.PI * 2); ctx.fill(); }
  ctx.translate(START.x, START.y);
  ctx.rotate(START.angle + Math.PI / 2);
  ctx.fillStyle = '#ffe66d';
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ SUNSET BAY ★', 0, 0);
  ctx.restore();
}

function drawGrandstand(ctx) {
  const base = pointAt(START_S + 40, TRACK_HALF + 150);
  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.rotate(START.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  roundRect(ctx, -238, -52, 476, 118, 14); ctx.fill();
  ctx.fillStyle = '#4a4e69';
  roundRect(ctx, -246, -66, 476, 118, 14); ctx.fill();
  const crowd = ['#ff4757', '#ffa502', '#2ed573', '#1e90ff', '#eccc68', '#ff6b81', '#ffffff'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 42; i++) {
      ctx.fillStyle = crowd[(i * 7 + row * 3) % crowd.length];
      ctx.beginPath();
      ctx.arc(-224 + i * 11 + (row % 2) * 5, -44 + row * 24, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#22223b';
  roundRect(ctx, -256, -92, 496, 26, 8); ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.font = '900 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PRISM DRIFT GRAND PRIX', -8, -73);
  ctx.restore();
}

function drawScenery(ctx, view, time) {
  for (const flower of SCENERY.flowers) {
    if (flower.x < view.x - 20 || flower.x > view.x + view.w + 20 || flower.y < view.y - 20 || flower.y > view.y + view.h + 20) continue;
    ctx.fillStyle = flower.tone < 0.4 ? '#ffd93d' : flower.tone < 0.7 ? '#ff8fab' : '#ffffff';
    ctx.beginPath(); ctx.arc(flower.x, flower.y, 3.2, 0, Math.PI * 2); ctx.fill();
  }
  for (const rock of SCENERY.rocks) {
    if (rock.x < view.x - 60 || rock.x > view.x + view.w + 60 || rock.y < view.y - 60 || rock.y > view.y + view.h + 60) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(rock.x + 4, rock.y + 5, rock.r, rock.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rock.tone < 0.5 ? '#8d99ae' : '#778da9';
    ctx.beginPath(); ctx.ellipse(rock.x, rock.y, rock.r, rock.r * 0.78, rock.tone * 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const tree of SCENERY.trees) {
    if (tree.x < view.x - 90 || tree.x > view.x + view.w + 90 || tree.y < view.y - 90 || tree.y > view.y + view.h + 90) continue;
    const sway = Math.sin(time * 0.9 + tree.x * 0.01) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(tree.x + 9, tree.y + 12, tree.r, tree.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6d4c2f';
    ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r * 0.22, 0, Math.PI * 2); ctx.fill();
    const greens = ['#1b7a43', '#219653', '#27ae60', '#14532d'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = greens[(i + Math.floor(tree.tone * 4)) % greens.length];
      const ox = Math.cos(i * 1.7 + tree.tone * 6) * tree.r * 0.42 + sway;
      const oy = Math.sin(i * 1.7 + tree.tone * 6) * tree.r * 0.42;
      ctx.beginPath(); ctx.arc(tree.x + ox, tree.y + oy, tree.r * 0.62, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.3 + sway, tree.y - tree.r * 0.34, tree.r * 0.34, 0, Math.PI * 2); ctx.fill();
  }
  // Tyre stacks guarding the outside of the sharpest corners.
  for (const s of [1180, 2050, 2900, 3560, 4280]) {
    for (let i = -1; i <= 1; i++) {
      const p = pointAt(s + i * 44, TRACK_HALF + 34);
      for (let ring = 0; ring < 3; ring++) {
        ctx.fillStyle = ring % 2 === 0 ? '#22223b' : '#e63946';
        ctx.beginPath(); ctx.arc(p.x, p.y - ring * 3, 17 - ring * 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f1faee';
        ctx.beginPath(); ctx.arc(p.x, p.y - ring * 3, 6.5 - ring, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawBoostPads(ctx, time) {
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6) * 0.25;
    ctx.fillStyle = `rgba(255,140,0,${0.32 * pulse})`;
    roundRect(ctx, -46, -52, 92, 104, 14); ctx.fill();
    ctx.strokeStyle = '#ffb703';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-26 + i * 24, -34);
      ctx.lineTo(-4 + i * 24, 0);
      ctx.lineTo(-26 + i * 24, 34);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawItems(ctx, state, time) {
  for (const box of state.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3 + box.spin) * 5;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(box.spin) * 0.35);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, 'rgba(255,230,109,0.85)');
    glow.addColorStop(1, 'rgba(255,230,109,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
    const face = ctx.createLinearGradient(-20, -20, 20, 20);
    face.addColorStop(0, '#7bf1ff');
    face.addColorStop(0.5, '#c77dff');
    face.addColorStop(1, '#ff6bce');
    ctx.fillStyle = face;
    roundRect(ctx, -21, -21, 42, 42, 10); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    roundRect(ctx, -21, -21, 42, 42, 10); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 30px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
  for (const peel of state.peels) {
    ctx.save();
    ctx.translate(peel.x, peel.y);
    ctx.font = '34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🍌', 0, 0);
    ctx.restore();
  }
  for (const orb of state.orbs) {
    ctx.save();
    ctx.translate(orb.x, orb.y);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    glow.addColorStop(0, 'rgba(199,125,255,0.95)');
    glow.addColorStop(1, 'rgba(199,125,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a189a';
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#e0aaff';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 13, time * 9, time * 9 + 4.2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-4, -4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

/** One kart, drawn nose-up along +x in its local frame. */
export function drawKart(ctx, kart, time) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow stays axis-aligned-ish under the kart.
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(4, 7, 34, 22, kart.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(kart.angle);

  // Boost flames.
  if (kart.boost > 0) {
    const flicker = 26 + Math.sin(time * 42 + kart.index) * 9;
    for (const side of [-11, 11]) {
      const flame = ctx.createLinearGradient(-30, side, -30 - flicker - 22, side);
      flame.addColorStop(0, '#ffffff');
      flame.addColorStop(0.35, '#ffb703');
      flame.addColorStop(1, 'rgba(255,70,0,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-29, side - 7);
      ctx.lineTo(-32 - flicker - 24, side);
      ctx.lineTo(-29, side + 7);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#16161e';
    roundRect(ctx, -11, -6.5, 22, 13, 5); ctx.fill();
    ctx.fillStyle = '#ced4da';
    ctx.beginPath(); ctx.arc(0, 0, 4.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#495057';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(kart.wheelSpin) * 4.4, Math.sin(kart.wheelSpin) * 4.4);
    ctx.lineTo(-Math.cos(kart.wheelSpin) * 4.4, -Math.sin(kart.wheelSpin) * 4.4);
    ctx.stroke();
    ctx.restore();
  };
  wheel(19, -21, kart.steer * 0.5);
  wheel(19, 21, kart.steer * 0.5);
  wheel(-19, -22, 0);
  wheel(-19, 22, 0);

  // Body: nose cone, side pods, rear wing.
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.quadraticCurveTo(30, -15, 12, -16);
  ctx.lineTo(-22, -18);
  ctx.quadraticCurveTo(-32, -10, -32, 0);
  ctx.quadraticCurveTo(-32, 10, -22, 18);
  ctx.lineTo(12, 16);
  ctx.quadraticCurveTo(30, 15, 38, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(38, 0);
  ctx.quadraticCurveTo(26, -7, 14, -7);
  ctx.lineTo(14, 7);
  ctx.quadraticCurveTo(26, 7, 38, 0);
  ctx.fill();
  roundRect(ctx, -14, -20, 26, 7, 3); ctx.fill();
  roundRect(ctx, -14, 13, 26, 7, 3); ctx.fill();
  // Rear wing + exhausts.
  ctx.fillStyle = '#22223b';
  roundRect(ctx, -38, -22, 9, 44, 3); ctx.fill();
  ctx.fillStyle = kart.trim;
  roundRect(ctx, -38, -22, 9, 10, 3); ctx.fill();
  roundRect(ctx, -38, 12, 9, 10, 3); ctx.fill();
  ctx.fillStyle = '#adb5bd';
  ctx.beginPath(); ctx.arc(-31, -11, 4.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(-31, 11, 4.4, 0, Math.PI * 2); ctx.fill();

  // Seat, driver suit and helmet with visor.
  ctx.fillStyle = '#22223b';
  roundRect(ctx, -18, -12, 24, 24, 8); ctx.fill();
  ctx.fillStyle = kart.body;
  ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-3, 0, 10, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(-3, 0, 10, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.beginPath(); ctx.arc(-3, 0, 10, -0.65, 0.65); ctx.lineTo(-3, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#14213d';
  roundRect(ctx, 1, -7.5, 7, 15, 3.5); ctx.fill();
  // Steering wheel.
  ctx.strokeStyle = '#16161e';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.arc(11, 0, 6.5, 0, Math.PI * 2); ctx.stroke();

  ctx.restore();

  // Bubble shield.
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const bubble = ctx.createRadialGradient(-12, -14, 6, 0, 0, 48);
    bubble.addColorStop(0, 'rgba(255,255,255,0.5)');
    bubble.addColorStop(0.55, 'rgba(84,200,255,0.18)');
    bubble.addColorStop(1, 'rgba(84,200,255,0.45)');
    ctx.fillStyle = bubble;
    ctx.beginPath(); ctx.arc(0, 0, 47, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(190,240,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  // Name plate (the player's plate carries a bouncing marker arrow).
  ctx.save();
  ctx.translate(kart.x, kart.y - 46);
  ctx.font = '800 13px "Trebuchet MS", sans-serif';
  const label = kart.isPlayer ? 'YOU' : kart.name;
  const w = ctx.measureText(label).width + 16;
  ctx.fillStyle = kart.isPlayer ? 'rgba(255,71,87,0.92)' : 'rgba(20,24,40,0.72)';
  roundRect(ctx, -w / 2, -11, w, 21, 10); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  if (kart.isPlayer) {
    const bounce = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath();
    ctx.moveTo(-9, -24 + bounce);
    ctx.lineTo(9, -24 + bounce);
    ctx.lineTo(0, -13 + bounce);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---- particles -------------------------------------------------------------
export function makeParticles() { return []; }

export function spawnParticles(particles, x, y, count, colour, speed, life, size, gravity = 0) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.7), age: 0,
      colour, size: size * (0.6 + Math.random() * 0.9), gravity,
    });
  }
  if (particles.length > 900) particles.splice(0, particles.length - 900);
}

export function stepParticles(particles, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    if (p.age >= p.life) { particles.splice(i, 1); continue; }
    p.vy += p.gravity * dt;
    p.vx *= Math.exp(-1.6 * dt);
    p.vy *= Math.exp(-1.6 * dt);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Whole world for one frame. `view` is the visible world rectangle. */
export function drawWorld(ctx, state, view, time) {
  drawGrass(ctx, view);
  drawShortcut(ctx);
  drawTrack(ctx);
  drawStartFinish(ctx);
  drawBoostPads(ctx, time);
  drawGrandstand(ctx);
  drawScenery(ctx, view, time);
  drawItems(ctx, state.items, time);
  const sorted = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawParticles(ctx, state.particles);
}
