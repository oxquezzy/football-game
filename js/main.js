/* =====================================================
   STRIKER CUP — bootstrap, UI wiring & main loop
   ===================================================== */
'use strict';

function toggleMute() {
  sound.init();
  const muted = sound.toggleMuted();
  ui.muteBtn.classList.toggle('muted', muted);
  if (!muted) sound.ui();
}

// Scale the menu card so it always fits the 16:9 stage, even in
// short windows. Scaling happens on the visual layer only.
function fitMenu() {
  const card = document.querySelector('.menu-card');
  if (!card) return;
  card.style.transform = 'translate(-50%, -50%)';
  const appH = ui.app.clientHeight;
  const appW = ui.app.clientWidth;
  const availH = appH - 20;
  const availW = appW - 40;
  const h = card.offsetHeight;
  const w = card.offsetWidth;
  if (!h || !w || !appH) return;
  const s = Math.min(1, availH / h, availW / w);
  card.style.transform = 'translate(-50%, -50%) scale(' + s.toFixed(3) + ')';
}

function initUI() {
  document.querySelectorAll('.kit-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      game.userTeam = btn.dataset.team;
      document.querySelectorAll('.kit-btn').forEach((b) => b.classList.toggle('active', b === btn));
      sound.init();
      sound.ui();
      if (game.state === 'menu') resetPositions('blue');
      updateHUD();
    });
  });

  $('play-btn').addEventListener('click', startMatch);
  $('rematch-btn').addEventListener('click', startMatch);
  $('menu-btn').addEventListener('click', toMenu);
  $('quit-btn').addEventListener('click', toMenu);
  $('resume-btn').addEventListener('click', () => togglePause(false));
  $('half-continue').addEventListener('click', startSecondHalf);
  ui.pauseBtn.addEventListener('click', () => togglePause());
  ui.muteBtn.addEventListener('click', toggleMute);

  initInput();
  window.addEventListener('resize', fitMenu);

  window.addEventListener('pointerdown', () => sound.init(), { once: true });
  window.addEventListener('keydown', () => sound.init(), { once: true });
}

// ------------------------------------------------------------
// Main loop
// ------------------------------------------------------------
let prevTime = 0;

function frame(now) {
  const dt = Math.min(0.033, Math.max(0, (now - prevTime) / 1000));
  prevTime = now;
  game.time += dt;

  updateParticles(dt);
  game.shake = Math.max(0, game.shake - dt * 40);
  game.flash = Math.max(0, game.flash - dt * 1.8);

  if (!game.paused) {
    if (game.state === 'playing') updatePlaying(dt);
    else if (game.state === 'goal') updateGoalState(dt);
    else if (game.state === 'halftime') updateHalfTime(dt);
    else if (game.state === 'menu' && ball) ball.rot += dt * 0.6;
  }

  draw();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------
// Boot
// ------------------------------------------------------------
function boot() {
  initUI();
  ui.muteBtn.classList.toggle('muted', sound.muted);

  loadAssets((progress) => {
    ui.loadFill.style.width = Math.round(progress * 100) + '%';
  })
    .then(() => {
      buildPatterns();
      ball = createBall();
      players = [...createTeam('blue'), ...createTeam('red')];
      resetPositions('blue');

      game.state = 'menu';
      game.timeLeft = HALF_TIME;
      ui.app.classList.add('in-menu');
      ui.loader.classList.add('hidden');

      updateHUD();
      updateHUDClock(true);
      fitMenu();

      prevTime = performance.now();
      requestAnimationFrame(frame);
    })
    .catch((err) => {
      console.error(err);
      ui.loader.classList.add('hidden');
      const box = document.createElement('div');
      box.style.cssText =
        'position:absolute;inset:0;z-index:99;display:grid;place-items:center;' +
        'background:#08130d;color:#fff;font-family:sans-serif;text-align:center;padding:32px;';
      box.innerHTML =
        '<div><h2 style="margin:0 0 10px">Не удалось загрузить ассеты</h2>' +
        '<p style="opacity:.6;font-size:13px">' + err.message + '</p>' +
        '<p style="opacity:.4;font-size:11px;margin-top:12px">Проверьте папку assets рядом с index.html</p></div>';
      ui.app.appendChild(box);
    });
}

boot();
