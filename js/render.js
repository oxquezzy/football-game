/* =====================================================
   STRIKER CUP — rendering & HUD helpers
   ===================================================== */
'use strict';

// ------------------------------------------------------------
// HUD
// ------------------------------------------------------------
function pad2(n) { return n < 10 ? '0' + n : '' + n; }

function fmtTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return pad2(Math.floor(s / 60)) + ':' + pad2(s % 60);
}

function updateHUDClock(force) {
  const sec = Math.max(0, Math.ceil(game.timeLeft));
  if (force || sec !== lastClockSec) {
    lastClockSec = sec;
    ui.clock.textContent = fmtTime(sec);
  }
}

function updateHUD() {
  ui.scoreBlue.textContent = game.scores.blue;
  ui.scoreRed.textContent = game.scores.red;

  let label = game.half === 1 ? '1ST HALF' : '2ND HALF';
  if (game.state === 'halftime') label = 'HALF TIME';
  if (game.state === 'fulltime') label = 'FULL TIME';
  ui.halfLabel.textContent = label;
  updateHUDClock(true);
}

function toast(text) {
  const t = ui.toast;
  t.classList.remove('show');
  void t.offsetWidth;
  t.textContent = text;
  t.classList.add('show');
}

function showGoalBanner(team, scorer) {
  clearTimeout(bannerTimeout);
  const b = ui.goalBanner;
  b.classList.remove('show', 'blue', 'red');
  b.classList.add(team);

  ui.goalTeam.textContent = TEAM_INFO[team].name;
  ui.goalScorer.textContent = scorer
    ? '№' + scorer.number + ' · ' + ROLE_LABEL[scorer.role]
    : 'командный гол';

  void b.offsetWidth;
  b.classList.add('show');

  bannerTimeout = setTimeout(() => {
    b.classList.remove('show');
  }, 2700);
}

function hideGoalBanner() {
  clearTimeout(bannerTimeout);
  ui.goalBanner.classList.remove('show', 'blue', 'red');
}

function hideAllPanels() {
  ui.pause.classList.add('hidden');
  ui.halfOverlay.classList.add('hidden');
  ui.fullOverlay.classList.add('hidden');
}

// ------------------------------------------------------------
// Drawing helpers
// ------------------------------------------------------------
function roundedRect(x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function draw() {
  const shake = game.shake;
  ctx.save();
  if (shake > 0.2) {
    ctx.translate(rand(-shake, shake) * 0.55, rand(-shake, shake) * 0.55);
  }

  // --- paddock / background
  ctx.fillStyle = patterns.tarmac;
  ctx.fillRect(-30, -30, W + 60, H + 60);

  const bg = ctx.createRadialGradient(CX, CY, 220, CX, CY, 780);
  bg.addColorStop(0, 'rgba(8, 34, 23, 0)');
  bg.addColorStop(1, 'rgba(2, 8, 5, 0.5)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  drawApron();
  drawPitch();
  drawGoals();
  drawFlags();

  drawTrails();
  drawParticles(false);

  const sorted = players.slice().sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(p);

  drawBall();
  drawRings();
  drawParticles(true);

  ctx.restore();

  drawVignette();
  drawChargeMeter();

  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.45, game.flash * 0.35) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

function drawApron() {
  ctx.fillStyle = patterns.gravel;
  ctx.fillRect(FIELD.x - APRON, FIELD.y - APRON, FIELD.w + APRON * 2, FIELD.h + APRON * 2);

  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 8;
  ctx.strokeRect(FIELD.x - APRON + 4, FIELD.y - APRON + 4, FIELD.w + APRON * 2 - 8, FIELD.h + APRON * 2 - 8);

  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(FIELD.x - 18, FIELD.y - 18, FIELD.w + 36, FIELD.h + 36);
}

function drawPitch() {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = patterns.grass;
  ctx.fillRect(FIELD.x, FIELD.y, FIELD.w, FIELD.h);
  ctx.restore();

  const x = FIELD.x;
  const y = FIELD.y;
  const w = FIELD.w;
  const h = FIELD.h;

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';

  ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

  ctx.beginPath();
  ctx.moveTo(CX, y + 2);
  ctx.lineTo(CX, y + h - 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(CX, CY, 86, 0, TAU);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(CX, CY, 3.5, 0, TAU);
  ctx.fill();

  drawPenaltyBox(x, 1);
  drawPenaltyBox(x + w, -1);

  const cr = 14;
  ctx.beginPath(); ctx.arc(x, y, cr, 0, Math.PI / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w, y, cr, Math.PI / 2, Math.PI); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w, y + h, cr, Math.PI, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y + h, cr, Math.PI * 1.5, TAU); ctx.stroke();

  ctx.restore();
}

function drawPenaltyBox(lineX, dir) {
  const PA_D = 150;
  const PA_W = 380;
  const GA_D = 56;
  const GA_W = 184;
  const SPOT = 100;
  const ARC_R = 72;

  const boxX = dir > 0 ? lineX : lineX - PA_D;
  const gaX = dir > 0 ? lineX : lineX - GA_D;
  ctx.strokeRect(boxX, CY - PA_W / 2, PA_D, PA_W);
  ctx.strokeRect(gaX, CY - GA_W / 2, GA_D, GA_W);

  const spotX = lineX + dir * SPOT;
  ctx.beginPath();
  ctx.arc(spotX, CY, 3, 0, TAU);
  ctx.fill();

  const a = Math.acos((PA_D - SPOT) / ARC_R);
  ctx.beginPath();
  if (dir > 0) ctx.arc(spotX, CY, ARC_R, -a, a);
  else ctx.arc(spotX, CY, ARC_R, Math.PI - a, Math.PI + a);
  ctx.stroke();
}

function drawGoals() {
  drawGoal(-1);
  drawGoal(1);
}

function drawGoal(side) {
  const lineX = side < 0 ? FIELD.x : FIELD.x + FIELD.w;
  const x0 = side < 0 ? lineX - GOAL_D : lineX;

  ctx.save();
  ctx.fillStyle = 'rgba(5,22,13,0.48)';
  ctx.fillRect(x0, GOAL_TOP, GOAL_D, GOAL_H);

  ctx.fillStyle = patterns.net;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(x0, GOAL_TOP, GOAL_D, GOAL_H);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = 'rgba(245,255,248,0.92)';
  ctx.lineWidth = 3.5;
  ctx.strokeRect(x0 + 1.5, GOAL_TOP + 1.5, GOAL_D - 3, GOAL_H - 3);

  ctx.fillStyle = '#fbfffc';
  for (const yy of [GOAL_TOP, GOAL_BOTTOM]) {
    ctx.beginPath();
    ctx.arc(lineX, yy, 4.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawFlags() {
  const corners = [
    { x: FIELD.x, y: FIELD.y, flip: 1 },
    { x: FIELD.x + FIELD.w, y: FIELD.y, flip: -1 },
    { x: FIELD.x, y: FIELD.y + FIELD.h, flip: 1 },
    { x: FIELD.x + FIELD.w, y: FIELD.y + FIELD.h, flip: -1 },
  ];

  corners.forEach((c, i) => {
    const sway = Math.sin(game.time * 2.2 + i * 1.7) * 0.07;

    ctx.save();
    ctx.translate(c.x, c.y);

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 7, 3, 0, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = '#eef8f1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -26);
    ctx.stroke();

    ctx.translate(0, -26);
    ctx.rotate(sway);
    ctx.scale(c.flip, 1);
    ctx.drawImage(IMG.flag, 1, -16, 22, 18.5);
    ctx.restore();
  });
}

function drawPlayer(p) {
  const sp = Math.hypot(p.vx, p.vy);
  const moving = sp > 14;
  const bob = moving ? Math.abs(Math.sin(p.bob)) * 2.1 : Math.sin(game.time * 2 + p.seed) * 0.7;
  const sway = moving ? Math.sin(p.bob * 2) * 0.05 : Math.sin(game.time * 1.6 + p.seed) * 0.02;

  // shadow
  ctx.save();
  ctx.translate(p.x + 2, p.y + 7);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 12.5, 7, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  // selected player marker
  if (p === game.controlled && game.state !== 'menu') {
    const pulse = 0.5 + 0.5 * Math.sin(game.time * 5);
    ctx.save();
    ctx.translate(p.x, p.y + 4);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.62 + pulse * 0.28) + ')';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.lineDashOffset = -game.time * 26;
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 11, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    if (p.stamina < 0.995) {
      const w = 26;
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      roundedRect(p.x - w / 2, p.y + 17, w, 3, 1.5);
      ctx.fill();
      ctx.fillStyle = p.stamina > 0.3 ? '#8ef0a5' : '#ffc46b';
      roundedRect(p.x - w / 2, p.y + 17, Math.max(0.5, w * p.stamina), 3, 1.5);
      ctx.fill();
    }

    const ay = p.y - 34 + Math.sin(game.time * 5) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.moveTo(p.x, ay + 9);
    ctx.lineTo(p.x - 6, ay + 1);
    ctx.lineTo(p.x + 6, ay + 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(p.x, ay + 7);
    ctx.lineTo(p.x - 5, ay);
    ctx.lineTo(p.x + 5, ay);
    ctx.closePath();
    ctx.fill();
  }

  // sprite
  ctx.save();
  ctx.translate(p.x, p.y - bob);
  ctx.rotate(p.dir + sway);
  const s = 1.8 * (1 + p.kickAnim * 0.14);
  const w = 21 * s;
  const h = 31 * s;
  if (p.stun > 0) ctx.globalAlpha = 0.62;
  ctx.drawImage(p.img, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (p.lunge > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - Math.cos(p.dir) * 22, p.y - Math.sin(p.dir) * 22 + 4);
    ctx.lineTo(p.x, p.y + 4);
    ctx.stroke();
  }
}

function drawBall() {
  if (!ball) return;

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 5, 8, 4.5, 0, 0, TAU);
  ctx.fill();

  const frame = ((Math.floor(ball.rot / (Math.PI / 2)) % 4) + 4) % 4;
  ctx.drawImage(IMG.balls[frame], ball.x - 12, ball.y - 12, 24, 24);
}

function drawTrails() {
  for (const t of trails) {
    const f = t.life / t.max;
    ctx.fillStyle = 'rgba(255,255,255,' + (f * 0.22) + ')';
    ctx.beginPath();
    ctx.arc(t.x, t.y, Math.max(0.5, t.r * f), 0, TAU);
    ctx.fill();
  }
}

function drawRings() {
  for (const r of rings) {
    const t = 1 - r.life / r.maxLife;
    const radius = lerp(r.r, r.max, t);
    ctx.globalAlpha = Math.max(0, 1 - t);
    ctx.strokeStyle = r.color;
    ctx.lineWidth = 2 * (1 - t) + 0.4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, radius, 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(confettiPass) {
  for (const p of particles) {
    const isConfetti = p.type === 'confetti';
    if (isConfetti !== confettiPass) continue;

    const f = p.life / p.max;
    ctx.globalAlpha = Math.min(1, f * 2.2);

    if (isConfetti) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawVignette() {
  const g = ctx.createRadialGradient(CX, CY, Math.min(W, H) * 0.34, CX, CY, Math.max(W, H) * 0.73);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,8,4,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function drawChargeMeter() {
  if (!game.charging) return;
  const p = game.controlled;
  if (!p) return;

  const x = p.x;
  const y = p.y - 46;
  const w = 54;
  const h = 7;

  ctx.fillStyle = 'rgba(4,12,8,0.6)';
  roundedRect(x - w / 2 - 1.5, y - 1.5, w + 3, h + 3, 4);
  ctx.fill();

  const grd = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  grd.addColorStop(0, '#7dffa6');
  grd.addColorStop(0.55, '#ffe066');
  grd.addColorStop(1, '#ff5d5d');
  ctx.fillStyle = grd;
  roundedRect(x - w / 2, y, Math.max(1, w * game.charge), h, 3);
  ctx.fill();
}
