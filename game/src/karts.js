// Kart physics and rival drivers. A kart is a velocity-vector body: grip
// kills sideways slide, holding drift loosens it and charges a boost, and
// grass drags hard so the racing line and the dirt shortcut both matter.
import { GRID_SLOTS, START_S, TRACK_HALF, TRACK_LENGTH, nearestOnTrack, onSurface, pointAt } from './track.js';

export const RACERS = [
  { name: 'YOU', body: '#ff4757', trim: '#ffe66d', helmet: '#ffffff' },
  { name: 'MIO', body: '#2ed573', trim: '#ffffff', helmet: '#1e90ff' },
  { name: 'KAI', body: '#1e90ff', trim: '#ffa502', helmet: '#ffffff' },
  { name: 'ZED', body: '#a55eea', trim: '#2ed573', helmet: '#ffe66d' },
  { name: 'PIP', body: '#ffa502', trim: '#3742fa', helmet: '#ff4757' },
  { name: 'NOA', body: '#ff6b81', trim: '#ffffff', helmet: '#2f3542' },
  { name: 'REX', body: '#2f3542', trim: '#ff4757', helmet: '#ffa502' },
  { name: 'IVY', body: '#00b8a9', trim: '#f8efba', helmet: '#a55eea' },
];

const MAX_SPEED = 305;
const BOOST_SPEED = 445;
const ACCEL = 245;
const BRAKE = 400;
const REVERSE_MAX = 95;

export function makeKarts() {
  return RACERS.map((racer, i) => {
    const slot = GRID_SLOTS[i];
    return {
      ...racer,
      index: i,
      isPlayer: i === 0,
      x: slot.x, y: slot.y, angle: slot.angle,
      vx: 0, vy: 0, steer: 0, wheelSpin: 0,
      // Race progress in pixels from the finish line; the grid starts behind it.
      progress: -slot.behind,
      lastS: START_S - slot.behind,
      lap: 1, lapStart: 0, bestLap: null, lastLap: null,
      finished: false, finishTime: null, place: i + 1,
      item: null, roulette: 0, itemDelay: 0,
      boost: 0, shield: 0, spin: 0, invulnerable: 0,
      drifting: false, driftDir: 0, driftCharge: 0,
      offTrack: false, speed: 0,
      skill: i === 0 ? 1 : 0.865 + ((i * 37) % 10) * 0.010,
      linePhase: i * 1.7,
      aiItemTimer: 0,
    };
  });
}

function wrapDelta(delta) {
  if (delta > TRACK_LENGTH / 2) delta -= TRACK_LENGTH;
  if (delta < -TRACK_LENGTH / 2) delta += TRACK_LENGTH;
  return delta;
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Advance one kart. `input` is { throttle -1..1, steer -1..1, drift bool }.
 * `events` collects strings the caller turns into sound and particles.
 */
export function stepKart(kart, input, dt, raceTime, events) {
  const near = nearestOnTrack(kart.x, kart.y);
  kart.offTrack = !onSurface(kart.x, kart.y, near.distance);
  kart.trackDistance = near.distance;
  kart.lateral = near.lateral;

  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  let forward = kart.vx * fx + kart.vy * fy;
  let lateralVel = -kart.vx * fy + kart.vy * fx;
  kart.speed = forward;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 11 * (kart.spin > 0.55 ? 1 : 0.45);
    forward *= Math.max(0, 1 - 2.6 * dt);
    lateralVel *= Math.max(0, 1 - 3 * dt);
    kart.drifting = false;
    kart.driftCharge = 0;
  } else {
    // Steering bites harder at speed, then eases off near top speed.
    const speedFactor = Math.min(1, Math.abs(forward) / 150) * (1 - Math.min(0.35, Math.abs(forward) / 1600));
    const turnRate = 2.55 * speedFactor * (forward < 0 ? -1 : 1);
    kart.steer += (input.steer - kart.steer) * Math.min(1, dt * 10);

    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && forward > 150 && !kart.offTrack;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftDir = Math.sign(input.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!input.drift || forward < 95) {
        // Releasing a charged drift fires the mini-boost it earned.
        if (kart.driftCharge > 0.85) { kart.boost = Math.max(kart.boost, 1.15); events.push('driftBoostBig'); }
        else if (kart.driftCharge > 0.38) { kart.boost = Math.max(kart.boost, 0.65); events.push('driftBoost'); }
        kart.drifting = false;
        kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.4, kart.driftCharge + dt * (0.55 + Math.abs(input.steer) * 0.5));
        kart.angle += kart.driftDir * dt * 0.55;
      }
    }
    kart.angle += kart.steer * turnRate * dt * (kart.drifting ? 1.25 : 1);

    const boosting = kart.boost > 0;
    if (boosting) kart.boost -= dt;
    const topSpeed = kart.offTrack && !boosting ? 155 : boosting ? BOOST_SPEED : MAX_SPEED;
    if (input.throttle > 0) {
      forward += ACCEL * input.throttle * dt * (boosting ? 1.5 : 1);
    } else if (input.throttle < 0) {
      forward += (forward > 12 ? BRAKE : ACCEL * 0.55) * input.throttle * dt;
    }
    // Drag pulls speed toward the surface limit instead of a hard clamp,
    // so boosts and grass both bleed off naturally.
    const drag = kart.offTrack ? 1.5 : 0.32;
    if (forward > topSpeed) forward -= (forward - topSpeed) * Math.min(1, drag * 2.2 * dt);
    forward -= forward * (input.throttle === 0 ? 0.55 : 0.10) * dt;
    forward = Math.max(-REVERSE_MAX, forward);

    // Grip: sideways velocity decays fast normally, slowly while drifting.
    const grip = kart.drifting ? 1.9 : 9.5;
    lateralVel *= Math.exp(-grip * dt);
    if (kart.drifting) lateralVel += kart.driftDir * 110 * dt;
  }

  if (kart.shield > 0) kart.shield -= dt;
  if (kart.invulnerable > 0) kart.invulnerable -= dt;
  if (kart.roulette > 0) kart.roulette -= dt;

  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * forward - nfy * lateralVel;
  kart.vy = nfy * forward + nfx * lateralVel;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += (forward * dt) / 9;

  // Soft outer wall: beyond the kerb apron the tyres shove you back in.
  const after = nearestOnTrack(kart.x, kart.y);
  if (after.distance > TRACK_HALF + 150) {
    const p = pointAt(after.s, Math.sign(after.lateral) * (TRACK_HALF + 150));
    kart.x = p.x; kart.y = p.y;
    kart.vx *= 0.55; kart.vy *= 0.55;
    if (kart.isPlayer) events.push('wall');
  }

  // Progress and laps, unwrapped so the shortcut jump still counts once.
  const delta = wrapDelta(after.s - kart.lastS);
  if (Math.abs(delta) < 900) kart.progress += delta;
  kart.lastS = after.s;
  const lapNow = Math.floor(kart.progress / TRACK_LENGTH) + 1;
  if (lapNow > kart.lap && !kart.finished) {
    kart.lastLap = raceTime - kart.lapStart;
    if (kart.bestLap === null || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
    kart.lapStart = raceTime;
    kart.lap = lapNow;
    events.push(kart.isPlayer ? 'lap' : 'rivalLap');
  }
}

/** Rival driver: chase a point on a personal racing line, brake for curves. */
export function aiInput(kart, karts, raceTime) {
  const player = karts[0];
  const gap = player.progress - kart.progress;
  // Mild rubber-banding keeps the pack honest without teleporting anyone.
  const rubber = Math.max(-0.035, Math.min(0.055, gap / 26000));
  const lookAhead = 95 + Math.max(0, kart.speed) * 0.42;
  const sway = Math.sin((kart.progress + kart.linePhase * 400) / 620) * 34 * (kart.lineAmp ?? 1);
  let targetLateral = sway;
  // Swing out to pass a slower kart directly ahead.
  for (const other of karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
    const side = -dx * Math.sin(kart.angle) + dy * Math.cos(kart.angle);
    if (ahead > 0 && ahead < 120 && Math.abs(side) < 44) {
      targetLateral += side > 0 ? -52 : 52;
    }
  }
  targetLateral = Math.max(-68, Math.min(68, targetLateral));
  const target = pointAt(kart.lastS + lookAhead, targetLateral);
  const wanted = Math.atan2(target.y - kart.y, target.x - kart.x);
  const steer = Math.max(-1, Math.min(1, angleDelta(wanted, kart.angle) * 2.4));

  const curve = pointAt(kart.lastS + 190).curve;
  let targetSpeed = MAX_SPEED * kart.skill * (1 + rubber);
  if (curve > 0.55) targetSpeed = Math.min(targetSpeed, 305 - (curve - 0.55) * 215);
  if (kart.offTrack) targetSpeed = Math.min(targetSpeed, 175);
  const throttle = kart.speed < targetSpeed ? 1 : kart.speed > targetSpeed + 46 ? -0.7 : 0.25;
  const drift = Math.abs(steer) > 0.72 && kart.speed > 215 && curve > 0.7;
  void raceTime;
  return { throttle, steer, drift };
}

/** Autopilot used only to stage screenshots through the real physics. */
export function autopilotInput(kart, karts) {
  return aiInput({ ...kart, skill: 1.09, linePhase: 0.4, lineAmp: 0.3 }, karts, 0);
}

/** Circle collision between every pair; heavier overlap pushes both apart. */
export function collideKarts(karts, events) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 46;
      if (d2 === 0 || d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      const push = ((min - d) / d) * 0.5;
      a.x -= dx * push; a.y -= dy * push;
      b.x += dx * push; b.y += dy * push;
      const closing = (a.vx - b.vx) * (dx / d) + (a.vy - b.vy) * (dy / d);
      if (closing > 60) {
        const impulse = closing * 0.42;
        a.vx -= (dx / d) * impulse; a.vy -= (dy / d) * impulse;
        b.vx += (dx / d) * impulse; b.vy += (dy / d) * impulse;
        if (a.isPlayer || b.isPlayer) events.push('bump');
      }
    }
  }
}

/** Sort by progress (finishers by time) and stamp places 1..8. */
export function updatePlaces(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.place = i + 1; });
  return order;
}
