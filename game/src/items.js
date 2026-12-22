// Items: glowing boxes on three rows hand out a position-weighted roulette.
// Comet boost, bubble shield, peel trap and a homing magnet orb give the
// pack its comebacks; a shield eats exactly one hit.
import { BOOST_PADS, itemBoxPositions } from './track.js';

export const ITEMS = {
  comet: { label: 'COMET BOOST', icon: '»', colour: '#ff9f1a' },
  bubble: { label: 'BUBBLE SHIELD', icon: '◯', colour: '#54c8ff' },
  peel: { label: 'PEEL TRAP', icon: '🍌', colour: '#ffe66d' },
  magnet: { label: 'MAGNET ORB', icon: '◎', colour: '#c77dff' },
};

export function makeItemState() {
  return { boxes: itemBoxPositions(), peels: [], orbs: [] };
}

/** Comeback-weighted draw: leaders defend, trailers get speed and teeth. */
function drawItem(place, rand) {
  const roll = rand();
  if (place <= 2) return roll < 0.42 ? 'peel' : roll < 0.78 ? 'bubble' : 'comet';
  if (place <= 5) return roll < 0.34 ? 'comet' : roll < 0.58 ? 'magnet' : roll < 0.8 ? 'bubble' : 'peel';
  return roll < 0.46 ? 'comet' : roll < 0.78 ? 'magnet' : 'bubble';
}

function spinOut(kart, events, why) {
  if (kart.shield > 0) {
    kart.shield = 0;
    kart.invulnerable = 1.2;
    events.push(kart.isPlayer ? 'shieldBlock' : 'rivalShieldBlock');
    return;
  }
  if (kart.invulnerable > 0 || kart.spin > 0) return;
  kart.spin = 1.15;
  kart.boost = 0;
  events.push(kart.isPlayer ? why : 'rivalHit');
}

/** Fire the kart's held item. Returns true when something was used. */
export function useItem(kart, state, events) {
  if (!kart.item || kart.roulette > 0 || kart.spin > 0) return false;
  const item = kart.item;
  kart.item = null;
  if (item === 'comet') {
    kart.boost = Math.max(kart.boost, 1.9);
    events.push(kart.isPlayer ? 'boost' : 'rivalBoost');
  } else if (item === 'bubble') {
    kart.shield = 9;
    events.push(kart.isPlayer ? 'shield' : 'rivalShield');
  } else if (item === 'peel') {
    const behind = 44;
    state.peels.push({
      x: kart.x - Math.cos(kart.angle) * behind,
      y: kart.y - Math.sin(kart.angle) * behind,
      owner: kart.index, age: 0,
    });
    events.push(kart.isPlayer ? 'peelDrop' : 'rivalPeel');
  } else if (item === 'magnet') {
    state.orbs.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: Math.max(325, kart.speed + 150),
      owner: kart.index, life: 6,
    });
    events.push(kart.isPlayer ? 'orbFire' : 'rivalOrb');
  }
  return true;
}

/**
 * Advance boxes, peels, orbs and boost pads against every kart.
 * `rand` is injectable so screenshot staging stays deterministic.
 */
export function stepItems(state, karts, dt, events, rand = Math.random) {
  for (const box of state.boxes) {
    box.spin += dt * 2.4;
    if (!box.active) {
      box.respawn -= dt;
      if (box.respawn <= 0) box.active = true;
      continue;
    }
    for (const kart of karts) {
      if (kart.item || kart.roulette > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 42) {
        box.active = false;
        box.respawn = 6;
        kart.roulette = 0.75;
        kart.pendingItem = drawItem(kart.place, rand);
        if (kart.isPlayer) events.push('pickup');
        break;
      }
    }
  }
  for (const kart of karts) {
    if (kart.roulette > 0 && kart.roulette - dt <= 0 && kart.pendingItem) {
      kart.item = kart.pendingItem;
      kart.pendingItem = null;
      kart.aiItemTimer = 1.2 + rand() * 3.4;
      if (kart.isPlayer) events.push('itemReady');
    }
  }

  for (const pad of BOOST_PADS) {
    for (const kart of karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58 && kart.boost < 0.55) {
        kart.boost = 0.85;
        if (kart.isPlayer) events.push('padBoost');
      }
    }
  }

  state.peels = state.peels.filter((peel) => {
    peel.age += dt;
    if (peel.age > 26) return false;
    for (const kart of karts) {
      if (peel.age < 0.6 && kart.index === peel.owner) continue;
      if (Math.hypot(kart.x - peel.x, kart.y - peel.y) < 34) {
        spinOut(kart, events, 'peelHit');
        return false;
      }
    }
    return true;
  });

  state.orbs = state.orbs.filter((orb) => {
    orb.life -= dt;
    if (orb.life <= 0) return false;
    // Steer toward the nearest kart ahead of the owner in the standings.
    let target = null, bestGap = Infinity;
    const owner = karts[orb.owner];
    for (const kart of karts) {
      if (kart.index === orb.owner || kart.finished) continue;
      const gap = kart.progress - owner.progress;
      if (gap > -80 && gap < bestGap) { bestGap = gap; target = kart; }
    }
    if (target) {
      const wanted = Math.atan2(target.y - orb.y, target.x - orb.x);
      let d = wanted - orb.angle;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      orb.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, d));
    }
    orb.x += Math.cos(orb.angle) * orb.speed * dt;
    orb.y += Math.sin(orb.angle) * orb.speed * dt;
    for (const kart of karts) {
      if (kart.index === orb.owner) continue;
      if (Math.hypot(kart.x - orb.x, kart.y - orb.y) < 38) {
        spinOut(kart, events, 'orbHit');
        return false;
      }
    }
    return true;
  });

  // Rival item timing: boosts on straights, traps when someone is close.
  for (const kart of karts) {
    if (kart.isPlayer || !kart.item || kart.roulette > 0) continue;
    kart.aiItemTimer -= dt;
    if (kart.aiItemTimer <= 0) useItem(kart, state, events);
  }
}
