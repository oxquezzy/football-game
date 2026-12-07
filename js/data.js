/* =====================================================
   STRIKER CUP — data, state, assets & effects
   Top-down 6v6 arcade football. Art by Kenney (CC0).
   ===================================================== */
'use strict';

// ------------------------------------------------------------
// Constants
// ------------------------------------------------------------
const W = 1280;
const H = 720;
const FIELD = { x: 120, y: 94, w: 1040, h: 586 };
const CX = FIELD.x + FIELD.w / 2;
const CY = FIELD.y + FIELD.h / 2;
const GOAL_H = 172;
const GOAL_D = 34;
const GOAL_TOP = CY - GOAL_H / 2;
const GOAL_BOTTOM = CY + GOAL_H / 2;
const HALF_TIME = 60;               // seconds per half
const TAU = Math.PI * 2;
const APRON = 36;

const TEAM_INFO = {
  blue: { name: 'AZURE FC', short: 'AZ' },
  red: { name: 'CRIMSON FC', short: 'CR' },
};

const FORMATION = [
  { role: 'gk', num: 1, x: 0.045, y: 0.50 },
  { role: 'df', num: 2, x: 0.190, y: 0.30 },
  { role: 'df', num: 3, x: 0.190, y: 0.70 },
  { role: 'mf', num: 6, x: 0.385, y: 0.34 },
  { role: 'mf', num: 8, x: 0.385, y: 0.66 },
  { role: 'fw', num: 9, x: 0.590, y: 0.50 },
];

const ROLE_SPEED = { gk: 122, df: 143, mf: 149, fw: 157 };
const ROLE_LABEL = { gk: 'вратарь', df: 'защитник', mf: 'полузащитник', fw: 'нападающий' };

// ------------------------------------------------------------
// Math helpers
// ------------------------------------------------------------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const $ = (id) => document.getElementById(id);
const norm = (x, y) => {
  const l = Math.hypot(x, y) || 1;
  return { x: x / l, y: y / l };
};
function angleLerp(a, b, t) {
  const d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return a + d * t;
}

// ------------------------------------------------------------
// Canvas
// ------------------------------------------------------------
const canvas = $('game');
const ctx = canvas.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);
canvas.width = W * DPR;
canvas.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
ctx.imageSmoothingEnabled = true;

const sound = new SoundEngine();
const patterns = {};
const keys = Object.create(null);

// ------------------------------------------------------------
// State
// ------------------------------------------------------------
const game = {
  state: 'loading',      // loading | menu | playing | goal | halftime | fulltime
  paused: false,
  half: 1,
  timeLeft: HALF_TIME,
  scores: { blue: 0, red: 0 },
  userTeam: 'blue',
  controlled: null,
  charging: false,
  charge: 0,
  shake: 0,
  flash: 0,
  time: 0,
  stateTimer: 0,
  concededBy: 'blue',
  lastScorer: null,
  firstKick: 'blue',
  switchLock: 0,
};

let players = [];
let ball = null;

const particles = [];
const rings = [];
const trails = [];
const chaserCache = { blue: null, red: null };
let bannerTimeout = null;
let lastClockSec = -1;

// Cached UI nodes
const ui = {
  app: $('app'),
  menu: $('menu'),
  pause: $('pause'),
  halfOverlay: $('half-overlay'),
  fullOverlay: $('full-overlay'),
  loader: $('loader'),
  loadFill: $('load-fill'),
  goalBanner: $('goal-banner'),
  goalTeam: $('goal-team'),
  goalScorer: $('goal-scorer'),
  toast: $('toast'),
  scoreBlue: $('score-blue'),
  scoreRed: $('score-red'),
  clock: $('clock'),
  halfLabel: $('half-label'),
  muteBtn: $('mute-btn'),
  pauseBtn: $('pause-btn'),
  resultLine: $('result-line'),
};

// ------------------------------------------------------------
// Patterns
// ------------------------------------------------------------
function buildPatterns() {
  patterns.grass = ctx.createPattern(IMG.grass, 'repeat');
  patterns.gravel = ctx.createPattern(IMG.gravel, 'repeat');
  patterns.tarmac = ctx.createPattern(IMG.tarmac, 'repeat');
  patterns.net = ctx.createPattern(IMG.net, 'repeat');
  // upscale the net weave so it reads as a net instead of moire at this size
  if (patterns.net && patterns.net.setTransform && typeof DOMMatrix !== 'undefined') {
    patterns.net.setTransform(new DOMMatrix([2.6, 0, 0, 2.6, 0, 0]));
  }
}

// ------------------------------------------------------------
// Team / ball factory
// ------------------------------------------------------------
function worldPos(team, nx, ny) {
  return {
    x: FIELD.x + (team === 'blue' ? nx : 1 - nx) * FIELD.w,
    y: FIELD.y + ny * FIELD.h,
  };
}

function createTeam(team) {
  const skins = IMG.skins[team];
  const gkImg = team === 'blue' ? IMG.gkGreen : IMG.gkWhite;
  return FORMATION.map((slot, i) => ({
    team,
    role: slot.role,
    number: slot.num,
    homeN: { x: slot.x, y: slot.y },
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    dir: team === 'blue' ? 0 : Math.PI,
    baseSpeed: ROLE_SPEED[slot.role],
    radius: slot.role === 'gk' ? 13 : 12,
    img: slot.role === 'gk' ? gkImg : skins[(i - 1 + skins.length) % skins.length],
    bob: Math.random() * TAU,
    seed: Math.random() * 10,
    kickAnim: 0,
    stun: 0,
    grace: 0,
    kickCooldown: 0,
    tackleCooldown: 0,
    shootCooldown: 0,
    passCooldown: 0,
    lunge: 0,
    lungeCooldown: 0,
    holdTime: 0,
    stamina: 1,
    isGK: slot.role === 'gk',
    selected: false,
  }));
}

function createBall() {
  return {
    x: CX,
    y: CY,
    vx: 0,
    vy: 0,
    radius: 7,
    rot: 0,
    owner: null,
    lastTouch: null,
    pickupLock: 0,
    sfxLock: 0,
  };
}

// ------------------------------------------------------------
// Effects
// ------------------------------------------------------------
function spawnDust(p) {
  particles.push({
    type: 'puff',
    x: p.x + rand(-6, 6),
    y: p.y + rand(4, 9),
    vx: rand(-20, 20) - p.vx * 0.08,
    vy: rand(-12, 0),
    gravity: -6,
    drag: 0.9,
    life: 0.45,
    max: 0.45,
    size: rand(2.5, 5),
    color: 'rgba(214, 240, 220, 0.42)',
  });
}

function spawnRing(x, y, r, color) {
  rings.push({ x, y, r, max: r * 2.8, life: 0.34, maxLife: 0.34, color });
}

function spawnConfetti(team) {
  const colors = team === 'blue'
    ? ['#3aa0ff', '#bfe6ff', '#ffd75e', '#ffffff']
    : ['#ff5566', '#ffd0d6', '#ffd75e', '#ffffff'];
  for (let i = 0; i < 110; i++) {
    particles.push({
      type: 'confetti',
      x: rand(30, W - 30),
      y: rand(-160, -10),
      vx: rand(-80, 80),
      vy: rand(40, 170),
      gravity: 150,
      drag: 0.996,
      life: rand(2.4, 3.8),
      max: 3.8,
      size: rand(4, 8),
      color: colors[i % colors.length],
      rot: rand(0, TAU),
      vr: rand(-8, 8),
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.gravity * dt;
    const drag = Math.pow(p.drag, dt * 60);
    p.vx *= drag;
    p.vy *= drag;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.rot !== undefined) p.rot += p.vr * dt;
  }

  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.life -= dt;
    if (r.life <= 0) rings.splice(i, 1);
  }

  if (ball && !ball.owner) {
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > 420) trails.push({ x: ball.x, y: ball.y, life: 0.26, max: 0.26, r: 6 });
  }
  for (let i = trails.length - 1; i >= 0; i--) {
    trails[i].life -= dt;
    if (trails[i].life <= 0) trails.splice(i, 1);
  }
}
