/* =====================================================
   STRIKER CUP — asset manifest & loader
   Art: Kenney "Sports Pack" (CC0)
   ===================================================== */
'use strict';

const ASSET_PATHS = {
  grass: 'assets/grass.png',
  gravel: 'assets/gravel.png',
  tarmac: 'assets/tarmac.png',
  net: 'assets/net.png',
  flag: 'assets/flag-checkered.png',
  cardYellow: 'assets/card-yellow.png',
  cardRed: 'assets/card-red.png',
  ball1: 'assets/ball1.png',
  ball2: 'assets/ball2.png',
  ball3: 'assets/ball3.png',
  ball4: 'assets/ball4.png',
  blue1: 'assets/blue1.png',
  blue2: 'assets/blue2.png',
  blue3: 'assets/blue3.png',
  blue4: 'assets/blue4.png',
  blue5: 'assets/blue5.png',
  red1: 'assets/red1.png',
  red2: 'assets/red2.png',
  red3: 'assets/red3.png',
  red4: 'assets/red4.png',
  red5: 'assets/red5.png',
  gkGreen: 'assets/gk-green.png',
  gkWhite: 'assets/gk-white.png',
};

const IMG = {};

/**
 * Load every image in the manifest.
 * @param {(progress:number)=>void} onProgress 0..1
 * @returns {Promise<void>}
 */
function loadAssets(onProgress = () => {}) {
  const entries = Object.entries(ASSET_PATHS);
  let done = 0;

  return Promise.all(entries.map(([key, src]) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      IMG[key] = img;
      done++;
      onProgress(done / entries.length);
      resolve();
    };
    img.onerror = () => reject(new Error('Не удалось загрузить ' + src));
    img.src = src;
  }))).then(() => {
    IMG.balls = [IMG.ball1, IMG.ball2, IMG.ball3, IMG.ball4];
    IMG.skins = {
      blue: [IMG.blue1, IMG.blue2, IMG.blue3, IMG.blue4, IMG.blue5],
      red: [IMG.red1, IMG.red2, IMG.red3, IMG.red4, IMG.red5],
    };
    IMG.kits = {
      blue: IMG.gkGreen,
      red: IMG.gkWhite,
    };
  });
}
