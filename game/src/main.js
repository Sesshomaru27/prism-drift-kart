// Prism Drift Kart — Sunset Bay Grand Prix.
// Eight karts, three laps, drift boosts, item boxes and a dirt shortcut.
// This module owns the race state machine, input, camera and the fixed-step
// loop; track.js, karts.js, items.js, render.js, hud.js and audio.js each
// do one job beside it.
import { initAudio, isMuted, playEvent, toggleMute, updateAudio } from './audio.js';
import { drawCountdown, drawHud, drawPaused, drawResults, drawTitle } from './hud.js';
import { makeItemState, stepItems, useItem } from './items.js';
import { aiInput, autopilotInput, collideKarts, makeKarts, stepKart, updatePlaces } from './karts.js';
import { drawWorld, makeParticles, spawnParticles, stepParticles } from './render.js';
import { START_S, TOTAL_LAPS, TRACK_LENGTH, pointAt } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const STEP = 1 / 60;

const state = {
  mode: 'title', // title | countdown | racing | finished
  paused: false,
  karts: makeKarts(),
  items: makeItemState(),
  particles: makeParticles(),
  order: [],
  raceTime: 0,
  countdown: 0,
  goFlash: 0,
  message: '',
  messageTimer: 0,
  camera: { x: 0, y: 0, zoom: 1 },
  shake: 0,
};
state.order = updatePlaces(state.karts);

const keys = new Set();
let pointer = null;
let viewW = 1280, viewH = 720;

function resize() {
  const dpr = Math.min(1.6, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function resetRace() {
  state.karts = makeKarts();
  state.items = makeItemState();
  state.particles = makeParticles();
  state.order = updatePlaces(state.karts);
  state.raceTime = 0;
  state.message = '';
  state.messageTimer = 0;
  state.paused = false;
  snapCameraToGrid();
}

function startCountdown() {
  resetRace();
  state.mode = 'countdown';
  state.countdown = 3.4;
  state.lastCount = 4;
  initAudio();
  statusEl.textContent = 'Countdown. Get ready to race.';
}

function snapCameraToGrid() {
  const focus = pointAt(START_S + 30, 0);
  state.camera.x = focus.x;
  state.camera.y = focus.y;
  state.camera.zoom = Math.min(viewW / 1320, viewH / 820);
}

function playerInput() {
  let throttle = 0, steer = 0;
  if (keys.has('arrowup') || keys.has('w')) throttle += 1;
  if (keys.has('arrowdown') || keys.has('s')) throttle -= 1;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  if (pointer && state.mode === 'racing') {
    throttle = 1;
    const offset = (pointer.x - viewW / 2) / (viewW / 2);
    if (Math.abs(offset) > 0.14) steer = Math.max(-1, Math.min(1, offset * 1.6));
  }
  const drift = keys.has('shift') || keys.has('x');
  return { throttle, steer, drift };
}

const EVENT_MESSAGES = {
  lap: () => {
    const lap = state.karts[0].lap;
    return lap > TOTAL_LAPS ? '🏁 FINISH!' : lap === TOTAL_LAPS ? '🔔 FINAL LAP!' : `LAP ${lap} — keep pushing!`;
  },
  peelHit: () => '🍌 You spun on a peel!',
  orbHit: () => '◎ Magnet orb got you!',
  shieldBlock: () => '◯ Bubble shield saved you!',
  itemReady: () => 'Item ready — SPACE to fire!',
  driftBoostBig: () => '🔥 MAX DRIFT BOOST!',
};

function handleEvents(events) {
  for (const event of events) {
    playEvent(event);
    const player = state.karts[0];
    if (EVENT_MESSAGES[event]) {
      state.message = EVENT_MESSAGES[event]();
      state.messageTimer = 2.6;
    }
    if (event === 'bump' || event === 'wall' || event === 'peelHit' || event === 'orbHit') {
      state.shake = Math.min(14, state.shake + 7);
      spawnParticles(state.particles, player.x, player.y, 16, '#ffd93d', 190, 0.5, 4);
    }
    if (event === 'pickup') spawnParticles(state.particles, player.x, player.y - 10, 22, '#7bf1ff', 170, 0.6, 4.5);
    if (event === 'boost' || event === 'padBoost' || event === 'driftBoostBig') {
      spawnParticles(state.particles, player.x, player.y, 26, '#ffb703', 230, 0.55, 5);
    }
  }
}

function emitKartParticles(dt) {
  for (const kart of state.karts) {
    const rearX = kart.x - Math.cos(kart.angle) * 30;
    const rearY = kart.y - Math.sin(kart.angle) * 30;
    if (kart.drifting && Math.random() < 0.85) {
      const colour = kart.driftCharge > 0.85 ? '#ff9f1a' : kart.driftCharge > 0.38 ? '#54c8ff' : '#e9edf5';
      spawnParticles(state.particles, rearX, rearY, 2, colour, 90, 0.42, 3.6);
    }
    if (kart.boost > 0 && Math.random() < 0.9) {
      spawnParticles(state.particles, rearX, rearY, 2, '#ff8500', 70, 0.34, 5);
    }
    if (kart.offTrack && Math.abs(kart.speed) > 130 && Math.random() < 0.7) {
      spawnParticles(state.particles, kart.x, kart.y + 12, 2, '#7f5539', 110, 0.6, 4.4);
    }
    if (kart.spin > 0 && Math.random() < 0.8) {
      spawnParticles(state.particles, kart.x, kart.y - 26, 1, '#ffe66d', 60, 0.5, 4);
    }
  }
  void dt;
}

/** One fixed simulation step. `scripted` overrides the player's input. */
function stepRace(dt, scripted = null, rand = Math.random) {
  const events = [];
  state.raceTime += dt;
  for (const kart of state.karts) {
    let input;
    if (kart.isPlayer && state.mode !== 'finished') input = scripted || playerInput();
    else if (kart.isPlayer) input = autopilotInput(kart, state.karts);
    else input = aiInput(kart, state.karts, state.raceTime);
    stepKart(kart, input, dt, state.raceTime, events);
    if (!kart.finished && kart.progress >= TOTAL_LAPS * TRACK_LENGTH) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      if (kart.isPlayer) {
        state.mode = 'finished';
        events.push('finish');
        const colours = ['#ff4757', '#ffe66d', '#2ed573', '#54c8ff', '#ff6bce'];
        for (const colour of colours) {
          spawnParticles(state.particles, kart.x, kart.y - 30, 42, colour, 330, 1.7, 5, 260);
        }
        statusEl.textContent = `Finished in place ${kart.place}.`;
      }
    }
  }
  collideKarts(state.karts, events);
  stepItems(state.items, state.karts, dt, events, rand);
  state.order = updatePlaces(state.karts);
  emitKartParticles(dt);
  stepParticles(state.particles, dt);
  if (state.messageTimer > 0) {
    state.messageTimer -= dt;
    if (state.messageTimer <= 0) state.message = '';
  }
  handleEvents(events);
  return events;
}

function updateCamera(dt) {
  const player = state.karts[0];
  if (state.mode === 'title' || state.mode === 'countdown') {
    const focus = pointAt(START_S + 30, 0);
    const targetZoom = Math.min(viewW / 1320, viewH / 820);
    state.camera.x += (focus.x - state.camera.x) * Math.min(1, dt * 3);
    state.camera.y += (focus.y - state.camera.y) * Math.min(1, dt * 3);
    state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 3);
    return;
  }
  const lookX = player.x + player.vx * 0.34;
  const lookY = player.y + player.vy * 0.34;
  const speedRatio = Math.min(1, Math.abs(player.speed) / 445);
  const targetZoom = Math.min(viewW / 1180, viewH / 780) * (1.04 - speedRatio * 0.13);
  const follow = Math.min(1, dt * 4.2);
  state.camera.x += (lookX - state.camera.x) * follow;
  state.camera.y += (lookY - state.camera.y) * follow;
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.4);
  state.shake *= Math.exp(-7 * dt);
}

function render(time) {
  const { camera } = state;
  const shakeX = state.shake ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake ? (Math.random() - 0.5) * state.shake : 0;
  ctx.save();
  ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  const view = {
    x: camera.x - viewW / camera.zoom / 2 - 80,
    y: camera.y - viewH / camera.zoom / 2 - 80,
    w: viewW / camera.zoom + 160,
    h: viewH / camera.zoom + 160,
  };
  drawWorld(ctx, state, view, time);
  ctx.restore();

  // Sunset vignette.
  const vignette = ctx.createRadialGradient(viewW / 2, viewH / 2, Math.min(viewW, viewH) * 0.42, viewW / 2, viewH / 2, Math.max(viewW, viewH) * 0.78);
  vignette.addColorStop(0, 'rgba(255,140,60,0)');
  vignette.addColorStop(1, 'rgba(60,20,60,0.28)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewW, viewH);

  if (state.mode !== 'title') drawHud(ctx, state, viewW, viewH, time);
  if (state.mode === 'title') drawTitle(ctx, viewW, viewH, time);
  if (state.mode === 'countdown') drawCountdown(ctx, viewW, viewH, state.countdown);
  if (state.mode === 'racing' && state.goFlash > 0) drawCountdown(ctx, viewW, viewH, 0);
  if (state.mode === 'finished') drawResults(ctx, state, viewW, viewH, time);
  if (state.paused) drawPaused(ctx, viewW, viewH);
  if (isMuted()) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '800 16px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('🔇 muted (M)', viewW - 20, viewH - 24);
  }
}

let lastStamp = performance.now();
let accumulator = 0;
function frame(stamp) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  const time = stamp / 1000;
  if (!state.paused) {
    if (state.mode === 'countdown') {
      state.countdown -= dt;
      const whole = Math.ceil(state.countdown);
      if (whole !== state.lastCount && whole >= 1 && whole <= 3) {
        state.lastCount = whole;
        playEvent('countBeep');
      }
      // Revving exhaust while the grid waits.
      if (Math.random() < 0.5) {
        const kart = state.karts[Math.floor(Math.random() * 8)];
        spawnParticles(state.particles, kart.x - Math.cos(kart.angle) * 36, kart.y - Math.sin(kart.angle) * 36, 1, '#ced4da', 55, 0.5, 4);
      }
      stepParticles(state.particles, dt);
      if (state.countdown <= 0) {
        state.mode = 'racing';
        state.goFlash = 0.8;
        playEvent('go');
        statusEl.textContent = 'Go! Race started.';
      }
    } else if (state.mode === 'racing' || state.mode === 'finished') {
      accumulator += dt;
      while (accumulator >= STEP) {
        stepRace(STEP);
        accumulator -= STEP;
      }
      if (state.goFlash > 0) state.goFlash -= dt;
    } else {
      stepParticles(state.particles, dt);
    }
    updateCamera(dt);
  }
  const player = state.karts[0];
  updateAudio(dt, Math.min(1, Math.abs(player.speed) / 445), state.mode === 'racing' && !state.paused);
  render(time);
}

// ---- input -----------------------------------------------------------------
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
  keys.add(key === ' ' ? 'space' : key);
  initAudio();
  if (key === 'enter' && (state.mode === 'title' || state.mode === 'finished')) startCountdown();
  if (key === ' ' && state.mode === 'racing' && !state.paused) {
    const events = [];
    useItem(state.karts[0], state.items, events);
    handleEvents(events);
  }
  if (key === 'p' || key === 'escape') {
    if (state.mode === 'racing' || state.mode === 'countdown') state.paused = !state.paused;
  }
  if (key === 'r' && state.mode !== 'title') startCountdown();
  if (key === 'm') toggleMute();
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});
canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  if (state.mode === 'title' || state.mode === 'finished') {
    startCountdown();
    return;
  }
  // Tapping the item slot fires the item; holding elsewhere steers.
  const inItemSlot = Math.abs(event.clientX - viewW / 2) < 96 && event.clientY > viewH - 130;
  if (inItemSlot && state.mode === 'racing' && !state.paused) {
    const events = [];
    useItem(state.karts[0], state.items, events);
    handleEvents(events);
    return;
  }
  pointer = { x: event.clientX, y: event.clientY };
});
canvas.addEventListener('pointermove', (event) => {
  if (pointer) pointer = { x: event.clientX, y: event.clientY };
});
window.addEventListener('pointerup', () => { pointer = null; });

// ---- screenshot staging ----------------------------------------------------
// ?shot=grid|race|drift|finish plays the real simulation forward with the
// autopilot and a seeded item draw, then freezes one honest frame.
function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function stageShot(name, seed) {
  const rand = seededRand(seed);
  resetRace();
  if (name === 'grid') {
    state.mode = 'title';
    snapCameraToGrid();
    render(4.2);
    return;
  }
  state.mode = 'racing';
  const player = state.karts[0];
  if (name === 'finish') {
    let heldFor = 0;
    for (let i = 0; i < 60 * 260 && state.mode === 'racing'; i++) {
      stepRace(STEP, autopilotInput(player, state.karts), rand);
      if (player.item) {
        heldFor += STEP;
        if (heldFor > 1.4) { useItem(player, state.items, []); heldFor = 0; }
      } else heldFor = 0;
    }
    for (let i = 0; i < 50; i++) stepParticles(state.particles, STEP);
    state.camera.x = player.x;
    state.camera.y = player.y;
    state.camera.zoom = Math.min(viewW / 1180, viewH / 780);
    render(9.4);
    return;
  }
  // race / drift: run until lap 2 with an item in hand and rivals in frame.
  let staged = false;
  let heldFor = 0;
  for (let i = 0; i < 60 * 150; i++) {
    stepRace(STEP, autopilotInput(player, state.karts), rand);
    // Use early items like a player would; keep the late one for the frame.
    if (player.item && state.raceTime < 30) {
      heldFor += STEP;
      if (heldFor > 1.4) { useItem(player, state.items, []); heldFor = 0; }
    } else heldFor = 0;
    if (state.raceTime < 34) continue;
    const rivalsNear = state.karts.filter(
      (k) => !k.isPlayer && Math.hypot(k.x - player.x, k.y - player.y) < 760,
    ).length;
    const boxNear = state.items.boxes.some(
      (b) => b.active && Math.hypot(b.x - player.x, b.y - player.y) < 720,
    );
    if (player.lap >= 2 && player.item && rivalsNear >= 3 && boxNear) { staged = true; break; }
  }
  if (!staged && !player.item) player.item = 'magnet';
  if (name === 'drift') {
    if (!player.item) player.item = 'magnet';
    const events = [];
    useItem(player, state.items, events);
    handleEvents(events);
    // Hold a drift through the next bend so sparks and charge are visible.
    for (let i = 0; i < 62; i++) {
      const base = autopilotInput(player, state.karts);
      const steer = Math.abs(base.steer) > 0.2 ? base.steer : (player.place % 2 ? 0.85 : -0.85);
      stepRace(STEP, { throttle: 1, steer, drift: true }, rand);
    }
    state.message = '🔥 DRIFTING — release for boost!';
    state.messageTimer = 3;
  } else {
    state.message = player.place === 1 ? 'Leading the pack!' : 'Item ready — SPACE to fire!';
    state.messageTimer = 3;
  }
  state.camera.x = player.x + player.vx * 0.3;
  state.camera.y = player.y + player.vy * 0.3;
  state.camera.zoom = Math.min(viewW / 1180, viewH / 780) * 0.96;
  render(7.7);
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  stageShot(shot, Number(params.get('seed') || 1));
  document.body.dataset.shot = shot;
} else {
  snapCameraToGrid();
  requestAnimationFrame(frame);
}
