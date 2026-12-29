import { ytSDK } from './yt-sdk.js';
import { sound } from './audio.js';
import {
  LEVELS,
  PALETTE,
  getShipCells,
  seatsForLength,
  buildQueueForLevel,
} from './levels.js';
import { SKINS, buildSkinSvg, getSkinSprite } from './skins.js';
import { setLocale, t, formatNum } from './i18n.js';

// Virtual portrait coordinate space
const VW = 420;
const VH = 680;
const TOTAL_SLOTS = 7;
const INITIAL_UNLOCKED_SLOTS = 4;

// Layout regions
const DOCK_Y = 186;
const DOCK_H = 74;
const HANGAR_X = 20;
const HANGAR_Y = 278;
const HANGAR_SIZE = 380;

// DOM Elements
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

const topBar = document.getElementById('top-bar');
const boosterBar = document.getElementById('booster-bar');
const hudRemaining = document.getElementById('hud-remaining');
const hudLevel = document.getElementById('hud-level');
const hudScore = document.getElementById('hud-score');
const hudTimer = document.getElementById('hud-timer');
const comboBadge = document.getElementById('combo-badge');
const modeBanner = document.getElementById('mode-banner');

const btnShuffle = document.getElementById('btn-shuffle');
const btnRescue = document.getElementById('btn-rescue');

const screenStart = document.getElementById('screen-start');
const screenLevels = document.getElementById('screen-levels');
const screenSkins = document.getElementById('screen-skins');
const screenWin = document.getElementById('screen-win');
const screenFail = document.getElementById('screen-fail');
const screenTutorial = document.getElementById('screen-tutorial');
const tutIconBox = document.getElementById('tut-icon-box');
const tutTitle = document.getElementById('tut-title');
const tutDesc = document.getElementById('tut-desc');
const btnTutOk = document.getElementById('btn-tut-ok');

const startProgressEl = document.getElementById('start-progress');
const btnStartSkins = document.getElementById('btn-start-skins');
const sdkStatusPill = document.getElementById('sdk-status-pill');
const levelsGrid = document.getElementById('levels-grid');
const skinsGrid = document.getElementById('skins-grid');
const skinsWallet = document.getElementById('skins-wallet');
const heroRarity = document.getElementById('hero-rarity');
const heroPrice = document.getElementById('hero-price');
const heroName = document.getElementById('hero-name');
const heroDesc = document.getElementById('hero-desc');
const heroSvgStage = document.getElementById('hero-svg-stage');
const heroCta = document.getElementById('hero-cta');

const winTitle = document.getElementById('win-title');
const winStarsEl = document.getElementById('win-stars');
const winScore = document.getElementById('win-score');
const btnNext = document.getElementById('btn-next');
const btnDoubleScore = document.getElementById('btn-double-score');
const btnReviveSlot = document.getElementById('btn-revive-slot');
const btnReviveTime = document.getElementById('btn-revive-time');
const failTag = document.getElementById('fail-tag');
const failTitle = document.getElementById('fail-title');
const failDesc = document.getElementById('fail-desc');

const iconSoundOn = document.getElementById('icon-sound-on');
const iconSoundOff = document.getElementById('icon-sound-off');

// Contextual Feature Tutorials (shown automatically the first time each mechanic appears)
const FEATURE_TUTORIALS = {
  mystery: {
    icon: '?',
    color: '#ADC6FF',
    title: 'NAVES MISTERIOSAS',
    desc: 'Su color está oculto bajo un casco gris. Saca naves vecinas o despeja su ruta de salida para revelar de qué color son.',
  },
  ice: {
    icon: '❄ 3',
    color: '#a5f3fc',
    title: 'NAVES CRIOGENIZADAS',
    desc: 'Están atrapadas en hielo y no pueden moverse todavía. Cada vez que saques cualquier otra nave del hangar, su contador bajará en 1 hasta descongelarse.',
  },
  gate: {
    icon: '🔑 → ⚡',
    color: '#FFBE0B',
    title: 'COMPUERTAS LÁSER',
    desc: 'Las barreras láser (⚡) bloquean el carril. Saca primero la nave marcada con la llave dorada (🔑) del mismo número para desactivar la compuerta.',
  },
  timeAttack: {
    icon: '⏱ ⚡',
    color: '#FFBE0B',
    title: 'DESAFÍO CONTRARRELOJ',
    desc: 'Los niveles 10, 20, 30, 40 y 50 tienen cuenta atrás. Despega todas las naves antes de que el reloj llegue a cero y ganarás el doble de puntos.',
  },
  tunnel: {
    icon: '▼ 4',
    color: '#38bdf8',
    title: 'TÚNELES WARP',
    desc: 'Los portales numerados esconden naves extra en su interior. Al despejar el espacio justo delante del túnel, aparecerá una nave nueva automáticamente.',
  },
};

// Persistent Progress
let progress = {
  unlockedLevel: 0,
  totalScore: 0,
  coins: 0,
  levelStars: {},
  seenTutorials: {},
  ownedSkins: ['classic'],
  equippedSkin: 'classic',
};
let pendingTutorials = [];
let skinsOpenedFromStart = false;
let inspectedSkinId = 'classic';
let currentLevelIdx = 0;
let lastLevelScore = 0;
let doubledThisWin = false;
let isPaused = false;
let isMenuActive = true;

// Level Runtime State
let cols = 6;
let rows = 6;
let cellSize = HANGAR_SIZE / 6;
let queue = [];
let ships = []; // ships currently on hangar grid
let tunnels = [];
let gates = []; // active laser gates: { c, r, keyId, active }
let dockSlots = []; // length 7: { unlocked, ship: null | DockedShip }
let flyingShips = []; // ships animating from hangar -> dock, or blasting off
let boardingAstros = []; // little aliens/astronauts hopping from queue -> docked ship
let particles = [];
let floatingTexts = [];
let boardTimer = 0;
let boardCombo = 0;
let launchCombo = 0;
let launchComboTimer = 0;
let maxLaunchCombo = 0;
let comboBonusPoints = 0;
let usedHelpThisLevel = false;
let isTimeAttackLevel = false;
let timeRemaining = 0;
let rescueMode = false;
let levelStatus = 'playing'; // 'playing' | 'won' | 'failed'
let failCheckDelay = 0;

// Viewport scaling
let dpr = 1;
let scale = 1;
let offsetX = 0;
let offsetY = 0;

// Background twinkling stars
const bgStars = Array.from({ length: 48 }, () => ({
  x: Math.random() * VW,
  y: Math.random() * VH,
  r: 0.7 + Math.random() * 1.4,
  p: Math.random() * Math.PI * 2,
}));

// Precompute serpentine queue path points with generous spacing for expressive aliens & astronauts
const QUEUE_PATH = (() => {
  const pts = [];
  const segments = [
    { x0: 210, y0: 158, x1: 356, y1: 158, n: 6 },
    { x0: 368, y0: 142, x1: 368, y1: 120, n: 1 },
    { x0: 356, y0: 106, x1: 68, y1: 106, n: 12 },
    { x0: 54, y0: 90, x1: 54, y1: 68, n: 1 },
    { x0: 68, y0: 54, x1: 356, y1: 54, n: 12 },
    { x0: 368, y0: 38, x1: 368, y1: 22, n: 1 },
    { x0: 350, y0: 18, x1: 120, y1: 18, n: 9 },
  ];
  for (const seg of segments) {
    for (let i = 0; i < seg.n; i++) {
      const t = seg.n === 1 ? 0 : i / seg.n;
      pts.push({
        x: seg.x0 + (seg.x1 - seg.x0) * t,
        y: seg.y0 + (seg.y1 - seg.y0) * t,
      });
    }
  }
  return pts;
})();

function spawnParticles(x, y, color, count = 14, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.3 + Math.random() * 0.9);
    particles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      r: 2 + Math.random() * 3,
      color,
      life: 1,
      decay: 1.6 + Math.random() * 1.1,
    });
  }
}

function spawnFloatingText(x, y, text, color = '#FFBE0B') {
  floatingTexts.push({ x, y, text, color, life: 1 });
}

function formatTimer(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `⏱ ${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getSlotRect(idx) {
  const gap = 6;
  const padX = 14;
  const w = (VW - padX * 2 - gap * (TOTAL_SLOTS - 1)) / TOTAL_SLOTS;
  const x = padX + idx * (w + gap);
  return { x, y: DOCK_Y + 6, w, h: DOCK_H - 12 };
}

function getShipRect(ship) {
  const horiz = ship.dir === 'L' || ship.dir === 'R';
  const pad = 4;
  const x = HANGAR_X + ship.c * cellSize + pad + (ship.bumpX || 0);
  const y = HANGAR_Y + ship.r * cellSize + pad + (ship.bumpY || 0);
  const w = (horiz ? ship.len : 1) * cellSize - pad * 2;
  const h = (horiz ? 1 : ship.len) * cellSize - pad * 2;
  return { x, y, w, h };
}

function buildOccupancyGrid(excludeShip = null) {
  const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
  for (const t of tunnels) {
    if (t.r >= 0 && t.r < rows && t.c >= 0 && t.c < cols) {
      grid[t.r][t.c] = { isTunnel: true, tunnel: t };
    }
  }
  for (const g of gates) {
    if (g.active && g.r >= 0 && g.r < rows && g.c >= 0 && g.c < cols) {
      grid[g.r][g.c] = { isGate: true, gate: g };
    }
  }
  for (const s of ships) {
    if (s === excludeShip) continue;
    for (const cell of getShipCells(s)) {
      if (cell.r >= 0 && cell.r < rows && cell.c >= 0 && cell.c < cols) {
        grid[cell.r][cell.c] = s;
      }
    }
  }
  return grid;
}

function canShipExit(ship) {
  if (ship.ice && ship.ice > 0) return false;
  const grid = buildOccupancyGrid(ship);
  const cells = getShipCells(ship);
  const dc = ship.dir === 'L' ? -1 : ship.dir === 'R' ? 1 : 0;
  const dr = ship.dir === 'U' ? -1 : ship.dir === 'D' ? 1 : 0;

  // Lead cell along direction
  const lead =
    dc > 0 || dr > 0 ? cells[cells.length - 1] : cells[0];
  let cc = lead.c + dc;
  let rr = lead.r + dr;

  while (cc >= 0 && cc < cols && rr >= 0 && rr < rows) {
    if (grid[rr][cc]) return false;
    cc += dc;
    rr += dr;
  }
  return true;
}

function updateMysteryReveals() {
  for (const s of ships) {
    if (s.mystery && canShipExit(s)) {
      s.mystery = false;
    }
  }
}

function revealAdjacentMysteries(exitedCells) {
  for (const s of ships) {
    if (!s.mystery) continue;
    const sCells = getShipCells(s);
    let touches = false;
    for (const a of sCells) {
      for (const b of exitedCells) {
        if (Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1) {
          touches = true;
          break;
        }
      }
      if (touches) break;
    }
    if (touches) s.mystery = false;
  }
  updateMysteryReveals();
}

function thawFrozenShips() {
  let thawedAny = false;
  for (const s of ships) {
    if (s.ice && s.ice > 0) {
      s.ice -= 1;
      if (s.ice === 0) {
        thawedAny = true;
        const rect = getShipRect(s);
        spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, '#a5f3fc', 14, 120);
        spawnFloatingText(rect.x + rect.w / 2, rect.y - 4, t('thawed'), '#a5f3fc');
      }
    }
  }
  if (thawedAny) sound.playThaw();
}

function trySpawnFromTunnels() {
  const grid = buildOccupancyGrid();
  for (const t of tunnels) {
    if (t.ships.length === 0) continue;
    const nextSpec = t.ships[0];
    const dc = t.dir === 'L' ? -1 : t.dir === 'R' ? 1 : 0;
    const dr = t.dir === 'U' ? -1 : t.dir === 'D' ? 1 : 0;

    // Determine spawn top-left cell right outside the tunnel mouth
    let c = t.c + dc;
    let r = t.r + dr;
    if (dc < 0) c = t.c - nextSpec.len;
    if (dr < 0) r = t.r - nextSpec.len;

    const candidate = {
      id: Math.random(),
      c,
      r,
      len: nextSpec.len,
      dir: t.dir,
      color: nextSpec.color,
      seats: seatsForLength(nextSpec.len),
      mystery: false,
      ice: 0,
      bumpX: 0,
      bumpY: 0,
      spawnAnim: 1,
    };

    const candCells = getShipCells(candidate);
    const fits = candCells.every(
      (cell) =>
        cell.c >= 0 &&
        cell.c < cols &&
        cell.r >= 0 &&
        cell.r < rows &&
        !grid[cell.r][cell.c]
    );

    if (fits) {
      t.ships.shift();
      ships.push(candidate);
      for (const cell of candCells) grid[cell.r][cell.c] = candidate;
      const rect = getShipRect(candidate);
      spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, PALETTE[candidate.color].light, 10, 90);
    }
  }
}

function findFreeDockSlot() {
  for (let i = 0; i < dockSlots.length; i++) {
    if (dockSlots[i].unlocked && !dockSlots[i].ship) return i;
  }
  return -1;
}

function sendShipToDock(ship, viaRescue = false) {
  const slotIdx = findFreeDockSlot();
  if (slotIdx === -1) {
    sound.playBump();
    return false;
  }

  const startRect = getShipRect(ship);
  const exitedCells = getShipCells(ship);
  ships = ships.filter((s) => s !== ship);

  ship.mystery = false;
  ship.ice = 0;

  const dockedShip = {
    color: ship.color,
    seats: ship.seats,
    boarded: 0,
    arrived: false,
    launching: false,
    slotIdx,
  };
  dockSlots[slotIdx].ship = dockedShip;

  const targetRect = getSlotRect(slotIdx);
  flyingShips.push({
    kind: 'toDock',
    dockedShip,
    x: startRect.x + startRect.w / 2,
    y: startRect.y + startRect.h / 2,
    sx: startRect.x + startRect.w / 2,
    sy: startRect.y + startRect.h / 2,
    tx: targetRect.x + targetRect.w / 2,
    ty: targetRect.y + targetRect.h / 2,
    t: 0,
    dur: viaRescue ? 0.34 : 0.28,
    viaRescue,
  });

  if (viaRescue) {
    sound.playBooster();
    spawnParticles(startRect.x + startRect.w / 2, startRect.y + startRect.h / 2, '#2ef29f', 18, 140);
  } else {
    sound.playShipExit();
  }

  if (ship.keyId) {
    for (const g of gates) {
      if (g.active && g.keyId === ship.keyId) {
        g.active = false;
        const gx = HANGAR_X + (g.c + 0.5) * cellSize;
        const gy = HANGAR_Y + (g.r + 0.5) * cellSize;
        spawnParticles(gx, gy, '#FFBE0B', 22, 160);
        spawnFloatingText(gx, gy - 10, t('gateOpened'), '#2EE6A6');
        sound.playUnlock();
      }
    }
  }

  thawFrozenShips();
  revealAdjacentMysteries(exitedCells);
  trySpawnFromTunnels();
  failCheckDelay = 0.45;
  return true;
}

function triggerShipBlastOff(dockedShip) {
  if (dockedShip.launching) return;
  dockedShip.launching = true;
  const rect = getSlotRect(dockedShip.slotIdx);
  dockSlots[dockedShip.slotIdx].ship = null;

  // Chain rapid launches for Combo multiplier & bonus Skins points!
  if (launchComboTimer > 0) {
    launchCombo += 1;
  } else {
    launchCombo = 1;
  }
  launchComboTimer = 4.2;
  if (launchCombo > maxLaunchCombo) maxLaunchCombo = launchCombo;

  if (launchCombo >= 2) {
    const pts = launchCombo * 15;
    comboBonusPoints += pts;
    comboBadge.textContent = t('comboBadge', { n: launchCombo });
    comboBadge.classList.remove('hidden');
    spawnFloatingText(rect.x + rect.w / 2, rect.y - 8, t('comboPopup', { n: launchCombo, pts }), '#FFBE0B');
  }

  sound.playBlastOff();
  spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, PALETTE[dockedShip.color].light, 20, 160);

  flyingShips.push({
    kind: 'blastOff',
    color: dockedShip.color,
    seats: dockedShip.seats,
    x: rect.x + rect.w / 2,
    y: rect.y + rect.h / 2,
    vx: 0,
    vy: -420,
    t: 0,
  });
}

// Level Setup
function loadLevel(idx) {
  currentLevelIdx = Math.max(0, Math.min(LEVELS.length - 1, idx));
  const def = LEVELS[currentLevelIdx];
  cols = def.cols;
  rows = def.rows;
  cellSize = HANGAR_SIZE / cols;

  ships = def.ships.map((s, i) => ({
    id: i,
    c: s.c,
    r: s.r,
    len: s.len,
    dir: s.dir,
    color: s.color,
    seats: seatsForLength(s.len),
    mystery: Boolean(s.mystery),
    ice: s.ice || 0,
    keyId: s.keyId || 0,
    bumpX: 0,
    bumpY: 0,
    spawnAnim: 0,
  }));

  tunnels = (def.tunnels || []).map((t, i) => ({
    id: i,
    c: t.c,
    r: t.r,
    dir: t.dir,
    ships: t.ships.map((ts) => ({ ...ts })),
  }));

  gates = (def.gates || []).map((g) => ({
    c: g.c,
    r: g.r,
    keyId: g.keyId,
    active: true,
  }));

  queue = buildQueueForLevel(def, currentLevelIdx);
  dockSlots = Array.from({ length: TOTAL_SLOTS }, (_, i) => ({
    unlocked: i < INITIAL_UNLOCKED_SLOTS,
    ship: null,
  }));
  flyingShips = [];
  boardingAstros = [];
  particles = [];
  floatingTexts = [];
  boardTimer = 0;
  boardCombo = 0;
  launchCombo = 0;
  launchComboTimer = 0;
  maxLaunchCombo = 0;
  comboBonusPoints = 0;
  usedHelpThisLevel = false;
  isTimeAttackLevel = Boolean(def.isTimeAttack);
  timeRemaining = def.timeLimitSec || 0;
  rescueMode = false;
  levelStatus = 'playing';
  failCheckDelay = 0;

  trySpawnFromTunnels();
  updateMysteryReveals();

  hudLevel.textContent = (isTimeAttackLevel ? '⚡ ' : '') + t('lvlShort', { n: currentLevelIdx + 1 });
  hudRemaining.textContent = String(queue.length);
  hudScore.textContent = String(progress.coins || 0);
  comboBadge.classList.add('hidden');
  if (isTimeAttackLevel) {
    hudTimer.textContent = formatTimer(timeRemaining);
    hudTimer.classList.remove('hidden', 'urgent');
  } else {
    hudTimer.classList.add('hidden');
  }
  modeBanner.classList.add('hidden');
  btnRescue.classList.remove('active-mode');

  hideAllOverlays();
  topBar.classList.remove('hidden');
  boosterBar.classList.remove('hidden');
  isMenuActive = false;

  // CRITICAL: Re-measure canvas immediately after showing topBar & boosterBar
  requestAnimationFrame(resize);
  resize();

  // Queue tutorials for any new mechanic appearing for the first time
  checkFeatureTutorials(def);
}

function checkFeatureTutorials(def) {
  if (!progress.seenTutorials) progress.seenTutorials = {};
  const toShow = [];

  if (ships.some((s) => s.mystery) && !progress.seenTutorials.mystery) toShow.push('mystery');
  if (ships.some((s) => s.ice > 0) && !progress.seenTutorials.ice) toShow.push('ice');
  if (gates.length > 0 && !progress.seenTutorials.gate) toShow.push('gate');
  if (def.isTimeAttack && !progress.seenTutorials.timeAttack) toShow.push('timeAttack');
  if (tunnels.length > 0 && !progress.seenTutorials.tunnel) toShow.push('tunnel');

  if (toShow.length > 0) {
    pendingTutorials = toShow;
    showNextTutorial();
  }
}

function showNextTutorial() {
  if (pendingTutorials.length === 0) {
    screenTutorial.classList.add('hidden');
    isMenuActive = false;
    return;
  }
  const key = pendingTutorials.shift();
  const info = FEATURE_TUTORIALS[key];
  if (!info) {
    showNextTutorial();
    return;
  }
  progress.seenTutorials[key] = true;
  ytSDK.saveProgress(progress);

  tutIconBox.textContent = info.icon;
  tutIconBox.style.color = info.color;
  tutTitle.textContent = t(`tutorials.${key}.title`);
  tutDesc.textContent = t(`tutorials.${key}.desc`);
  isMenuActive = true; // Pauses countdown timer while reading!
  screenTutorial.classList.remove('hidden');
}

function hideAllOverlays() {
  screenStart.classList.add('hidden');
  screenLevels.classList.add('hidden');
  screenSkins.classList.add('hidden');
  screenWin.classList.add('hidden');
  screenFail.classList.add('hidden');
  screenTutorial.classList.add('hidden');
}

function handleWin() {
  if (levelStatus !== 'playing') return;
  levelStatus = 'won';
  sound.playWin();

  // Compute 1-3 Stars rating based on clean play & combo mastery
  let earnedStars = 1;
  if (!usedHelpThisLevel) {
    earnedStars = maxLaunchCombo >= 2 || (isTimeAttackLevel && timeRemaining >= 15) ? 3 : 2;
  }

  const baseScore = Math.round((80 + currentLevelIdx * 8) * (isTimeAttackLevel ? 1.5 : 1));
  const starBonus = earnedStars * 25;
  lastLevelScore = baseScore + starBonus + comboBonusPoints;
  doubledThisWin = false;

  if (!progress.levelStars) progress.levelStars = {};
  const prevStars = progress.levelStars[currentLevelIdx] || 0;
  if (earnedStars > prevStars) progress.levelStars[currentLevelIdx] = earnedStars;

  if (currentLevelIdx + 1 > progress.unlockedLevel && currentLevelIdx + 1 < LEVELS.length) {
    progress.unlockedLevel = currentLevelIdx + 1;
  }
  progress.totalScore = (progress.totalScore || 0) + lastLevelScore;
  progress.coins = (progress.coins || 0) + lastLevelScore;

  ytSDK.saveProgress(progress);
  ytSDK.sendScore(progress.totalScore);
  updateStartMeta();

  const isLast = currentLevelIdx >= LEVELS.length - 1;
  winTitle.textContent = isLast
    ? t('winTitleAll')
    : isTimeAttackLevel
      ? t('winTitleBoss', { n: currentLevelIdx + 1 })
      : t('winTitle', { n: currentLevelIdx + 1 });
  winStarsEl.textContent = '★'.repeat(earnedStars) + '☆'.repeat(3 - earnedStars);
  winScore.textContent = `+${formatNum(lastLevelScore)}`;
  btnNext.textContent = isLast ? t('backHome') : t('nextLevel');
  btnDoubleScore.disabled = false;

  setTimeout(() => {
    if (levelStatus === 'won') {
      isMenuActive = true;
      screenWin.classList.remove('hidden');
    }
  }, 450);
}

function handleFail(reason = 'dock') {
  if (levelStatus !== 'playing') return;
  levelStatus = 'failed';
  sound.playFail();

  if (reason === 'timeout') {
    failTag.textContent = t('timeoutTag');
    failTitle.textContent = t('timeoutTitle');
    failDesc.textContent = t('timeoutDesc');
    btnReviveTime.classList.remove('hidden');
    btnReviveSlot.classList.add('hidden');
  } else {
    failTag.textContent = t('dockFullTag');
    failTitle.textContent = t('dockFullTitle');
    failDesc.textContent = t('dockFullDesc');
    btnReviveTime.classList.add('hidden');
    const hasLockedSlot = dockSlots.some((s) => !s.unlocked);
    btnReviveSlot.classList.toggle('hidden', !hasLockedSlot);
  }

  isMenuActive = true;
  screenFail.classList.remove('hidden');
}

function checkWinAndFail(dt) {
  if (levelStatus !== 'playing') return;

  // Win check
  const anyDocked = dockSlots.some((s) => s.ship !== null);
  const anyTunnelLeft = tunnels.some((t) => t.ships.length > 0);
  if (
    queue.length === 0 &&
    ships.length === 0 &&
    !anyTunnelLeft &&
    !anyDocked &&
    flyingShips.length === 0 &&
    boardingAstros.length === 0
  ) {
    handleWin();
    return;
  }

  // Fail check (only when idle: no flying ships, no boarding animations, all unlocked slots full)
  if (failCheckDelay > 0) {
    failCheckDelay -= dt;
    return;
  }
  if (flyingShips.length > 0 || boardingAstros.length > 0) return;

  const freeSlot = findFreeDockSlot();
  if (freeSlot !== -1) return;

  const frontColor = queue[0];
  const anyMatch = dockSlots.some(
    (s) => s.ship && s.ship.arrived && !s.ship.launching && s.ship.color === frontColor
  );
  if (!anyMatch && queue.length > 0) {
    handleFail();
  }
}

// Boosters (Rewarded Ads)
async function activateShuffleBooster() {
  sound.unlock();
  sound.playClick();
  if (levelStatus !== 'playing' || ships.length === 0) return;

  const rewarded = await ytSDK.requestRewardedAd('booster-shuffle');
  if (!rewarded) return;
  usedHelpThisLevel = true;

  // Collect all colors of remaining hangar ships and shuffle them
  const colors = ships.map((s) => s.color);
  for (let i = colors.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [colors[i], colors[j]] = [colors[j], colors[i]];
  }
  ships.forEach((s, i) => {
    s.color = colors[i];
    s.mystery = false;
  });

  // Smart assist: ensure an unblocked ship matches the front queue color if available
  const frontColor = queue[0];
  const unblocked = ships.filter((s) => canShipExit(s));
  if (frontColor && unblocked.length > 0 && !unblocked.some((s) => s.color === frontColor)) {
    const donor = ships.find((s) => s.color === frontColor);
    if (donor) {
      const target = unblocked[0];
      const tmp = target.color;
      target.color = donor.color;
      donor.color = tmp;
    }
  }

  sound.playBooster();
  for (const s of ships) {
    const r = getShipRect(s);
    spawnParticles(r.x + r.w / 2, r.y + r.h / 2, PALETTE[s.color].light, 6, 80);
  }
}

async function activateRescueBooster() {
  sound.unlock();
  sound.playClick();
  if (levelStatus !== 'playing' || ships.length === 0) return;

  if (rescueMode) {
    rescueMode = false;
    modeBanner.classList.add('hidden');
    btnRescue.classList.remove('active-mode');
    return;
  }

  if (findFreeDockSlot() === -1) {
    sound.playBump();
    return;
  }

  const rewarded = await ytSDK.requestRewardedAd('booster-rescue');
  if (!rewarded) return;
  usedHelpThisLevel = true;

  rescueMode = true;
  modeBanner.classList.remove('hidden');
  btnRescue.classList.add('active-mode');
  sound.playBooster();
}

async function unlockDockSlot(slotIdx) {
  const slot = dockSlots[slotIdx];
  if (!slot || slot.unlocked) return;
  sound.unlock();
  sound.playClick();

  const rewarded = await ytSDK.requestRewardedAd('unlock-dock-slot');
  if (!rewarded) return;
  usedHelpThisLevel = true;

  slot.unlocked = true;
  sound.playUnlock();
  const rect = getSlotRect(slotIdx);
  spawnParticles(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ffbe3b', 18, 130);

  if (levelStatus === 'failed') {
    levelStatus = 'playing';
    isMenuActive = false;
    hideAllOverlays();
    failCheckDelay = 0.4;
  }
}

// Resize & Pointer Mapping (always synced with live layout)
function resize() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));

  scale = Math.min(rect.width / VW, rect.height / VH);
  offsetX = (rect.width - VW * scale) * 0.5;
  offsetY = (rect.height - VH * scale) * 0.5;
}

function clientToVirtual(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  // Re-sync dynamically if layout changed
  const curScale = Math.min(rect.width / VW, rect.height / VH);
  const curOX = (rect.width - VW * curScale) * 0.5;
  const curOY = (rect.height - VH * curScale) * 0.5;
  return {
    x: (clientX - rect.left - curOX) / curScale,
    y: (clientY - rect.top - curOY) / curScale,
  };
}

// Canvas Pointer Input (Touch & Mouse)
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (isPaused || isMenuActive || levelStatus !== 'playing') return;

  const pt = clientToVirtual(e.clientX, e.clientY);

  // 1. Check locked docking bay tap (Rewarded Ad to unlock +1 slot)
  for (let i = 0; i < dockSlots.length; i++) {
    if (dockSlots[i].unlocked) continue;
    const r = getSlotRect(i);
    if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
      unlockDockSlot(i);
      return;
    }
  }

  // 2. Check hangar ships
  for (let i = ships.length - 1; i >= 0; i--) {
    const s = ships[i];
    const r = getShipRect(s);
    if (pt.x >= r.x - 4 && pt.x <= r.x + r.w + 4 && pt.y >= r.y - 4 && pt.y <= r.y + r.h + 4) {
      if (rescueMode) {
        if (sendShipToDock(s, true)) {
          rescueMode = false;
          modeBanner.classList.add('hidden');
          btnRescue.classList.remove('active-mode');
        }
        return;
      }

      if (canShipExit(s)) {
        sendShipToDock(s, false);
      } else {
        // Snappy blocked bump feedback
        const dc = s.dir === 'L' ? -1 : s.dir === 'R' ? 1 : 0;
        const dr = s.dir === 'U' ? -1 : s.dir === 'D' ? 1 : 0;
        s.bumpX = dc * 9;
        s.bumpY = dr * 9;
        sound.playBump();
      }
      return;
    }
  }
});

function applyStaticI18n() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });
}

// UI Handlers
function updateStartMeta() {
  startProgressEl.textContent = t('levelProgress', { cur: progress.unlockedLevel + 1, total: LEVELS.length });
  btnStartSkins.textContent = t('skinsShopBtn', { pts: formatNum(progress.coins || 0) });
  hudScore.textContent = formatNum(progress.coins || 0);
  sdkStatusPill.textContent = ytSDK.inPlayables ? `YouTube Playables v${ytSDK.sdkVersion}` : 'YT SDK (Local)';
}

function renderSkinsShop() {
  const wallet = progress.coins || 0;
  const ownedList = progress.ownedSkins || ['classic'];
  skinsWallet.textContent = `★ ${formatNum(wallet)}`;

  const selected = SKINS.find((s) => s.id === inspectedSkinId) || SKINS[0];
  const isOwned = ownedList.includes(selected.id);
  const isEquipped = progress.equippedSkin === selected.id;
  const canAfford = wallet >= selected.cost;

  // Update Hero Showcase Bay
  heroRarity.textContent = t(`rarity.${selected.rarityKey}`);
  heroPrice.textContent = selected.cost === 0 ? t('free') : `★ ${formatNum(selected.cost)}`;
  heroName.textContent = t(`skins.${selected.id}.name`);
  heroDesc.textContent = t(`skins.${selected.id}.desc`);
  heroSvgStage.innerHTML = buildSkinSvg(selected.id, selected.defaultColor, `hero_${selected.id}`);
  heroSvgStage.style.filter = `drop-shadow(0 10px 18px ${selected.glow})`;

  heroCta.disabled = false;
  if (isEquipped) {
    heroCta.className = 'hero-cta equipped';
    heroCta.textContent = t('equippedCheck');
  } else if (isOwned) {
    heroCta.className = 'hero-cta equip';
    heroCta.textContent = t('equipShip');
  } else if (canAfford) {
    heroCta.className = 'hero-cta buy';
    heroCta.textContent = t('unlockBtn', { cost: formatNum(selected.cost) });
  } else {
    heroCta.className = 'hero-cta locked';
    heroCta.textContent = t('lockedBtn', { cost: formatNum(selected.cost) });
    heroCta.disabled = true;
  }

  // Render Compact 6-Skin Selector Grid
  skinsGrid.innerHTML = '';
  for (const skin of SKINS) {
    const owned = ownedList.includes(skin.id);
    const equipped = progress.equippedSkin === skin.id;
    const afford = wallet >= skin.cost;

    let tagClass = 'locked';
    let tagText = t('lockedTag');
    if (equipped) { tagClass = 'equipped'; tagText = t('equippedTag'); }
    else if (owned) { tagClass = 'equip'; tagText = t('equipTag'); }
    else if (afford) { tagClass = 'buy'; tagText = t('unlockTag'); }

    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className =
      'skin-tile' +
      (skin.id === selected.id ? ' selected' : '') +
      (equipped ? ' equipped-tile' : '');

    tile.innerHTML = `
      <div class="skin-tile-top ${skin.cost === 0 ? 'free' : ''}">
        <span>${skin.cost === 0 ? t('free') : `★${formatNum(skin.cost)}`}</span>
      </div>
      <div class="skin-tile-svg">${buildSkinSvg(skin.id, skin.defaultColor, `tile_${skin.id}`)}</div>
      <div class="skin-tile-name">${t(`skins.${skin.id}.name`)}</div>
      <span class="skin-tile-tag ${tagClass}">${tagText}</span>
    `;

    tile.addEventListener('click', () => {
      sound.unlock();
      sound.playClick();
      inspectedSkinId = skin.id;
      renderSkinsShop();
    });

    skinsGrid.appendChild(tile);
  }
}

function openSkinsModal(fromStart) {
  sound.unlock();
  sound.playClick();
  skinsOpenedFromStart = fromStart;
  inspectedSkinId = progress.equippedSkin || 'classic';
  renderSkinsShop();
  isMenuActive = true;
  screenSkins.classList.remove('hidden');
}

heroCta.addEventListener('click', () => {
  sound.unlock();
  const selected = SKINS.find((s) => s.id === inspectedSkinId);
  if (!selected) return;
  const ownedList = progress.ownedSkins || ['classic'];
  if (progress.equippedSkin === selected.id) return;

  if (ownedList.includes(selected.id)) {
    progress.equippedSkin = selected.id;
    sound.playClick();
    ytSDK.saveProgress(progress);
    renderSkinsShop();
  } else if ((progress.coins || 0) >= selected.cost) {
    progress.coins -= selected.cost;
    if (!progress.ownedSkins) progress.ownedSkins = ['classic'];
    progress.ownedSkins.push(selected.id);
    progress.equippedSkin = selected.id;
    sound.playUnlock();
    ytSDK.saveProgress(progress);
    updateStartMeta();
    renderSkinsShop();
  }
});

function renderLevelGrid() {
  levelsGrid.innerHTML = '';
  const starsMap = progress.levelStars || {};
  LEVELS.forEach((lvl, idx) => {
    const unlocked = idx <= progress.unlockedLevel;
    const stars = starsMap[idx] || 0;
    const isBoss = Boolean(lvl.isTimeAttack);
    const btn = document.createElement('button');
    btn.className =
      'level-tile' +
      (idx === currentLevelIdx ? ' current' : '') +
      (isBoss ? ' boss' : '');
    btn.disabled = !unlocked;
    if (unlocked) {
      btn.innerHTML = `<span>${isBoss ? '⚡' : ''}${idx + 1}</span><span class="tile-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
    } else {
      btn.innerHTML = `<span>${isBoss ? '⚡' : '🔒'}</span><span class="tile-stars">${idx + 1}</span>`;
    }
    btn.addEventListener('click', () => {
      sound.unlock();
      sound.playClick();
      loadLevel(idx);
    });
    levelsGrid.appendChild(btn);
  });
}

function syncAudioIcons() {
  const on = sound.isAudible();
  iconSoundOn.classList.toggle('hidden', !on);
  iconSoundOff.classList.toggle('hidden', on);
}

document.getElementById('btn-play').addEventListener('click', () => {
  sound.unlock();
  sound.playClick();
  loadLevel(progress.unlockedLevel || 0);
});

document.getElementById('btn-skins').addEventListener('click', () => openSkinsModal(false));
document.getElementById('btn-start-skins').addEventListener('click', () => openSkinsModal(true));
document.getElementById('btn-close-skins').addEventListener('click', () => {
  sound.playClick();
  screenSkins.classList.add('hidden');
  isMenuActive = skinsOpenedFromStart;
});

document.getElementById('btn-levels').addEventListener('click', () => {
  sound.unlock();
  sound.playClick();
  renderLevelGrid();
  isMenuActive = true;
  screenLevels.classList.remove('hidden');
});

document.getElementById('btn-close-levels').addEventListener('click', () => {
  sound.playClick();
  screenLevels.classList.add('hidden');
  isMenuActive = false;
});

document.getElementById('btn-restart-from-menu').addEventListener('click', () => {
  sound.playClick();
  loadLevel(currentLevelIdx);
});

document.getElementById('btn-audio').addEventListener('click', () => {
  sound.unlock();
  sound.setUserEnabled(!sound.enabled);
  syncAudioIcons();
  if (sound.isAudible()) sound.playClick();
});

btnShuffle.addEventListener('click', activateShuffleBooster);
btnRescue.addEventListener('click', activateRescueBooster);

btnNext.addEventListener('click', async () => {
  sound.playClick();
  if (currentLevelIdx >= LEVELS.length - 1) {
    hideAllOverlays();
    topBar.classList.add('hidden');
    boosterBar.classList.add('hidden');
    screenStart.classList.remove('hidden');
    isMenuActive = true;
    return;
  }
  await ytSDK.maybeShowInterstitial(currentLevelIdx);
  loadLevel(currentLevelIdx + 1);
});

btnDoubleScore.addEventListener('click', async () => {
  if (doubledThisWin) return;
  sound.playClick();
  const rewarded = await ytSDK.requestRewardedAd('double-score-reward');
  if (rewarded) {
    doubledThisWin = true;
    progress.totalScore += lastLevelScore;
    progress.coins = (progress.coins || 0) + lastLevelScore;
    lastLevelScore *= 2;
    winScore.textContent = `+${lastLevelScore} (×2!)`;
    btnDoubleScore.disabled = true;
    sound.playUnlock();
    updateStartMeta();
    ytSDK.saveProgress(progress);
    ytSDK.sendScore(progress.totalScore);
  }
});

btnReviveSlot.addEventListener('click', () => {
  const lockedIdx = dockSlots.findIndex((s) => !s.unlocked);
  if (lockedIdx !== -1) unlockDockSlot(lockedIdx);
});

btnReviveTime.addEventListener('click', async () => {
  sound.unlock();
  sound.playClick();
  const rewarded = await ytSDK.requestRewardedAd('revive-extra-time');
  if (!rewarded) return;
  usedHelpThisLevel = true;
  timeRemaining = 30;
  hudTimer.textContent = formatTimer(timeRemaining);
  hudTimer.classList.remove('urgent');
  levelStatus = 'playing';
  isMenuActive = false;
  hideAllOverlays();
  sound.playUnlock();
});

document.getElementById('btn-retry').addEventListener('click', () => {
  sound.playClick();
  loadLevel(currentLevelIdx);
});

btnTutOk.addEventListener('click', () => {
  sound.unlock();
  sound.playClick();
  showNextTutorial();
});

// YouTube Playables Design Requirement: close modals with Esc (NEVER call preventDefault!)
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!screenTutorial.classList.contains('hidden')) {
    showNextTutorial();
  } else if (!screenSkins.classList.contains('hidden')) {
    screenSkins.classList.add('hidden');
    isMenuActive = skinsOpenedFromStart;
  } else if (!screenLevels.classList.contains('hidden')) {
    screenLevels.classList.add('hidden');
    isMenuActive = false;
  }
});

// Simulation Step
function update(dt) {
  if (isPaused || isMenuActive) return;

  // Time-Attack Boss Countdown (Levels 10, 20, 30, 40, 50)
  if (isTimeAttackLevel && levelStatus === 'playing') {
    timeRemaining = Math.max(0, timeRemaining - dt);
    hudTimer.textContent = formatTimer(timeRemaining);
    hudTimer.classList.toggle('urgent', timeRemaining <= 15);
    if (timeRemaining <= 0) {
      handleFail('timeout');
      return;
    }
  }

  // Launch Combo decay
  if (launchComboTimer > 0) {
    launchComboTimer = Math.max(0, launchComboTimer - dt);
    if (launchComboTimer <= 0) {
      launchCombo = 0;
      comboBadge.classList.add('hidden');
    }
  }

  // Floating text popups
  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y -= 32 * dt;
    ft.life -= dt * 1.1;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }

  // Decay ship bump animations & spawn bounce
  for (const s of ships) {
    s.bumpX *= Math.pow(0.001, dt);
    s.bumpY *= Math.pow(0.001, dt);
    if (Math.abs(s.bumpX) < 0.2) s.bumpX = 0;
    if (Math.abs(s.bumpY) < 0.2) s.bumpY = 0;
    if (s.spawnAnim > 0) s.spawnAnim = Math.max(0, s.spawnAnim - dt * 5);
  }

  // Update flying ships
  for (let i = flyingShips.length - 1; i >= 0; i--) {
    const f = flyingShips[i];
    if (f.kind === 'toDock') {
      f.t += dt / f.dur;
      const ease = 1 - Math.pow(1 - Math.min(1, f.t), 3);
      f.x = f.sx + (f.tx - f.sx) * ease;
      f.y = f.sy + (f.ty - f.sy) * ease - Math.sin(ease * Math.PI) * (f.viaRescue ? 45 : 22);
      if (f.t >= 1) {
        f.dockedShip.arrived = true;
        flyingShips.splice(i, 1);
      }
    } else if (f.kind === 'blastOff') {
      f.t += dt;
      f.vy -= 1400 * dt;
      f.y += f.vy * dt;
      if (Math.random() < 0.7) {
        spawnParticles(f.x, f.y + 18, '#ffbe3b', 1, 70);
      }
      if (f.y < -80) flyingShips.splice(i, 1);
    }
  }

  // Boarding astronauts from front of queue into matching docked ships
  boardTimer -= dt;
  if (boardTimer <= 0 && queue.length > 0 && levelStatus === 'playing') {
    const frontColor = queue[0];
    const matchSlot = dockSlots.find(
      (s) =>
        s.ship &&
        s.ship.arrived &&
        !s.ship.launching &&
        s.ship.color === frontColor &&
        s.ship.boarded < s.ship.seats
    );

    if (matchSlot) {
      const sh = matchSlot.ship;
      queue.shift();
      sh.boarded += 1;
      hudRemaining.textContent = String(queue.length);
      sound.playBoardPop(boardCombo++);
      boardTimer = 0.095;

      const gate = QUEUE_PATH[0];
      const slotRect = getSlotRect(sh.slotIdx);
      boardingAstros.push({
        color: frontColor,
        sx: gate.x,
        sy: gate.y,
        tx: slotRect.x + slotRect.w / 2,
        ty: slotRect.y + slotRect.h / 2,
        t: 0,
        dur: 0.14,
        ship: sh,
        triggersBlast: sh.boarded >= sh.seats,
      });
    } else {
      boardCombo = 0;
    }
  }

  // Animate hopping astronauts
  for (let i = boardingAstros.length - 1; i >= 0; i--) {
    const a = boardingAstros[i];
    a.t += dt / a.dur;
    if (a.t >= 1) {
      if (a.triggersBlast) triggerShipBlastOff(a.ship);
      boardingAstros.splice(i, 1);
    }
  }

  // Particles
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= p.decay * dt;
    if (p.life <= 0) particles.splice(i, 1);
  }

  checkWinAndFail(dt);
}

// Drawing Helpers
function rrect(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawAstronautDot(x, y, colorKey, r = 11.5) {
  const pal = PALETTE[colorKey] || PALETTE.cyan;

  // Soft drop shadow
  ctx.fillStyle = 'rgba(4, 8, 22, 0.45)';
  ctx.beginPath();
  ctx.ellipse(x, y + r * 0.82, r * 0.78, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute antennae / ears depending on species!
  if (colorKey === 'green' || colorKey === 'pink') {
    // Twin Martian antennae
    ctx.strokeStyle = pal.fill;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.38, y - r * 0.72);
    ctx.lineTo(x - r * 0.65, y - r * 1.28);
    ctx.moveTo(x + r * 0.38, y - r * 0.72);
    ctx.lineTo(x + r * 0.65, y - r * 1.28);
    ctx.stroke();
    ctx.fillStyle = pal.light;
    ctx.beginPath();
    ctx.arc(x - r * 0.65, y - r * 1.28, 2.5, 0, Math.PI * 2);
    ctx.arc(x + r * 0.65, y - r * 1.28, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (colorKey === 'cyan') {
    // Single top Cyclops antenna
    ctx.strokeStyle = pal.fill;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.85);
    ctx.lineTo(x, y - r * 1.38);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - r * 1.38, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (colorKey === 'red') {
    // Little space-imp pointed ears
    ctx.fillStyle = pal.fill;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.8, y - r * 0.25);
    ctx.lineTo(x - r * 1.18, y - r * 0.9);
    ctx.lineTo(x - r * 0.35, y - r * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + r * 0.8, y - r * 0.25);
    ctx.lineTo(x + r * 1.18, y - r * 0.9);
    ctx.lineTo(x + r * 0.35, y - r * 0.78);
    ctx.closePath();
    ctx.fill();
  }

  // Head / Helmet body
  const hGrad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.38, r * 0.15, x, y, r);
  if (colorKey === 'yellow') {
    // Classic White-Gold Astronaut Helmet
    hGrad.addColorStop(0, '#ffffff');
    hGrad.addColorStop(0.65, '#fef08a');
    hGrad.addColorStop(1, '#ca8a04');
  } else {
    hGrad.addColorStop(0, pal.light);
    hGrad.addColorStop(0.55, pal.fill);
    hGrad.addColorStop(1, pal.dark);
  }
  ctx.fillStyle = hGrad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pal.dark;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Facial features by species
  if (colorKey === 'yellow' || colorKey === 'orange') {
    // Astronaut / Astro-Bot Reflective Visor
    rrect(x - r * 0.68, y - r * 0.42, r * 1.36, r * 0.74, r * 0.35);
    ctx.fillStyle = colorKey === 'yellow' ? '#1e3a8a' : '#0f172a';
    ctx.fill();
    // Visor glint or LED eyes
    if (colorKey === 'yellow') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.beginPath();
      ctx.ellipse(x - r * 0.24, y - r * 0.18, r * 0.24, r * 0.11, -0.3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#38e8ff';
      ctx.beginPath();
      ctx.arc(x - r * 0.26, y - r * 0.05, 2.2, 0, Math.PI * 2);
      ctx.arc(x + r * 0.26, y - r * 0.05, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (colorKey === 'cyan') {
    // Big adorable Cyclops Alien eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y - 1, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y - 1, r * 0.27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x - 1.5, y - 2.6, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (colorKey === 'purple') {
    // 3-Eyed Nebula Alien
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x - r * 0.38, y - 1, 2.4, 0, Math.PI * 2);
    ctx.arc(x, y - 3.6, 2.4, 0, Math.PI * 2);
    ctx.arc(x + r * 0.38, y - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x - r * 0.42, y - 1.7, 0.9, 0, Math.PI * 2);
    ctx.arc(x - 0.5, y - 4.3, 0.9, 0, Math.PI * 2);
    ctx.arc(x + r * 0.34, y - 1.7, 0.9, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Classic 2-eyed cute Alien (green, red, pink)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.32, y - 1, 2.6, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(x + r * 0.32, y - 1, 2.6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x - r * 0.36, y - 2.3, 1.1, 0, Math.PI * 2);
    ctx.arc(x + r * 0.28, y - 2.3, 1.1, 0, Math.PI * 2);
    ctx.fill();
    // Cute little smile
    ctx.strokeStyle = pal.dark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y + r * 0.22, r * 0.24, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
}

function drawQueue(time) {
  // Sleek dark-glass skybridge walkway
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = 'rgba(56, 232, 255, 0.22)';
  ctx.lineWidth = 34;
  ctx.beginPath();
  QUEUE_PATH.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.stroke();

  ctx.strokeStyle = '#111b3b';
  ctx.lineWidth = 28;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(126, 178, 255, 0.18)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 7]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Draw aliens & astronauts from back to front
  const visible = Math.min(queue.length, QUEUE_PATH.length);
  for (let i = visible - 1; i >= 0; i--) {
    const pt = QUEUE_PATH[i];
    const bob = Math.sin(time * 5.2 + i * 0.65) * 1.5;
    drawAstronautDot(pt.x, pt.y + bob, queue[i], i === 0 ? 13 : 11);
  }
}

function drawVectorPadlock(cx, cy) {
  ctx.strokeStyle = '#ffd147';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy - 6, 5, Math.PI, 0);
  ctx.stroke();

  rrect(cx - 7.5, cy - 6, 15, 12, 3.5);
  ctx.fillStyle = '#ffd147';
  ctx.fill();

  ctx.fillStyle = '#1f0d00';
  ctx.beginPath();
  ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
  ctx.fill();
}

function drawDockingBays() {
  rrect(6, DOCK_Y, VW - 12, DOCK_H, 12);
  ctx.fillStyle = '#131C2B';
  ctx.fill();
  ctx.strokeStyle = '#414754';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  for (let i = 0; i < dockSlots.length; i++) {
    const slot = dockSlots[i];
    const r = getSlotRect(i);

    rrect(r.x, r.y, r.w, r.h, 8);
    ctx.fillStyle = slot.unlocked ? '#060E1D' : '#17202F';
    ctx.fill();
    ctx.strokeStyle = slot.unlocked ? 'rgba(173, 198, 255, 0.35)' : 'rgba(255, 190, 11, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!slot.unlocked) {
      drawVectorPadlock(r.x + r.w / 2, r.y + r.h * 0.33);

      // Compact gold AD badge (per Stitch critique: clear gold hierarchy & extra tap breathing room)
      rrect(r.x + 5, r.y + r.h * 0.57, r.w - 10, 16, 5);
      ctx.fillStyle = '#FFBE0B';
      ctx.fill();

      ctx.fillStyle = '#261900';
      ctx.font = '900 8.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▶ AD', r.x + r.w / 2, r.y + r.h * 0.57 + 8.5);
      continue;
    }

    if (slot.ship && slot.ship.arrived) {
      drawDockedShip(r, slot.ship);
    }
  }
}

function drawDockedShip(r, sh) {
  const pal = PALETTE[sh.color];
  const pad = 4;
  const x = r.x + pad;
  const y = r.y + pad;
  const w = r.w - pad * 2;
  const h = r.h - pad * 2;

  rrect(x, y + 2, w, h, 10);
  ctx.fillStyle = pal.dark;
  ctx.fill();

  rrect(x, y, w, h - 2, 10);
  ctx.fillStyle = pal.fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Porthole seats showing tiny boarded alien/astro heads!
  const colsP = 2;
  const rowsP = Math.ceil(sh.seats / 2);
  const startY = y + 11;
  const gapX = (w - 14) / colsP;
  const gapY = (h - 18) / rowsP;

  for (let k = 0; k < sh.seats; k++) {
    const pc = k % colsP;
    const pr = Math.floor(k / colsP);
    const px = x + 11 + pc * gapX;
    const py = startY + pr * gapY + 5;
    const filled = k < sh.boarded;

    ctx.fillStyle = filled ? '#0f172a' : 'rgba(9, 15, 36, 0.42)';
    ctx.beginPath();
    ctx.arc(px, py, 5.2, 0, Math.PI * 2);
    ctx.fill();

    if (filled) {
      // Cute glowing eyes peeking out of the ship porthole!
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(px - 1.7, py, 1.3, 0, Math.PI * 2);
      ctx.arc(px + 1.7, py, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * Render the Stitch-designed SVG Starship sprite directly onto Canvas
 * (rotated to match ship direction, tinted in the ship's gameplay color!)
 */
function drawSpaceshipVector(lenPx, widthPx, pal, isMystery, isReady, time, colorKey = 'cyan') {
  const hw = lenPx / 2;
  const hh = widthPx / 2;

  // Sleek translucent base pad so the ship's exact 2-cell or 3-cell footprint is super clear
  rrect(-hw, -hh + 3, lenPx, widthPx - 2, 13);
  ctx.fillStyle = 'rgba(4, 8, 22, 0.48)';
  ctx.fill();

  rrect(-hw, -hh, lenPx, widthPx - 3, 13);
  ctx.fillStyle = isMystery ? '#334155' : 'rgba(13, 22, 48, 0.78)';
  ctx.fill();
  ctx.strokeStyle = isMystery ? '#64748b' : isReady ? pal.light : pal.fill;
  ctx.lineWidth = isReady ? 2.2 : 1.6;
  ctx.stroke();

  if (!isMystery) {
    const skinId = progress.equippedSkin || 'classic';
    const sprite = getSkinSprite(skinId, colorKey);
    if (sprite.complete && sprite.naturalWidth > 0) {
      // Stitch SVGs face UP; rotate +90deg so they face +X in local ship space
      ctx.save();
      ctx.rotate(Math.PI / 2);
      const drawW = widthPx * 0.96;
      const drawH = lenPx * 0.96;
      ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    } else {
      // Instant fallback while data-URI image decodes on first frame
      rrect(-hw + 3, -hh + 3, lenPx - 6, widthPx - 9, 10);
      ctx.fillStyle = pal.fill;
      ctx.fill();
    }

    // High-contrast directional chevron badge so exit direction is always instant to read
    ctx.strokeStyle = 'rgba(6, 12, 28, 0.72)';
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 0); ctx.lineTo(4, 0);
    ctx.moveTo(-2, -6); ctx.lineTo(5, 0); ctx.lineTo(-2, 6);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10, 0); ctx.lineTo(4, 0);
    ctx.moveTo(-2, -6); ctx.lineTo(5, 0); ctx.lineTo(-2, 6);
    ctx.stroke();
  }
}

function drawHangarShip(s, time) {
  const r = getShipRect(s);
  const scaleBounce = s.spawnAnim > 0 ? 1 - s.spawnAnim * 0.35 : 1;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  const horiz = s.dir === 'L' || s.dir === 'R';
  const lenPx = horiz ? r.w : r.h;
  const widthPx = horiz ? r.h : r.w;
  const angle =
    s.dir === 'R' ? 0 : s.dir === 'D' ? Math.PI / 2 : s.dir === 'L' ? Math.PI : -Math.PI / 2;

  const pal = s.mystery
    ? { fill: '#475569', dark: '#1e293b', light: '#94a3b8' }
    : PALETTE[s.color];
  const isReady = !s.ice && !rescueMode && canShipExit(s);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scaleBounce, scaleBounce);

  ctx.save();
  ctx.rotate(angle);
  drawSpaceshipVector(lenPx, widthPx, pal, s.mystery, isReady, time, s.color);
  ctx.restore();

  if (rescueMode) {
    rrect(-r.w / 2 - 2, -r.h / 2 - 2, r.w + 4, r.h + 4, 15);
    ctx.strokeStyle = '#34f5a8';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }

  if (s.mystery) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 0);
  }

  if (s.keyId) {
    // Golden Switch Key badge on ship
    rrect(-16, -r.h / 2 + 2, 32, 16, 8);
    ctx.fillStyle = '#FFBE0B';
    ctx.fill();
    ctx.strokeStyle = '#261900';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#261900';
    ctx.font = '900 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🔑${s.keyId}`, 0, -r.h / 2 + 10.5);
  }

  if (s.ice && s.ice > 0) {
    rrect(-r.w / 2 - 2, -r.h / 2 - 2, r.w + 4, r.h + 4, 15);
    ctx.fillStyle = 'rgba(125, 232, 255, 0.45)';
    ctx.fill();
    ctx.strokeStyle = '#e0faff';
    ctx.lineWidth = 2;
    ctx.stroke();

    rrect(-19, -11, 38, 22, 11);
    ctx.fillStyle = 'rgba(9, 21, 48, 0.86)';
    ctx.fill();
    ctx.strokeStyle = '#a5f3fc';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`❄ ${s.ice}`, 0, 1);
  }

  ctx.restore();
}

function drawGates(time) {
  for (const g of gates) {
    if (!g.active) continue;
    const x = HANGAR_X + g.c * cellSize + 4;
    const y = HANGAR_Y + g.r * cellSize + 4;
    const w = cellSize - 8;
    const h = cellSize - 8;
    const pulse = 0.55 + 0.3 * Math.sin(time * 8 + g.keyId);

    rrect(x, y, w, h, 10);
    ctx.fillStyle = `rgba(255, 82, 119, ${(pulse * 0.35).toFixed(2)})`;
    ctx.fill();
    ctx.strokeStyle = '#FF5277';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Diagonal laser barrier bars
    ctx.strokeStyle = 'rgba(255, 190, 11, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + 8, y + h - 8); ctx.lineTo(x + w - 8, y + 8);
    ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + w - 8, y + h - 8);
    ctx.stroke();

    // Key number pill
    rrect(x + w / 2 - 14, y + h / 2 - 10, 28, 20, 8);
    ctx.fillStyle = '#261900';
    ctx.fill();
    ctx.strokeStyle = '#FFBE0B';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFBE0B';
    ctx.font = '900 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⚡${g.keyId}`, x + w / 2, y + h / 2 + 0.5);
  }
}

function drawTunnels() {
  for (const t of tunnels) {
    const x = HANGAR_X + t.c * cellSize + 3;
    const y = HANGAR_Y + t.r * cellSize + 3;
    const w = cellSize - 6;
    const h = cellSize - 6;

    rrect(x, y, w, h, 14);
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#7ceeff';
    ctx.lineWidth = 2;
    ctx.stroke();

    rrect(x + 8, y + h - 13, w - 16, 9, 4);
    ctx.fillStyle = '#081028';
    ctx.fill();

    ctx.font = '900 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(t.ships.length), x + w / 2, y + h * 0.42);
  }
}

function drawHangar(time) {
  // Stitch Cosmic Hangar platform (#131C2B + technical grid hairlines + 4 corner target brackets)
  rrect(HANGAR_X - 8, HANGAR_Y - 8, HANGAR_SIZE + 16, HANGAR_SIZE + 16, 14);
  ctx.fillStyle = '#131C2B';
  ctx.fill();
  ctx.strokeStyle = 'rgba(173, 198, 255, 0.32)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Inner technical grid hairlines
  ctx.strokeStyle = 'rgba(173, 198, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = HANGAR_X; gx <= HANGAR_X + HANGAR_SIZE; gx += 20) {
    ctx.moveTo(gx, HANGAR_Y);
    ctx.lineTo(gx, HANGAR_Y + HANGAR_SIZE);
  }
  for (let gy = HANGAR_Y; gy <= HANGAR_Y + HANGAR_SIZE; gy += 20) {
    ctx.moveTo(HANGAR_X, gy);
    ctx.lineTo(HANGAR_X + HANGAR_SIZE, gy);
  }
  ctx.stroke();

  // Recessed landing pad tiles
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = HANGAR_X + c * cellSize + 4;
      const ty = HANGAR_Y + r * cellSize + 4;
      rrect(tx, ty, cellSize - 8, cellSize - 8, 8);
      ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(34, 42, 58, 0.62)' : 'rgba(23, 32, 47, 0.62)';
      ctx.fill();
    }
  }

  // 4 Precision Hangar corner brackets
  ctx.strokeStyle = 'rgba(173, 198, 255, 0.55)';
  ctx.lineWidth = 2;
  const b = 10;
  const x0 = HANGAR_X - 3, y0 = HANGAR_Y - 3;
  const x1 = HANGAR_X + HANGAR_SIZE + 3, y1 = HANGAR_Y + HANGAR_SIZE + 3;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + b); ctx.lineTo(x0, y0); ctx.lineTo(x0 + b, y0);
  ctx.moveTo(x1 - b, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + b);
  ctx.moveTo(x0, y1 - b); ctx.lineTo(x0, y1); ctx.lineTo(x0 + b, y1);
  ctx.moveTo(x1 - b, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - b);
  ctx.stroke();

  for (const s of ships) drawHangarShip(s, time);
  drawGates(time);
  drawTunnels();
}

function drawFlyingAndBoarding() {
  for (const f of flyingShips) {
    const colorKey = f.kind === 'toDock' ? f.dockedShip.color : f.color;
    const pal = PALETTE[colorKey];
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(-Math.PI / 2);
    drawSpaceshipVector(48, 36, pal, false, true, performance.now() * 0.001, colorKey);
    ctx.restore();
  }

  for (const a of boardingAstros) {
    const t = Math.min(1, a.t);
    const x = a.sx + (a.tx - a.sx) * t;
    const y = a.sy + (a.ty - a.sy) * t - Math.sin(t * Math.PI) * 24;
    drawAstronautDot(x, y, a.color, 11);
  }

  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating combo & gate-open popups
  for (const ft of floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life);
    ctx.font = '900 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#060E1D';
    ctx.fillText(ft.text, ft.x, ft.y + 1.5);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;
}

// Main Loop
let lastTime = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  const time = now * 0.001;

  update(dt);

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);

  ctx.translate(offsetX, offsetY);
  ctx.scale(scale, scale);

  // Subtle starfield
  for (const st of bgStars) {
    const a = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(time * 2 + st.p));
    ctx.fillStyle = `rgba(220, 240, 255, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
    ctx.fill();
  }

  drawQueue(time);
  drawDockingBays();
  drawHangar(time);
  drawFlyingAndBoarding();

  ctx.restore();
  requestAnimationFrame(frame);
}

// Boot Sequence
async function init() {
  resize();
  window.addEventListener('resize', resize);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resize).observe(canvas.parentElement);
  }

  sound.setSystemEnabled(ytSDK.isAudioEnabled());
  syncAudioIcons();

  ytSDK.onAudioChange((enabled) => {
    sound.setSystemEnabled(enabled);
    syncAudioIcons();
  });

  ytSDK.onPause(() => {
    isPaused = true;
  });

  ytSDK.onResume(() => {
    isPaused = false;
    lastTime = performance.now();
  });

  loadLevel(0);
  isMenuActive = true;
  topBar.classList.add('hidden');
  boosterBar.classList.add('hidden');
  screenStart.classList.remove('hidden');

  requestAnimationFrame((t) => {
    frame(t);
    ytSDK.signalFirstFrameReady();
  });

  // Initialize locale strictly via YouTube Playables SDK (supports EN + ES, defaults to EN)
  const ytLang = await ytSDK.getLanguage();
  setLocale(ytLang);
  applyStaticI18n();

  const loaded = await ytSDK.loadProgress();
  progress = {
    unlockedLevel: loaded.unlockedLevel || 0,
    totalScore: loaded.totalScore || 0,
    coins: typeof loaded.coins === 'number' ? loaded.coins : (loaded.totalScore || 0),
    levelStars: loaded.levelStars || {},
    seenTutorials: loaded.seenTutorials || {},
    ownedSkins: Array.isArray(loaded.ownedSkins) && loaded.ownedSkins.length > 0 ? loaded.ownedSkins : ['classic'],
    equippedSkin: loaded.equippedSkin || 'classic',
  };
  updateStartMeta();
  ytSDK.signalGameReady();
}

init();
