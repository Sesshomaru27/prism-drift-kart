// Heads-up display and screens, drawn in screen space: lap counter, place,
// race clock, speed, held item, standings, minimap, countdown, title and
// results. Big type throughout so the state reads at a glance.
import { ITEMS } from './items.js';
import { CENTRELINE, TOTAL_LAPS, WORLD } from './track.js';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, r = 16) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const PLACE_WORDS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function drawMinimap(ctx, state, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(13,20,36,0.72)';
  panel(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  panel(ctx, x, y, w, h, 14); ctx.stroke();
  const sx = (w - 24) / WORLD.width, sy = (h - 24) / WORLD.height;
  const scale = Math.min(sx, sy);
  const ox = x + (w - WORLD.width * scale) / 2;
  const oy = y + (h - WORLD.height * scale) / 2;
  ctx.strokeStyle = '#e9edf5';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  CENTRELINE.points.forEach((p, i) => {
    const px = ox + p.x * scale, py = oy + p.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const kart of state.karts) {
    ctx.fillStyle = kart.body;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawStandings(ctx, state, x, y) {
  ctx.save();
  ctx.fillStyle = 'rgba(13,20,36,0.66)';
  panel(ctx, x, y, 148, 8 * 25 + 14, 14); ctx.fill();
  ctx.font = `800 16px ${FONT}`;
  ctx.textBaseline = 'middle';
  state.order.forEach((kart, i) => {
    const rowY = y + 20 + i * 25;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,71,87,0.85)';
      panel(ctx, x + 6, rowY - 11, 136, 22, 8); ctx.fill();
    }
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(x + 24, rowY, 7, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}  ${kart.name}`, x + 40, rowY + 1);
    if (kart.finished) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe66d';
      ctx.fillText('🏁', x + 140, rowY + 1);
    }
  });
  ctx.restore();
}

function drawItemSlot(ctx, state, cx, y, time) {
  const player = state.karts[0];
  ctx.save();
  ctx.translate(cx, y);
  ctx.fillStyle = 'rgba(13,20,36,0.78)';
  panel(ctx, -86, -46, 172, 92, 18); ctx.fill();
  ctx.strokeStyle = player.item ? ITEMS[player.item].colour : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 3.5;
  panel(ctx, -86, -46, 172, 92, 18); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (player.roulette > 0) {
    const icons = Object.values(ITEMS);
    const shown = icons[Math.floor(time * 14) % icons.length];
    ctx.font = '44px sans-serif';
    ctx.fillText(shown.icon, 0, -8);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 15px ${FONT}`;
    ctx.fillText('ROLLING…', 0, 30);
  } else if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '46px sans-serif';
    ctx.fillText(item.icon, 0, -10);
    ctx.fillStyle = item.colour;
    ctx.font = `900 16px ${FONT}`;
    ctx.fillText(item.label, 0, 30);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '900 38px sans-serif';
    ctx.fillText('?', 0, -8);
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText('GRAB A ? BOX', 0, 30);
  }
  ctx.restore();
}

/** In-race HUD. `w`/`h` are CSS pixels of the canvas. */
export function drawHud(ctx, state, w, h, time) {
  const player = state.karts[0];
  ctx.save();
  ctx.textBaseline = 'middle';

  // Top-left: lap counter and clock.
  ctx.fillStyle = 'rgba(13,20,36,0.78)';
  panel(ctx, 18, 16, 252, 104, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  panel(ctx, 18, 16, 252, 104, 18); ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffe66d';
  ctx.font = `900 44px ${FONT}`;
  const lapShown = Math.min(TOTAL_LAPS, Math.max(1, player.lap));
  ctx.fillText(`LAP ${lapShown}/${TOTAL_LAPS}`, 36, 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText(`⏱ ${formatTime(state.raceTime)}`, 38, 92);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`best ${formatTime(player.bestLap)}`, 158, 92);

  // Top-centre: place, huge.
  ctx.textAlign = 'center';
  ctx.font = `900 76px ${FONT}`;
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(13,20,36,0.85)';
  const placeText = PLACE_WORDS[player.place - 1];
  ctx.strokeText(placeText, w / 2, 58);
  ctx.fillStyle = player.place === 1 ? '#ffe66d' : '#ffffff';
  ctx.fillText(placeText, w / 2, 58);
  ctx.font = `800 18px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.strokeStyle = 'rgba(13,20,36,0.7)';
  ctx.lineWidth = 5;
  const gapText = state.message || '';
  if (gapText) { ctx.strokeText(gapText, w / 2, 108); ctx.fillText(gapText, w / 2, 108); }

  drawStandings(ctx, state, 18, 136);
  drawMinimap(ctx, state, w - 238, 16, 220, 158);
  drawItemSlot(ctx, state, w / 2, h - 66, time);

  // Bottom-right: speedometer.
  ctx.fillStyle = 'rgba(13,20,36,0.78)';
  panel(ctx, w - 206, h - 104, 188, 88, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  panel(ctx, w - 206, h - 104, 188, 88, 18); ctx.stroke();
  const kmh = Math.round(Math.abs(player.speed) * 0.36);
  ctx.textAlign = 'center';
  ctx.fillStyle = player.boost > 0 ? '#ffb703' : '#ffffff';
  ctx.font = `900 46px ${FONT}`;
  ctx.fillText(`${kmh}`, w - 128, h - 66);
  ctx.font = `800 17px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('km/h', w - 58, h - 54);
  if (player.drifting || player.driftCharge > 0) {
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    panel(ctx, w - 190, h - 34, 156, 12, 6); ctx.fill();
    ctx.fillStyle = player.driftCharge > 0.85 ? '#ff9f1a' : '#54c8ff';
    panel(ctx, w - 190, h - 34, 156 * Math.min(1, player.driftCharge / 1.1), 12, 6); ctx.fill();
  }

  // Bottom-left: controls reminder.
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.strokeStyle = 'rgba(13,20,36,0.65)';
  ctx.lineWidth = 4;
  const hint = 'WASD / arrows drive · SHIFT drift · SPACE item · P pause · M mute';
  ctx.strokeText(hint, 20, h - 24);
  ctx.fillText(hint, 20, h - 24);
  ctx.restore();
}

export function drawCountdown(ctx, w, h, count) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = count > 0 ? String(Math.ceil(count)) : 'GO!';
  const frac = count > 0 ? count - Math.floor(count) : 1;
  const scale = 1 + (1 - frac) * 0.25;
  ctx.translate(w / 2, h / 2 - 60);
  ctx.scale(scale, scale);
  ctx.font = `900 150px ${FONT}`;
  ctx.lineWidth = 18;
  ctx.strokeStyle = 'rgba(13,20,36,0.9)';
  ctx.strokeText(label, 0, 0);
  ctx.fillStyle = count > 0 ? '#ffffff' : '#2ed573';
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

export function drawTitle(ctx, w, h, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,32,0.42)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bob = Math.sin(time * 2.2) * 5;
  ctx.font = `900 92px ${FONT}`;
  ctx.lineWidth = 16;
  ctx.strokeStyle = 'rgba(13,20,36,0.92)';
  ctx.strokeText('PRISM DRIFT KART', w / 2, 128 + bob);
  const grad = ctx.createLinearGradient(w / 2 - 380, 0, w / 2 + 380, 0);
  grad.addColorStop(0, '#54c8ff');
  grad.addColorStop(0.35, '#c77dff');
  grad.addColorStop(0.65, '#ff6bce');
  grad.addColorStop(1, '#ffb703');
  ctx.fillStyle = grad;
  ctx.fillText('PRISM DRIFT KART', w / 2, 128 + bob);
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 7;
  ctx.strokeText('🏁  SUNSET BAY GRAND PRIX · 8 KARTS · 3 LAPS  🏁', w / 2, 196 + bob);
  ctx.fillText('🏁  SUNSET BAY GRAND PRIX · 8 KARTS · 3 LAPS  🏁', w / 2, 196 + bob);

  const panelW = Math.min(760, w - 60);
  ctx.fillStyle = 'rgba(13,20,36,0.86)';
  panel(ctx, w / 2 - panelW / 2, h - 252, panelW, 168, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,109,0.8)';
  ctx.lineWidth = 3;
  panel(ctx, w / 2 - panelW / 2, h - 252, panelW, 168, 22); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 23px ${FONT}`;
  ctx.fillText('Drive WASD / arrows · hold SHIFT + steer to drift, release for boost', w / 2, h - 214);
  ctx.fillText('Grab ? boxes, fire items with SPACE or click · dirt shortcut cuts the hairpin', w / 2, h - 178);
  ctx.fillStyle = '#ffe66d';
  ctx.font = `900 34px ${FONT}`;
  const pulse = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillText('▶  CLICK OR PRESS ENTER TO RACE', w / 2, h - 122);
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function drawResults(ctx, state, w, h, time) {
  const player = state.karts[0];
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,32,0.5)';
  ctx.fillRect(0, 0, w, h);
  const panelW = Math.min(560, w - 60);
  const panelH = 520;
  const x = w / 2 - panelW / 2, y = h / 2 - panelH / 2;
  ctx.fillStyle = 'rgba(13,20,36,0.92)';
  panel(ctx, x, y, panelW, panelH, 26); ctx.fill();
  ctx.strokeStyle = '#ffe66d';
  ctx.lineWidth = 4;
  panel(ctx, x, y, panelW, panelH, 26); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 58px ${FONT}`;
  ctx.fillStyle = player.place === 1 ? '#ffe66d' : '#ffffff';
  ctx.fillText(player.place === 1 ? '🏆 YOU WIN!' : `🏁 ${PLACE_WORDS[player.place - 1]} PLACE`, w / 2, y + 58);
  ctx.font = `800 22px ${FONT}`;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText(`Time ${formatTime(player.finishTime)} · Best lap ${formatTime(player.bestLap)}`, w / 2, y + 104);

  ctx.font = `800 23px ${FONT}`;
  state.order.forEach((kart, i) => {
    const rowY = y + 152 + i * 38;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,71,87,0.9)';
      panel(ctx, x + 34, rowY - 17, panelW - 68, 34, 10); ctx.fill();
    }
    ctx.fillStyle = kart.body;
    ctx.beginPath(); ctx.arc(x + 76, rowY, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${kart.name}${i === 0 ? '  👑' : ''}`, x + 102, rowY + 1);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : `lap ${Math.min(TOTAL_LAPS, kart.lap)}`, x + panelW - 52, rowY + 1);
    ctx.textAlign = 'center';
  });

  ctx.fillStyle = '#ffe66d';
  ctx.font = `900 28px ${FONT}`;
  ctx.globalAlpha = 0.75 + Math.sin(time * 4) * 0.25;
  ctx.fillText('▶  CLICK OR PRESS ENTER TO RACE AGAIN', w / 2, y + panelH - 36);
  ctx.restore();
}

export function drawPaused(ctx, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,16,32,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 72px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('⏸ PAUSED', w / 2, h / 2 - 30);
  ctx.font = `800 24px ${FONT}`;
  ctx.fillText('P resume · R restart · M mute', w / 2, h / 2 + 34);
  ctx.restore();
}
