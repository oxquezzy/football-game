/* =====================================================
   STRIKER CUP — match flow, input, movement, ball physics
   ===================================================== */
'use strict';

// ------------------------------------------------------------
// Control & match flow
// ------------------------------------------------------------
function setControlled(p) {
  if (!p) return;
  game.controlled = p;
  for (const q of players) q.selected = (q === p);
  game.charging = false;
  game.charge = 0;
}

function resetPositions(kickingTeam) {
  game.charging = false;
  game.charge = 0;
  chaserCache.blue = null;
  chaserCache.red = null;

  for (const p of players) {
    const w = worldPos(p.team, p.homeN.x, p.homeN.y);
    let x = w.x;
    let y = w.y;
    if (p.isGK) {
      x = p.team === 'blue' ? FIELD.x + 26 : FIELD.x + FIELD.w - 26;
      y = CY;
    } else if (p.team === 'blue') {
      x = Math.min(x, CX - 34);
    } else {
      x = Math.max(x, CX + 34);
    }
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.dir = p.team === 'blue' ? 0 : Math.PI;
    p.stun = 0;
    p.grace = 0;
    p.kickCooldown = 0;
    p.tackleCooldown = 0;
    p.shootCooldown = 0;
    p.passCooldown = 0;
    p.lunge = 0;
    p.lungeCooldown = 0;
    p.holdTime = 0;
    p.kickAnim = 0;
    p.stamina = 1;
  }

  const kicker = players.find((p) => p.team === kickingTeam && p.role === 'fw');
  if (kicker) {
    kicker.x = CX + (kickingTeam === 'blue' ? -19 : 19);
    kicker.y = CY;
    kicker.dir = kickingTeam === 'blue' ? 0 : Math.PI;
  }

  ball.x = CX;
  ball.y = CY;
  ball.vx = 0;
  ball.vy = 0;
  ball.rot = 0;
  ball.owner = kicker || null;
  ball.lastTouch = kicker || null;
  ball.pickupLock = 0.2;
  ball.sfxLock = 0;

  const userFW = players.find((p) => p.team === game.userTeam && p.role === 'fw');
  setControlled(userFW || players.find((p) => p.team === game.userTeam && !p.isGK));

  particles.length = 0;
  rings.length = 0;
  trails.length = 0;
}

function startMatch() {
  sound.init();

  game.scores.blue = 0;
  game.scores.red = 0;
  game.half = 1;
  game.timeLeft = HALF_TIME;
  game.state = 'playing';
  game.paused = false;
  game.shake = 0;
  game.flash = 0;
  game.firstKick = game.userTeam;
  game.switchLock = 0;

  ui.menu.classList.add('hidden');
  ui.app.classList.remove('in-menu');
  ui.pauseBtn.classList.remove('paused');
  hideAllPanels();
  hideGoalBanner();

  resetPositions(game.userTeam);
  updateHUD();
  updateHUDClock(true);
  toast('KICK OFF');
  sound.whistle();
}

function showMenu() {
  game.state = 'menu';
  game.paused = false;
  game.scores.blue = 0;
  game.scores.red = 0;
  game.half = 1;
  game.timeLeft = HALF_TIME;
  game.firstKick = 'blue';
  game.shake = 0;
  game.flash = 0;

  hideAllPanels();
  hideGoalBanner();
  ui.pauseBtn.classList.remove('paused');
  ui.menu.classList.remove('hidden');
  ui.app.classList.add('in-menu');

  resetPositions('blue');
  updateHUD();
  updateHUDClock(true);
  fitMenu();
}

function togglePause(force) {
  const active = ['playing', 'goal', 'halftime'].includes(game.state);
  if (!active && !game.paused) return;
  game.paused = force === undefined ? !game.paused : force;
  ui.pause.classList.toggle('hidden', !game.paused);
  ui.pauseBtn.classList.toggle('paused', game.paused);
  if (game.paused) {
    game.charging = false;
    game.charge = 0;
  }
}

function toMenu() {
  game.paused = false;
  showMenu();
}

function startKickoff(team) {
  game.state = 'playing';
  game.switchLock = 0.5;
  resetPositions(team);
  updateHUDClock(true);
  toast('KICK OFF');
  sound.whistleShort();
}

function endHalf() {
  game.charging = false;
  game.charge = 0;

  if (game.half === 1) {
    game.state = 'halftime';
    game.stateTimer = 6.0;
    $('half-score-blue').textContent = game.scores.blue;
    $('half-score-red').textContent = game.scores.red;
    ui.halfOverlay.classList.remove('hidden');
    sound.whistle();
    updateHUD();
  } else {
    fullTime();
  }
}

function startSecondHalf() {
  if (game.state !== 'halftime') return;
  ui.halfOverlay.classList.add('hidden');
  game.half = 2;
  game.timeLeft = HALF_TIME;
  game.state = 'playing';
  const kickingTeam = game.firstKick === 'blue' ? 'red' : 'blue';
  resetPositions(kickingTeam);
  updateHUD();
  updateHUDClock(true);
  toast('SECOND HALF');
  sound.whistle();
}

function updateHalfTime(dt) {
  game.stateTimer -= dt;
  if (game.stateTimer <= 0) startSecondHalf();
}

function fullTime() {
  game.state = 'fulltime';
  game.paused = false;
  game.charging = false;
  game.charge = 0;
  ui.halfOverlay.classList.add('hidden');
  $('full-score-blue').textContent = game.scores.blue;
  $('full-score-red').textContent = game.scores.red;

  const b = game.scores.blue;
  const r = game.scores.red;
  if (b === r) {
    ui.resultLine.textContent = 'Ничья — достойный матч';
  } else {
    ui.resultLine.textContent = 'Победа ' + TEAM_INFO[b > r ? 'blue' : 'red'].name;
  }

  ui.fullOverlay.classList.remove('hidden');
  sound.whistle();
  updateHUD();
}

// ------------------------------------------------------------
// Keyboard input
// ------------------------------------------------------------
function initInput() {
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    for (const k in keys) keys[k] = false;
    game.charging = false;
    game.charge = 0;
  });
}

function onKeyDown(e) {
  const code = e.code;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    e.preventDefault();
  }
  if (e.repeat) return;

  sound.init();
  keys[code] = true;

  if (code === 'Enter') {
    if (game.state === 'menu' || game.state === 'fulltime') { startMatch(); return; }
    if (game.paused) { togglePause(false); return; }
  }
  if (code === 'Escape' || code === 'KeyP') {
    if (['playing', 'goal', 'halftime'].includes(game.state)) togglePause();
    return;
  }
  if (code === 'KeyM') { toggleMute(); return; }
  if (game.paused || game.state !== 'playing') return;

  const p = game.controlled;
  if (!p) return;

  if (code === 'Space') {
    if (ball.owner === p) {
      if (!game.charging) { game.charging = true; game.charge = 0; }
    } else {
      tryLunge();
    }
  } else if (code === 'KeyX') {
    humanPass();
  } else if (code === 'KeyC') {
    cycleControl();
  }
}

function onKeyUp(e) {
  keys[e.code] = false;
  if (e.code === 'Space' && game.charging) releaseShot();
}

function cycleControl() {
  if (game.state !== 'playing') return;
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== game.userTeam || p.isGK || p === game.controlled) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) {
    setControlled(best);
    game.switchLock = 0.6;
    sound.ui();
  }
}

function tryLunge() {
  const p = game.controlled;
  if (!p || p.lungeCooldown > 0 || p.stun > 0) return;
  p.lunge = 0.24;
  p.lungeCooldown = 1.0;
  const sp = Math.hypot(p.vx, p.vy);
  const dir = sp > 30
    ? { x: p.vx / sp, y: p.vy / sp }
    : { x: Math.cos(p.dir), y: Math.sin(p.dir) };
  p.dir = Math.atan2(dir.y, dir.x);
  p.vx = dir.x * p.baseSpeed * 2.0;
  p.vy = dir.y * p.baseSpeed * 2.0;
  sound.noise(0.1, 'bandpass', 950, 0.045, 1.2);
  spawnRing(p.x, p.y, 14, 'rgba(255,255,255,0.3)');
}

function releaseShot() {
  if (!game.charging) return;
  game.charging = false;
  const charge = game.charge;
  game.charge = 0;
  const p = game.controlled;
  if (!p || game.state !== 'playing' || ball.owner !== p) return;

  const goalX = p.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
  const aim = norm(goalX - p.x, CY - p.y);
  const face = { x: Math.cos(p.dir), y: Math.sin(p.dir) };
  let dir = norm(face.x * 0.66 + aim.x * 0.34, face.y * 0.66 + aim.y * 0.34);

  const spread = (1 - charge) * 0.045;
  const ang = Math.atan2(dir.y, dir.x) + rand(-spread, spread);
  dir = { x: Math.cos(ang), y: Math.sin(ang) };

  const power = 0.3 + 0.7 * charge;
  kickBall(p, dir, 560 + power * 500, 'shot');
  game.shake = Math.max(game.shake, 3 + charge * 4);
}

function humanPass() {
  const p = game.controlled;
  if (!p || ball.owner !== p || p.stun > 0) return;
  const target = findPassTarget(p);
  if (target) {
    const tx = target.x + target.vx * 0.28;
    const ty = target.y + target.vy * 0.28;
    const d = Math.hypot(tx - p.x, ty - p.y);
    const speed = clamp(d * 1.05, 360, 640);
    const dir = norm(tx - p.x, ty - p.y);
    kickBall(p, dir, speed, 'pass');
  } else {
    const dir = { x: Math.cos(p.dir), y: Math.sin(p.dir) };
    kickBall(p, dir, 470, 'pass');
  }
}

// ------------------------------------------------------------
// Player movement
// ------------------------------------------------------------
function handlePlayerInput(p, dt) {
  if (!p) return;
  if (p.lunge > 0) {
    p.stamina = Math.min(1, p.stamina + dt * 0.2);
    return;
  }

  let ix = 0;
  let iy = 0;
  if (keys['KeyA'] || keys['ArrowLeft']) ix -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) ix += 1;
  if (keys['KeyW'] || keys['ArrowUp']) iy -= 1;
  if (keys['KeyS'] || keys['ArrowDown']) iy += 1;

  const len = Math.hypot(ix, iy);
  let speed = p.baseSpeed;
  const wantSprint = (keys['ShiftLeft'] || keys['ShiftRight']) && len > 0 && p.stamina > 0.04;

  if (game.charging) speed *= 0.72;
  if (wantSprint) {
    speed *= 1.33;
    p.stamina = Math.max(0, p.stamina - dt * 0.30);
  } else {
    p.stamina = Math.min(1, p.stamina + dt * 0.20);
  }

  if (len > 0) {
    ix /= len;
    iy /= len;
    p.dir = angleLerp(p.dir, Math.atan2(iy, ix), 1 - Math.exp(-20 * dt));
    if (wantSprint && Math.random() < dt * 16) spawnDust(p);
  }

  const k = 1 - Math.exp(-16 * dt);
  p.vx += ((len ? ix * speed : 0) - p.vx) * k;
  p.vy += ((len ? iy * speed : 0) - p.vy) * k;
}

function moveToward(p, tx, ty, mul, dt, arrive) {
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  let sp = p.baseSpeed * mul;
  if (d < arrive) sp *= Math.max(0.12, d / arrive);
  const k = 1 - Math.exp(-9 * dt);
  if (d > 0.001) {
    p.vx += (dx / d * sp - p.vx) * k;
    p.vy += (dy / d * sp - p.vy) * k;
    if (sp > 24) p.dir = angleLerp(p.dir, Math.atan2(dy, dx), 1 - Math.exp(-12 * dt));
  } else {
    p.vx += (0 - p.vx) * k;
    p.vy += (0 - p.vy) * k;
  }
}

function integratePlayer(p, dt) {
  p.x += p.vx * dt;
  p.y += p.vy * dt;

  const m = p.radius + 3;
  p.x = clamp(p.x, FIELD.x + m, FIELD.x + FIELD.w - m);
  p.y = clamp(p.y, FIELD.y + m, FIELD.y + FIELD.h - m);

  p.bob += Math.hypot(p.vx, p.vy) * dt * 0.16;
  p.kickAnim = Math.max(0, p.kickAnim - dt * 4);
  p.stun = Math.max(0, p.stun - dt);
  p.grace = Math.max(0, p.grace - dt);
  p.kickCooldown = Math.max(0, p.kickCooldown - dt);
  p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
  p.shootCooldown = Math.max(0, p.shootCooldown - dt);
  p.passCooldown = Math.max(0, p.passCooldown - dt);
  p.lunge = Math.max(0, p.lunge - dt);
  p.lungeCooldown = Math.max(0, p.lungeCooldown - dt);
}

function separatePlayers() {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      const min = a.radius + b.radius + 4;
      if (d < min && d > 0.001) {
        const push = (min - d) / 2;
        dx /= d;
        dy /= d;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
        a.x = clamp(a.x, FIELD.x + a.radius + 2, FIELD.x + FIELD.w - a.radius - 2);
        a.y = clamp(a.y, FIELD.y + a.radius + 2, FIELD.y + FIELD.h - a.radius - 2);
        b.x = clamp(b.x, FIELD.x + b.radius + 2, FIELD.x + FIELD.w - b.radius - 2);
        b.y = clamp(b.y, FIELD.y + b.radius + 2, FIELD.y + FIELD.h - b.radius - 2);
      }
    }
  }
}

// ------------------------------------------------------------
// Kicking & possession
// ------------------------------------------------------------
function kickBall(p, dir, speed, type) {
  ball.owner = null;
  ball.lastTouch = p;

  const off = p.radius + ball.radius + 2;
  ball.x = clamp(p.x + dir.x * off, FIELD.x + ball.radius, FIELD.x + FIELD.w - ball.radius);
  ball.y = clamp(p.y + dir.y * off, FIELD.y + ball.radius, FIELD.y + FIELD.h - ball.radius);
  ball.vx = dir.x * speed + p.vx * 0.25;
  ball.vy = dir.y * speed + p.vy * 0.25;
  ball.pickupLock = 0.2;
  ball.sfxLock = 0;

  p.kickAnim = 1;
  p.kickCooldown = 0.34;
  p.holdTime = 0;
  p.shootCooldown = Math.max(p.shootCooldown, 0.9);
  p.passCooldown = Math.max(p.passCooldown, 0.9);

  const power = clamp(speed / 1050, 0.2, 1);
  if (type === 'shot' || type === 'punt') {
    sound.kick(power);
    spawnRing(ball.x, ball.y, 11, 'rgba(255,255,255,0.5)');
    if (game.controlled === p) game.shake = Math.max(game.shake, 2 + power * 4);
  } else {
    sound.pass();
    spawnRing(ball.x, ball.y, 7, 'rgba(255,255,255,0.25)');
  }
}

function gkPunt(p) {
  const dirX = p.team === 'blue' ? 1 : -1;
  const targetY = CY + rand(-FIELD.h * 0.22, FIELD.h * 0.22);
  const d = norm(dirX * 600, targetY - p.y);
  kickBall(p, d, 790, 'punt');
}

function claimBall(p) {
  if (ball.owner) return;
  ball.owner = p;
  ball.vx = 0;
  ball.vy = 0;
  ball.lastTouch = p;
  p.holdTime = 0;
  p.grace = 0.65;
  p.kickCooldown = Math.max(p.kickCooldown, 0.08);

  if (p.isGK) {
    spawnRing(p.x, p.y, 14, 'rgba(255,255,255,0.35)');
    sound.bounce();
  }

  if (game.state === 'playing') {
    if (p.team === game.userTeam && !p.isGK) {
      if (p !== game.controlled) setControlled(p);
    } else if (p.team !== game.userTeam) {
      const c = game.controlled;
      if (!c || Math.hypot(c.x - ball.x, c.y - ball.y) > 180) autoSelectNearest();
    }
  }
}

function autoSelectNearest() {
  if (game.switchLock > 0) return;
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== game.userTeam || p.isGK) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best && bestD < 440 && best !== game.controlled) {
    setControlled(best);
    game.switchLock = 0.8;
  }
}

function updatePossession(dt) {
  const owner = ball.owner;
  ball.pickupLock = Math.max(0, ball.pickupLock - dt);
  ball.sfxLock = Math.max(0, ball.sfxLock - dt);

  if (owner) {
    owner.holdTime += dt;
    if (owner.stun > 0) {
      ball.owner = null;
      ball.pickupLock = 0.15;
      return;
    }

    const ahead = owner.radius + 7;
    const tx = owner.x + Math.cos(owner.dir) * ahead;
    const ty = owner.y + Math.sin(owner.dir) * ahead;
    const k = Math.min(1, dt * 16);
    ball.x = lerp(ball.x, tx, k);
    ball.y = lerp(ball.y, ty, k);
    ball.x = clamp(ball.x, FIELD.x + ball.radius, FIELD.x + FIELD.w - ball.radius);
    ball.y = clamp(ball.y, FIELD.y + ball.radius, FIELD.y + FIELD.h - ball.radius);
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.lastTouch = owner;
    ball.rot += Math.hypot(owner.vx, owner.vy) * dt * 0.05;

    if (owner.isGK && owner.holdTime > 0.7) gkPunt(owner);
    return;
  }

  if (ball.pickupLock > 0) return;

  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.stun > 0 || p.kickCooldown > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    const grabR = p.isGK ? 26 : p.radius + ball.radius + 4;
    if (d > grabR) continue;
    const speed = Math.hypot(ball.vx, ball.vy);
    if (!p.isGK && speed > 520) continue;
    if (d < bestD) { bestD = d; best = p; }
  }
  if (best) claimBall(best);
}

function updateTackles() {
  const owner = ball.owner;
  if (!owner) return;
  for (const p of players) {
    if (p.team === owner.team || p.stun > 0 || p.tackleCooldown > 0) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    const reach = p.lunge > 0 ? 28 : 18;
    if (d > reach) continue;
    if (owner.grace > 0) continue;

    ball.owner = null;
    claimBall(p);
    if (ball.owner === p) {
      owner.stun = 0.35;
      owner.kickCooldown = Math.max(owner.kickCooldown, 0.25);
      p.tackleCooldown = 1.0;
      p.grace = 0.45;
      sound.tackle();
      spawnRing(p.x, p.y, 15, 'rgba(255,214,110,0.5)');
      game.shake = Math.max(game.shake, 3);
    }
    return;
  }
}

// ------------------------------------------------------------
// Ball physics
// ------------------------------------------------------------
function updateBall(dt) {
  if (ball.owner) return;

  const sp0 = Math.hypot(ball.vx, ball.vy);
  ball.rot += sp0 * dt * 0.045;
  const steps = Math.max(1, Math.ceil((sp0 * dt) / 6));
  const sdt = dt / steps;
  const r = ball.radius;

  for (let s = 0; s < steps; s++) {
    ball.x += ball.vx * sdt;
    ball.y += ball.vy * sdt;

    const fr = Math.exp(-1.05 * sdt);
    ball.vx *= fr;
    ball.vy *= fr;

    // top / bottom touchline
    if (ball.y < FIELD.y + r) {
      ball.y = FIELD.y + r;
      if (ball.vy < 0) { ball.vy *= -0.62; bounceFx(ball.x, ball.y); }
    }
    if (ball.y > FIELD.y + FIELD.h - r) {
      ball.y = FIELD.y + FIELD.h - r;
      if (ball.vy > 0) { ball.vy *= -0.62; bounceFx(ball.x, ball.y); }
    }

    const inMouth = ball.y > GOAL_TOP + 3 && ball.y < GOAL_BOTTOM - 3;

    // left side
    if (ball.x < FIELD.x + r) {
      if (inMouth) {
        if (ball.x < FIELD.x - GOAL_D + r) {
          ball.x = FIELD.x - GOAL_D + r;
          if (ball.vx < 0) { ball.vx *= -0.18; ball.vy *= 0.72; bounceFx(ball.x, ball.y); }
        }
      } else {
        ball.x = FIELD.x + r;
        if (ball.vx < 0) { ball.vx *= -0.62; bounceFx(ball.x, ball.y); }
      }
    }
    // right side
    if (ball.x > FIELD.x + FIELD.w - r) {
      if (inMouth) {
        if (ball.x > FIELD.x + FIELD.w + GOAL_D - r) {
          ball.x = FIELD.x + FIELD.w + GOAL_D - r;
          if (ball.vx > 0) { ball.vx *= -0.18; ball.vy *= 0.72; bounceFx(ball.x, ball.y); }
        }
      } else {
        ball.x = FIELD.x + FIELD.w - r;
        if (ball.vx > 0) { ball.vx *= -0.62; bounceFx(ball.x, ball.y); }
      }
    }

    // goal!
    if (game.state === 'playing') {
      if (ball.x < FIELD.x - r && inMouth) { scoreGoal('red'); return; }
      if (ball.x > FIELD.x + FIELD.w + r && inMouth) { scoreGoal('blue'); return; }
    }

    // player contact
    for (const p of players) {
      if (p === ball.owner || p.kickCooldown > 0.2) continue;
      const dx = ball.x - p.x;
      const dy = ball.y - p.y;
      const d = Math.hypot(dx, dy);
      const minD = p.radius + ball.radius + 1;
      if (d >= minD) continue;

      if (p.isGK) { claimBall(p); return; }

      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed > 520) {
        const nx = d > 0.001 ? dx / d : 1;
        const ny = d > 0.001 ? dy / d : 0;
        ball.x = p.x + nx * minD;
        ball.y = p.y + ny * minD;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 1.55 * dot * nx;
          ball.vy -= 1.55 * dot * ny;
        }
        ball.vx = ball.vx * 0.55 + p.vx * 0.35;
        ball.vy = ball.vy * 0.55 + p.vy * 0.35;
        ball.pickupLock = 0.16;
        bounceFx(ball.x, ball.y);
      }
    }
  }

  if (Math.hypot(ball.vx, ball.vy) < 7) {
    ball.vx = 0;
    ball.vy = 0;
  }
}

function bounceFx(x, y) {
  if (ball.sfxLock > 0) return;
  ball.sfxLock = 0.1;
  sound.bounce();
  for (let i = 0; i < 3; i++) {
    particles.push({
      type: 'puff',
      x: x + rand(-3, 3),
      y: y + rand(-3, 3),
      vx: rand(-30, 30),
      vy: rand(-30, 30),
      gravity: 0,
      drag: 0.9,
      life: 0.22,
      max: 0.22,
      size: rand(1.5, 3),
      color: 'rgba(230,250,235,0.45)',
    });
  }
}

function scoreGoal(team) {
  game.scores[team]++;
  game.state = 'goal';
  game.stateTimer = 3.0;
  game.concededBy = team === 'blue' ? 'red' : 'blue';
  game.shake = 12;
  game.flash = 1;
  game.charging = false;
  game.charge = 0;

  let scorer = ball.lastTouch;
  if (scorer && scorer.team !== team) scorer = null;
  game.lastScorer = scorer;
  ball.owner = null;
  ball.vx *= 0.15;
  ball.vy *= 0.15;

  updateHUD();
  showGoalBanner(team, scorer);
  spawnConfetti(team);
  sound.goal();
}

function updateGoalState(dt) {
  game.stateTimer -= dt;
  if (game.stateTimer <= 0) {
    hideGoalBanner();
    if (game.timeLeft <= 0) endHalf();
    else startKickoff(game.concededBy);
  }
}

// ------------------------------------------------------------
// Main per-frame simulation
// ------------------------------------------------------------
function updatePlaying(dt) {
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    updateHUD();
    updateHUDClock(true);
    endHalf();
    return;
  }

  if (game.switchLock > 0) game.switchLock -= dt;

  handlePlayerInput(game.controlled, dt);

  for (const p of players) {
    if (p === game.controlled) continue;
    updateAI(p, dt);
  }

  if (game.charging) {
    if (ball.owner !== game.controlled) {
      game.charging = false;
      game.charge = 0;
    } else {
      game.charge = Math.min(1, game.charge + dt / 0.62);
    }
  }

  for (const p of players) integratePlayer(p, dt);
  separatePlayers();

  updatePossession(dt);
  updateTackles();
  updateBall(dt);

  updateHUDClock(false);
}
