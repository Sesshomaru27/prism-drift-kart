// Synthesised sound: engine hum pitched by speed, item stingers and a small
// bass-and-arp loop. Everything is WebAudio oscillators, no audio files.
let ctx = null;
let engineOsc = null;
let engineGain = null;
let muted = false;
let musicTimer = 0;
let musicStep = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
}

export function toggleMute() {
  muted = !muted;
  if (engineGain) engineGain.gain.value = 0;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const BASS = [110, 110, 131, 98, 110, 110, 165, 147];
const ARP = [440, 554, 659, 880, 659, 554, 494, 659];

/** Per-frame: engine pitch from player speed, music while racing. */
export function updateAudio(dt, speedRatio, racing) {
  if (!ctx || muted) return;
  if (engineOsc) {
    engineOsc.frequency.value = 55 + speedRatio * 165;
    engineGain.gain.value = racing ? 0.028 + speedRatio * 0.03 : 0;
  }
  if (!racing) return;
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.21;
    const step = musicStep++ % 8;
    tone(BASS[step], 0.2, 'triangle', 0.11);
    if (step % 2 === 0) tone(ARP[step], 0.16, 'square', 0.028);
  }
}

export function playEvent(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'countBeep': tone(440, 0.16, 'square', 0.14); break;
    case 'go': tone(880, 0.42, 'square', 0.16); break;
    case 'pickup': tone(660, 0.1, 'sine', 0.14, 990); break;
    case 'itemReady': tone(784, 0.12, 'triangle', 0.15); tone(1047, 0.16, 'triangle', 0.15, null, 0.09); break;
    case 'boost': case 'padBoost': tone(220, 0.45, 'sawtooth', 0.1, 880); break;
    case 'driftBoost': tone(330, 0.3, 'sawtooth', 0.09, 990); break;
    case 'driftBoostBig': tone(262, 0.5, 'sawtooth', 0.11, 1319); break;
    case 'shield': tone(523, 0.25, 'sine', 0.13, 784); break;
    case 'shieldBlock': tone(392, 0.2, 'triangle', 0.15, 587); break;
    case 'peelHit': case 'orbHit': tone(880, 0.5, 'square', 0.12, 110); break;
    case 'bump': tone(90, 0.12, 'triangle', 0.18, 60); break;
    case 'wall': tone(70, 0.14, 'triangle', 0.16, 50); break;
    case 'lap': tone(659, 0.14, 'triangle', 0.15); tone(988, 0.2, 'triangle', 0.15, null, 0.12); break;
    case 'finish':
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.26, 'triangle', 0.16, null, i * 0.15));
      break;
    default: break;
  }
}
