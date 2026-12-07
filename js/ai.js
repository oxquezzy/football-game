/* =====================================================
   STRIKER CUP — team AI
   ===================================================== */
'use strict';

// Closest field player to the ball, with light hysteresis so
// the "presser" doesn't change every frame.
function getChaser(team) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.team !== team || p.isGK) continue;
    const d = Math.hypot(p.x - ball.x, p.y - ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  const cur = chaserCache[team];
  if (cur && cur.team === team && !cur.isGK) {
    const cd = Math.hypot(cur.x - ball.x, cur.y - ball.y);
    if (cd < bestD * 1.35 + 18) return cur;
  }
  chaserCache[team] = best;
  return best;
}

function formationTarget(p, attacking) {
  const bx = clamp((ball.x - FIELD.x) / FIELD.w, 0, 1);
  const by = clamp((ball.y - FIELD.y) / FIELD.h, 0, 1);
  const bxTeam = p.team === 'blue' ? bx : 1 - bx;

  const aggr = p.role === 'fw' ? 1.15 : (p.role === 'mf' ? 1 : 0.85);
  let tx = p.homeN.x + (bxTeam - 0.5) * 0.26 * aggr + (attacking ? 0.10 : -0.05);
  let ty = p.homeN.y + (by - 0.5) * 0.38 * aggr;

  if (p.role === 'df') tx = clamp(tx, 0.08, 0.72);
  else if (p.role === 'mf') tx = clamp(tx, 0.14, 0.80);
  else tx = clamp(tx, 0.30, 0.92);

  tx = clamp(tx, 0.05, 0.95);
  ty = clamp(ty + Math.sin(game.time * 0.6 + p.seed) * 0.012, 0.07, 0.93);

  return worldPos(p.team, tx, ty);
}

function updateAI(p, dt) {
  if (p.stun > 0) {
    p.vx *= 0.9;
    p.vy *= 0.9;
    return;
  }
  if (p.isGK) { updateGK(p, dt); return; }
  if (ball.owner === p) { aiWithBall(p, dt); return; }

  const owner = ball.owner;
  const chaser = getChaser(p.team);

  if (chaser === p && (!owner || owner.team !== p.team)) {
    const lead = Math.min(0.22, Math.hypot(ball.x - p.x, ball.y - p.y) / 900);
    moveToward(p, ball.x + ball.vx * lead, ball.y + ball.vy * lead, 1.06, dt, 4);
    return;
  }

  const attacking = !!(owner && owner.team === p.team);
  const t = formationTarget(p, attacking);
  moveToward(p, t.x, t.y, 0.95, dt, 12);
}

function updateGK(p, dt) {
  const goalX = p.team === 'blue' ? FIELD.x : FIELD.x + FIELD.w;
  const inward = p.team === 'blue' ? 1 : -1;

  if (ball.owner === p) {
    moveToward(p, goalX + inward * 24, CY, 0.8, dt, 2);
    return;
  }

  const dx = Math.abs(ball.x - goalX);
  const threat = !ball.owner || ball.owner.team !== p.team;
  const near = dx < 175 && Math.abs(ball.y - CY) < GOAL_H * 0.95;

  let tx = goalX + inward * 24;
  let ty = clamp(ball.y + ball.vy * 0.1, CY - GOAL_H * 0.42, CY + GOAL_H * 0.42);

  if (near && threat) {
    tx = goalX + inward * clamp(dx * 0.5, 20, 64);
    ty = clamp(ball.y + ball.vy * 0.08, CY - GOAL_H * 0.58, CY + GOAL_H * 0.58);
  }

  moveToward(p, tx, ty, 1.32, dt, 2);
}

function aiWithBall(p, dt) {
  const goalX = p.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
  const aimY = CY + Math.sin(game.time * 0.8 + p.seed) * GOAL_H * 0.18;
  let dir = norm(goalX - p.x, aimY - p.y);

  let nearest = null;
  let nd = Infinity;
  for (const o of players) {
    if (o.team === p.team || o.isGK) continue;
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < nd) { nd = d; nearest = o; }
  }

  if (nearest && nd < 95) {
    const away = norm(p.x - nearest.x, p.y - nearest.y);
    const dot = dir.x * away.x + dir.y * away.y;
    if (dot > -0.2) {
      dir = norm(dir.x * 0.75 + away.x * 0.6, dir.y * 0.75 + away.y * 0.6);
    }
  }

  const dGoal = Math.hypot(goalX - p.x, CY - p.y);
  if (dGoal < 305 && p.shootCooldown <= 0) {
    const chance = dt * (dGoal < 180 ? 3.4 : 1.5);
    if (Math.random() < chance) { aiShoot(p); return; }
  }

  if (nearest && nd < 62 && p.passCooldown <= 0 && Math.random() < dt * 2.0) {
    const target = findPassTarget(p);
    if (target) { aiPass(p, target); return; }
  }

  moveToward(p, p.x + dir.x * 150, p.y + dir.y * 150, 0.94, dt, 4);
}

function aiShoot(p) {
  const goalX = p.team === 'blue' ? FIELD.x + FIELD.w : FIELD.x;
  const aimY = clamp(CY + rand(-GOAL_H * 0.3, GOAL_H * 0.3), GOAL_TOP + 22, GOAL_BOTTOM - 22);
  const targetY = aimY + rand(-20, 20);
  const dir = norm(goalX - p.x, targetY - p.y);
  const power = rand(0.5, 0.9);
  kickBall(p, dir, 560 + power * 450, 'shot');
  p.shootCooldown = 1.5;
  p.passCooldown = 0.8;
}

function aiPass(p, target) {
  const tx = target.x + target.vx * 0.28;
  const ty = target.y + target.vy * 0.28;
  const d = Math.hypot(tx - p.x, ty - p.y);
  const dir = norm(tx - p.x, ty - p.y);
  kickBall(p, dir, clamp(d * 1.1, 340, 650), 'pass');
  p.passCooldown = 1.5;
}

function findPassTarget(p) {
  const attackDir = p.team === 'blue' ? 1 : -1;
  let best = null;
  let bestScore = -Infinity;

  for (const q of players) {
    if (q.team !== p.team || q === p || q.isGK) continue;
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 40 || d > 720) continue;

    const forward = (dx / d) * attackDir;
    let open = 999;
    for (const o of players) {
      if (o.team === p.team || o.isGK) continue;
      const od = Math.hypot(o.x - q.x, o.y - q.y);
      if (od < open) open = od;
    }

    let score = 170 - d * 0.22 + forward * 150 + Math.min(open, 150) * 0.5;
    if (forward < -0.6) score -= 80;

    if (score > bestScore) { bestScore = score; best = q; }
  }
  return best;
}
