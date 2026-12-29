import { LEVELS, DEFAULT_LEVEL_ID, clonePieces } from './levels.js';
import {
  BOARD_COLS,
  BOARD_ROWS,
  buildGrid,
  canPlace,
  getReachableDestinations,
  isSolved,
  solveBoard,
} from './solver.js';

const STORAGE_BEST_KEY = 'khun-phaen-best-v1';
const STORAGE_SOUND_KEY = 'khun-phaen-sound-v1';

// DOM references
const boardEl = document.getElementById('board');
const boardGridEl = document.getElementById('board-grid');
const boardHintsEl = document.getElementById('board-hints');
const boardPiecesEl = document.getElementById('board-pieces');
const exitGateEl = document.getElementById('exit-gate');
const levelStripEl = document.getElementById('level-strip');

const statMovesEl = document.getElementById('stat-moves');
const statParEl = document.getElementById('stat-par');
const statBestEl = document.getElementById('stat-best');
const statTimeEl = document.getElementById('stat-time');
const statusBannerEl = document.getElementById('status-banner');

const levelDiffEl = document.getElementById('level-difficulty');
const levelTitleEl = document.getElementById('level-title');
const levelSubEl = document.getElementById('level-subtitle');

const btnUndo = document.getElementById('btn-undo');
const btnReset = document.getElementById('btn-reset');
const btnHint = document.getElementById('btn-hint');
const btnSolve = document.getElementById('btn-solve');
const btnSolveLabel = document.getElementById('btn-solve-label');
const btnSound = document.getElementById('btn-sound');
const btnStory = document.getElementById('btn-story');
const solveSpeedSelect = document.getElementById('solve-speed');

const storyModal = document.getElementById('story-modal');
const victoryModal = document.getElementById('victory-modal');
const victoryStarsEl = document.getElementById('victory-stars');
const victoryKickerEl = document.getElementById('victory-kicker');
const victoryMsgEl = document.getElementById('victory-message');
const vMovesEl = document.getElementById('v-moves');
const vParEl = document.getElementById('v-par');
const vTimeEl = document.getElementById('v-time');
const btnVictoryReplay = document.getElementById('btn-victory-replay');
const btnVictoryNext = document.getElementById('btn-victory-next');

// State
let currentLevel = LEVELS.find((l) => l.id === DEFAULT_LEVEL_ID) || LEVELS[0];
let pieces = [];
let pieceEls = new Map();
let moveCount = 0;
let history = [];
let lastMoveGroup = null; // { pieceId, originX, originY } for Klotski single-piece move merging
let selectedPieceId = null;
let activeHint = null; // { pieceId, toX, toY, path, remaining }
let hasWon = false;
let usedAssist = false;

let timerInterval = null;
let elapsedSeconds = 0;
let timerStarted = false;

let autoSolveTimer = null;
let isAutoSolving = false;

let soundEnabled = loadSoundPref();
let audioCtx = null;
let bestScores = loadBestScores();

// Dragging state
let drag = null;

// --- Sound Synthesis (gentle wooden block clack) ---
function loadSoundPref() {
  try {
    const val = localStorage.getItem(STORAGE_SOUND_KEY);
    return val === null ? true : val === '1';
  } catch {
    return true;
  }
}

function saveSoundPref(val) {
  try {
    localStorage.setItem(STORAGE_SOUND_KEY, val ? '1' : '0');
  } catch {
    // ignore
  }
}

function ensureAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playWoodClack(isHero = false) {
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  const baseFreq = isHero ? 155 : 220 + Math.random() * 35;
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.45, now + 0.065);

  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.075);
}

function playVictoryChime() {
  const ctx = ensureAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const start = now + idx * 0.09;
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.58);
  });
}

// --- Persistence ---
function loadBestScores() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_BEST_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveBestScore(levelId, moves) {
  const prev = bestScores[levelId];
  if (prev === undefined || moves < prev) {
    bestScores[levelId] = moves;
    try {
      localStorage.setItem(STORAGE_BEST_KEY, JSON.stringify(bestScores));
    } catch {
      // ignore
    }
    return true;
  }
  return false;
}

// --- Board Geometry Helpers ---
function getCellSize() {
  const innerW = boardPiecesEl.clientWidth;
  return innerW / BOARD_COLS;
}

function formatTime(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function setStatus(html) {
  statusBannerEl.innerHTML = html;
}

// --- Timer ---
function startTimerIfNeeded() {
  if (timerStarted || hasWon) return;
  timerStarted = true;
  timerInterval = setInterval(() => {
    elapsedSeconds += 1;
    statTimeEl.textContent = formatTime(elapsedSeconds);
  }, 1000);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

function resetTimer() {
  stopTimer();
  elapsedSeconds = 0;
  timerStarted = false;
  statTimeEl.textContent = '0:00';
}

// --- Static Grid & Level Strip ---
function renderBoardGrid() {
  boardGridEl.innerHTML = '';
  for (let y = 0; y < BOARD_ROWS; y++) {
    for (let x = 0; x < BOARD_COLS; x++) {
      const cell = document.createElement('div');
      cell.className = 'grid-cell';
      if (y >= 3 && (x === 1 || x === 2)) {
        cell.classList.add('exit-zone');
      }
      boardGridEl.appendChild(cell);
    }
  }
}

function renderLevelStrip() {
  levelStripEl.innerHTML = '';
  for (const level of LEVELS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'level-pill' + (level.id === currentLevel.id ? ' active' : '');
    btn.setAttribute('aria-selected', String(level.id === currentLevel.id));
    btn.dataset.levelId = level.id;

    if (bestScores[level.id] !== undefined) {
      const dot = document.createElement('span');
      dot.className = 'solved-dot';
      dot.title = `Best: ${bestScores[level.id]} moves`;
      btn.appendChild(dot);
    }

    const label = document.createElement('span');
    label.textContent = level.name;
    btn.appendChild(label);

    btn.addEventListener('click', () => {
      if (level.id !== currentLevel.id) {
        loadLevel(level);
      }
    });
    levelStripEl.appendChild(btn);
  }
}

// --- Piece Rendering ---
function createPieceElement(piece) {
  const el = document.createElement('div');
  el.className = 'piece';
  el.dataset.id = piece.id;
  el.dataset.type = piece.type;
  el.setAttribute(
    'aria-label',
    piece.type === 'K' ? 'Khun Phaen 2 by 2 block' : `Guard block ${piece.id}`
  );

  const body = document.createElement('div');
  body.className = 'piece-body';

  if (piece.type === 'K') {
    body.innerHTML = `
      <svg class="hero-emblem" viewBox="0 0 80 80" fill="none" aria-hidden="true">
        <circle cx="40" cy="40" r="32" stroke="#f6d992" stroke-width="2" stroke-opacity="0.65" />
        <path d="M40 12L48.5 29.5L66 38L48.5 46.5L40 64L31.5 46.5L14 38L31.5 29.5L40 12Z" fill="#f3cd7a" fill-opacity="0.92" />
        <path d="M40 21L45 33L57 38L45 43L40 55L35 43L23 38L35 33L40 21Z" fill="#8b1818" />
        <circle cx="40" cy="38" r="5.5" fill="#fae2a2" />
      </svg>
      <span class="hero-caption">Khun Phaen</span>
    `;
  } else {
    const ornament = document.createElement('div');
    ornament.className = 'piece-ornament';
    body.appendChild(ornament);
  }

  el.appendChild(body);
  el.addEventListener('pointerdown', (e) => onPiecePointerDown(e, piece.id));
  return el;
}

function positionPieceElement(el, piece, offsetX = 0, offsetY = 0) {
  const cell = getCellSize();
  el.style.width = `${piece.w * cell}px`;
  el.style.height = `${piece.h * cell}px`;
  el.style.transform = `translate3d(${piece.x * cell + offsetX}px, ${piece.y * cell + offsetY}px, 0)`;
}

function renderPieces() {
  for (const piece of pieces) {
    const el = pieceEls.get(piece.id);
    if (!el) continue;
    el.classList.toggle('selected', piece.id === selectedPieceId);
    el.classList.toggle('hinted', Boolean(activeHint && activeHint.pieceId === piece.id));

    // Manage hint arrow inside piece
    const oldArrow = el.querySelector('.piece-hint-arrow');
    if (oldArrow) oldArrow.remove();

    if (activeHint && activeHint.pieceId === piece.id && activeHint.path.length > 0) {
      const firstStep = activeHint.path[0];
      const dx = firstStep.x - piece.x;
      const dy = firstStep.y - piece.y;
      const angle = Math.atan2(dy, dx) * (180 / Math.PI);
      const arrowWrap = document.createElement('div');
      arrowWrap.className = 'piece-hint-arrow';
      arrowWrap.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(${angle}deg)">
          <line x1="5" y1="12" x2="19" y2="12"></line>
          <polyline points="12 5 19 12 12 19"></polyline>
        </svg>
      `;
      el.appendChild(arrowWrap);
    }

    if (!drag || drag.pieceId !== piece.id) {
      positionPieceElement(el, piece);
    }
  }

  renderHintsOverlay();
}

function renderHintsOverlay() {
  boardHintsEl.innerHTML = '';
  const cell = getCellSize();

  if (activeHint) {
    const piece = pieces.find((p) => p.id === activeHint.pieceId);
    if (piece) {
      const ghost = document.createElement('div');
      ghost.className = 'hint-dest-ghost';
      ghost.style.width = `${piece.w * cell - 6}px`;
      ghost.style.height = `${piece.h * cell - 6}px`;
      ghost.style.left = `${activeHint.toX * cell + 3}px`;
      ghost.style.top = `${activeHint.toY * cell + 3}px`;
      boardHintsEl.appendChild(ghost);
    }
  }

  if (selectedPieceId && !hasWon && !isAutoSolving) {
    const idx = pieces.findIndex((p) => p.id === selectedPieceId);
    if (idx !== -1) {
      const piece = pieces[idx];
      const dests = getReachableDestinations(pieces, idx);
      for (const dest of dests) {
        const target = document.createElement('div');
        target.className = 'dest-target';
        target.style.width = `${piece.w * cell - 8}px`;
        target.style.height = `${piece.h * cell - 8}px`;
        target.style.left = `${dest.x * cell + 4}px`;
        target.style.top = `${dest.y * cell + 4}px`;
        target.title = 'Move selected block here';
        target.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          commitMove(piece.id, dest.x, dest.y);
        });
        boardHintsEl.appendChild(target);
      }
    }
  }
}

// --- Level Loading & Stats ---
function updateStatsUI() {
  statMovesEl.textContent = String(moveCount);
  statParEl.textContent = String(currentLevel.par);
  const best = bestScores[currentLevel.id];
  statBestEl.textContent = best !== undefined ? String(best) : '—';
  btnUndo.disabled = history.length === 0 || isAutoSolving || hasWon;
}

function loadLevel(level) {
  stopAutoSolve();
  hideModal(victoryModal);

  currentLevel = level;
  pieces = clonePieces(level.pieces);
  moveCount = 0;
  history = [];
  lastMoveGroup = null;
  selectedPieceId = null;
  activeHint = null;
  hasWon = false;
  usedAssist = false;

  resetTimer();
  exitGateEl.classList.remove('ready');

  levelDiffEl.textContent = level.difficulty;
  levelTitleEl.textContent = level.name;
  levelSubEl.textContent = level.subtitle;

  boardPiecesEl.innerHTML = '';
  pieceEls.clear();
  for (const piece of pieces) {
    const el = createPieceElement(piece);
    pieceEls.set(piece.id, el);
    boardPiecesEl.appendChild(el);
  }

  renderLevelStrip();
  renderPieces();
  updateStatsUI();
  setStatus(
    `Guide <strong>Khun Phaen</strong> out through the bottom gate. Optimal par: <strong>${level.par} moves</strong>.`
  );
}

// --- Core Move Logic ---
function commitMove(pieceId, toX, toY, { fromAutoSolve = false } = {}) {
  const idx = pieces.findIndex((p) => p.id === pieceId);
  if (idx === -1) return false;

  const piece = pieces[idx];
  if (piece.x === toX && piece.y === toY) return false;

  const dests = getReachableDestinations(pieces, idx);
  const valid = dests.find((d) => d.x === toX && d.y === toY);
  if (!valid) return false;

  if (!fromAutoSolve) {
    startTimerIfNeeded();
  }

  const prevX = piece.x;
  const prevY = piece.y;
  const prevMoveCount = moveCount;
  const prevLastGroup = lastMoveGroup ? { ...lastMoveGroup } : null;

  piece.x = toX;
  piece.y = toY;

  // Klotski standard move counting: consecutive slides of the same piece count as 1 move
  if (lastMoveGroup && lastMoveGroup.pieceId === pieceId) {
    if (toX === lastMoveGroup.originX && toY === lastMoveGroup.originY) {
      // Returned to start of this piece's move group
      moveCount = Math.max(0, moveCount - 1);
      lastMoveGroup = null;
    }
  } else {
    moveCount += 1;
    lastMoveGroup = { pieceId, originX: prevX, originY: prevY };
  }

  history.push({
    pieceId,
    fromX: prevX,
    fromY: prevY,
    toX,
    toY,
    prevMoveCount,
    prevLastGroup,
  });

  activeHint = null;
  playWoodClack(piece.type === 'K');
  renderPieces();
  updateStatsUI();

  if (isSolved(pieces)) {
    handleVictory();
  }

  return true;
}

function undoMove() {
  if (history.length === 0 || isAutoSolving || hasWon) return;
  const last = history.pop();
  const piece = pieces.find((p) => p.id === last.pieceId);
  if (!piece) return;

  piece.x = last.fromX;
  piece.y = last.fromY;
  moveCount = last.prevMoveCount;
  lastMoveGroup = last.prevLastGroup;
  activeHint = null;

  playWoodClack(piece.type === 'K');
  renderPieces();
  updateStatsUI();
  setStatus('Undid last move.');
}

// --- Victory Sequence ---
function handleVictory() {
  hasWon = true;
  stopAutoSolve();
  stopTimer();
  selectedPieceId = null;
  activeHint = null;
  exitGateEl.classList.add('ready');

  const hero = pieces.find((p) => p.type === 'K');
  const heroEl = hero ? pieceEls.get(hero.id) : null;

  if (heroEl && hero) {
    const cell = getCellSize();
    heroEl.classList.add('escaping');
    requestAnimationFrame(() => {
      heroEl.style.transform = `translate3d(${hero.x * cell}px, ${(BOARD_ROWS + 0.15) * cell}px, 0)`;
    });
  }

  playVictoryChime();

  let isNewBest = false;
  if (!usedAssist) {
    isNewBest = saveBestScore(currentLevel.id, moveCount);
  }
  renderLevelStrip();
  updateStatsUI();

  const ratio = moveCount / currentLevel.par;
  let stars = 1;
  if (!usedAssist && ratio <= 1.15) stars = 3;
  else if (!usedAssist && ratio <= 1.5) stars = 2;

  victoryStarsEl.innerHTML = [1, 2, 3]
    .map((n) => `<span class="${n <= stars ? 'star-on' : 'star-off'}">&#9733;</span>`)
    .join('');

  if (usedAssist) {
    victoryKickerEl.textContent = 'Escape Demonstrated';
    victoryMsgEl.textContent =
      'Khun Phaen escaped with solver assistance. Try resetting to earn a personal best on your own!';
  } else if (moveCount === currentLevel.par) {
    victoryKickerEl.textContent = 'Perfect Optimal Escape!';
    victoryMsgEl.textContent = isNewBest
      ? 'Flawless! You matched the mathematically shortest solution and set a new personal best.'
      : 'Flawless! You matched the mathematically shortest solution.';
  } else {
    victoryKickerEl.textContent = isNewBest ? 'New Personal Best!' : 'Freedom Achieved';
    victoryMsgEl.textContent = `You guided Khun Phaen to freedom in ${moveCount} moves (optimal par is ${currentLevel.par}).`;
  }

  vMovesEl.textContent = String(moveCount);
  vParEl.textContent = String(currentLevel.par);
  vTimeEl.textContent = formatTime(elapsedSeconds);

  const curIdx = LEVELS.findIndex((l) => l.id === currentLevel.id);
  const hasNext = curIdx < LEVELS.length - 1;
  btnVictoryNext.textContent = hasNext ? 'Next Puzzle' : 'Play Classic';

  setStatus(`<strong>Khun Phaen escaped</strong> in ${moveCount} moves!`);

  setTimeout(() => {
    showModal(victoryModal);
  }, 620);
}

// --- Smooth Pointer Dragging (with 2-cell & corner corridor support) ---
function onPiecePointerDown(e, pieceId) {
  if (hasWon || isAutoSolving) return;
  if (e.button !== undefined && e.button !== 0) return;

  e.preventDefault();
  boardEl.focus({ preventScroll: true });

  const idx = pieces.findIndex((p) => p.id === pieceId);
  if (idx === -1) return;

  const piece = pieces[idx];
  const el = pieceEls.get(pieceId);
  const cell = getCellSize();
  const grid = buildGrid(pieces);
  const dests = getReachableDestinations(pieces, idx, grid);

  el.setPointerCapture(e.pointerId);
  el.classList.add('dragging');

  // Precompute all reachable cells including start cell for live corridor clamping
  const allowedNodes = [{ x: piece.x, y: piece.y }, ...dests.map((d) => ({ x: d.x, y: d.y }))];

  drag = {
    pointerId: e.pointerId,
    pieceId,
    pieceIdx: idx,
    el,
    cell,
    grid,
    dests,
    allowedNodes,
    startClientX: e.clientX,
    startClientY: e.clientY,
    startX: piece.x,
    startY: piece.y,
    liveX: piece.x,
    liveY: piece.y,
    movedEnough: false,
  };

  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerUp);
}

function clampToCorridor(desiredX, desiredY, allowedNodes) {
  // Project continuous (desiredX, desiredY) onto the union of unit segments connecting adjacent allowed nodes
  let bestX = allowedNodes[0].x;
  let bestY = allowedNodes[0].y;
  let bestDistSq = Infinity;

  // Check every node first
  for (let i = 0; i < allowedNodes.length; i++) {
    const n = allowedNodes[i];
    const dx = desiredX - n.x;
    const dy = desiredY - n.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestX = n.x;
      bestY = n.y;
    }
  }

  // Check every orthogonal unit edge between allowed nodes
  for (let i = 0; i < allowedNodes.length; i++) {
    const a = allowedNodes[i];
    for (let j = i + 1; j < allowedNodes.length; j++) {
      const b = allowedNodes[j];
      const manhattan = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
      if (manhattan !== 1) continue;

      let px = a.x;
      let py = a.y;
      if (a.x === b.x) {
        const minY = Math.min(a.y, b.y);
        const maxY = Math.max(a.y, b.y);
        py = Math.max(minY, Math.min(maxY, desiredY));
      } else {
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        px = Math.max(minX, Math.min(maxX, desiredX));
      }
      const dx = desiredX - px;
      const dy = desiredY - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestX = px;
        bestY = py;
      }
    }
  }

  return { x: bestX, y: bestY };
}

function onWindowPointerMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;

  const dxPx = e.clientX - drag.startClientX;
  const dyPx = e.clientY - drag.startClientY;
  if (Math.hypot(dxPx, dyPx) > 7) {
    drag.movedEnough = true;
  }

  const desiredX = drag.startX + dxPx / drag.cell;
  const desiredY = drag.startY + dyPx / drag.cell;
  const clamped = clampToCorridor(desiredX, desiredY, drag.allowedNodes);

  drag.liveX = clamped.x;
  drag.liveY = clamped.y;

  const piece = pieces[drag.pieceIdx];
  drag.el.style.transform = `translate3d(${clamped.x * drag.cell}px, ${clamped.y * drag.cell}px, 0)`;

  // Highlight exit gate when Khun Phaen gets close to (1,3)
  if (piece.type === 'K') {
    const nearExit = Math.abs(clamped.x - 1) < 0.35 && clamped.y > 2.65;
    exitGateEl.classList.toggle('ready', nearExit);
  }
}

function onWindowPointerUp(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;

  const state = drag;
  drag = null;

  window.removeEventListener('pointermove', onWindowPointerMove);
  window.removeEventListener('pointerup', onWindowPointerUp);
  window.removeEventListener('pointercancel', onWindowPointerUp);

  state.el.classList.remove('dragging');
  if (state.el.hasPointerCapture(state.pointerId)) {
    state.el.releasePointerCapture(state.pointerId);
  }

  if (state.movedEnough) {
    // Snap to closest reachable node (favoring movement away from start if moved > 0.28 cells)
    let chosen = { x: state.startX, y: state.startY };
    const distFromStart = Math.hypot(state.liveX - state.startX, state.liveY - state.startY);

    if (distFromStart >= 0.28 && state.dests.length > 0) {
      let bestDist = Infinity;
      for (const node of state.allowedNodes) {
        // Skip start if user clearly dragged past 0.28 cells into a single-step destination
        const d = Math.hypot(state.liveX - node.x, state.liveY - node.y);
        if (node.x === state.startX && node.y === state.startY && distFromStart >= 0.32) {
          continue;
        }
        if (d < bestDist) {
          bestDist = d;
          chosen = node;
        }
      }
    }

    selectedPieceId = state.pieceId;
    if (chosen.x !== state.startX || chosen.y !== state.startY) {
      commitMove(state.pieceId, chosen.x, chosen.y);
    } else {
      exitGateEl.classList.remove('ready');
      renderPieces();
    }
  } else {
    // Quick tap / click behavior:
    // If there is only 1 reachable destination (or 1 immediate 1-step direction), auto-slide smoothly!
    const oneStepDests = state.dests.filter((d) => d.path.length === 1);
    if (state.dests.length === 1) {
      selectedPieceId = state.pieceId;
      commitMove(state.pieceId, state.dests[0].x, state.dests[0].y);
    } else if (oneStepDests.length === 1) {
      // e.g. straight 2-cell corridor: tapping moves 1 step, or select to choose 2 steps
      selectedPieceId = state.pieceId;
      commitMove(state.pieceId, oneStepDests[0].x, oneStepDests[0].y);
    } else {
      // Toggle selection so user can tap a highlighted target cell or use arrow keys
      selectedPieceId = selectedPieceId === state.pieceId ? null : state.pieceId;
      renderPieces();
      if (selectedPieceId && state.dests.length > 0) {
        setStatus('Tap a highlighted destination or use arrow keys to slide the selected block.');
      } else if (selectedPieceId && state.dests.length === 0) {
        setStatus('That block is currently boxed in—clear space beside it first.');
      }
    }
  }
}

// --- Keyboard Controls ---
function handleKeyDown(e) {
  if (!storyModal.hidden || !victoryModal.hidden) {
    if (e.key === 'Escape') {
      hideModal(storyModal);
      hideModal(victoryModal);
    }
    return;
  }

  if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;

  const key = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && key === 'z') {
    e.preventDefault();
    undoMove();
    return;
  }
  if (key === 'z' && !e.metaKey && !e.ctrlKey) {
    undoMove();
    return;
  }
  if (key === 'r' && !e.metaKey && !e.ctrlKey) {
    loadLevel(currentLevel);
    return;
  }
  if (key === 'h') {
    showHint();
    return;
  }

  const dirMap = {
    arrowup: [0, -1],
    w: [0, -1],
    arrowdown: [0, 1],
    s: [0, 1],
    arrowleft: [-1, 0],
    a: [-1, 0],
    arrowright: [1, 0],
    d: [1, 0],
  };

  if (dirMap[key] && selectedPieceId && !hasWon && !isAutoSolving) {
    e.preventDefault();
    const [dx, dy] = dirMap[key];
    const idx = pieces.findIndex((p) => p.id === selectedPieceId);
    if (idx === -1) return;
    const p = pieces[idx];
    const grid = buildGrid(pieces);
    if (canPlace(grid, idx, p.x + dx, p.y + dy, p.w, p.h)) {
      commitMove(p.id, p.x + dx, p.y + dy);
    }
  }
}

// --- Optimal Hint & Auto-Solver ---
function showHint() {
  if (hasWon || isAutoSolving) return;

  const result = solveBoard(pieces);
  if (!result.solvable || result.moves.length === 0) {
    setStatus('No escape path found from this position.');
    return;
  }

  usedAssist = true;
  const next = result.moves[0];
  activeHint = {
    pieceId: next.pieceId,
    toX: next.toX,
    toY: next.toY,
    path: next.path,
    remaining: result.moves.length,
  };
  selectedPieceId = next.pieceId;
  renderPieces();

  const pieceName = next.pieceId === 'K' ? 'Khun Phaen' : `the highlighted guard`;
  setStatus(
    `<strong>Hint:</strong> Slide ${pieceName} into the glowing slot (${result.moves.length} optimal ${
      result.moves.length === 1 ? 'move' : 'moves'
    } to escape).`
  );
}

function stopAutoSolve() {
  if (autoSolveTimer) {
    clearTimeout(autoSolveTimer);
    autoSolveTimer = null;
  }
  isAutoSolving = false;
  btnSolve.classList.remove('solving');
  btnSolveLabel.textContent = 'Auto-Solve';
  updateStatsUI();
}

function toggleAutoSolve() {
  if (hasWon) return;
  if (isAutoSolving) {
    stopAutoSolve();
    setStatus('Auto-solve paused. Take over from here anytime!');
    return;
  }

  const result = solveBoard(pieces);
  if (!result.solvable || result.moves.length === 0) {
    setStatus('Unable to find a solution from this state.');
    return;
  }

  usedAssist = true;
  isAutoSolving = true;
  selectedPieceId = null;
  activeHint = null;
  btnSolve.classList.add('solving');
  btnSolveLabel.textContent = 'Stop';
  updateStatsUI();

  // Expand multi-step moves into step-by-step animations while keeping Klotski move counting accurate
  const steps = [];
  for (const m of result.moves) {
    for (const step of m.path) {
      steps.push({ pieceId: m.pieceId, x: step.x, y: step.y });
    }
  }

  let stepIdx = 0;
  setStatus(`Auto-solving optimal escape (${result.moves.length} moves)...`);

  function runNextStep() {
    if (!isAutoSolving || hasWon || stepIdx >= steps.length) {
      stopAutoSolve();
      return;
    }
    const s = steps[stepIdx++];
    commitMove(s.pieceId, s.x, s.y, { fromAutoSolve: true });

    if (!hasWon && isAutoSolving) {
      const delay = Number(solveSpeedSelect.value) || 160;
      autoSolveTimer = setTimeout(runNextStep, delay);
    }
  }

  runNextStep();
}

// --- Modals ---
function showModal(modalEl) {
  modalEl.hidden = false;
}

function hideModal(modalEl) {
  modalEl.hidden = true;
}

function setupModals() {
  for (const modal of [storyModal, victoryModal]) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.closest('[data-close-modal]')) {
        hideModal(modal);
      }
    });
  }
}

// --- Event Wiring ---
function init() {
  renderBoardGrid();
  setupModals();

  btnSound.setAttribute('aria-pressed', String(soundEnabled));
  btnSound.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    saveSoundPref(soundEnabled);
    btnSound.setAttribute('aria-pressed', String(soundEnabled));
    if (soundEnabled) playWoodClack(false);
  });

  btnStory.addEventListener('click', () => showModal(storyModal));
  btnUndo.addEventListener('click', undoMove);
  btnReset.addEventListener('click', () => loadLevel(currentLevel));
  btnHint.addEventListener('click', showHint);
  btnSolve.addEventListener('click', toggleAutoSolve);

  btnVictoryReplay.addEventListener('click', () => loadLevel(currentLevel));
  btnVictoryNext.addEventListener('click', () => {
    const curIdx = LEVELS.findIndex((l) => l.id === currentLevel.id);
    const nextLevel = curIdx < LEVELS.length - 1 ? LEVELS[curIdx + 1] : LEVELS.find((l) => l.id === DEFAULT_LEVEL_ID);
    loadLevel(nextLevel || LEVELS[0]);
  });

  // Deselect when clicking background of board
  boardEl.addEventListener('pointerdown', (e) => {
    if (e.target === boardEl || e.target === boardPiecesEl) {
      selectedPieceId = null;
      renderPieces();
    }
  });

  window.addEventListener('keydown', handleKeyDown);
  window.addEventListener('resize', () => renderPieces());

  loadLevel(currentLevel);
}

init();
