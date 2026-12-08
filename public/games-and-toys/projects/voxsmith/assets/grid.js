// Grid rendering and selection
import { GRID_SIZE, TILE_TYPES } from './constants.js';
import { makeTile, badgeFor, effectDescription } from './tiles.js';
import { state } from './state.js';
import { gridEl } from './dom.js';
import { updateWordUI, message } from './ui.js';

export function initGrid() {
  state.dropAnimRowsMap.clear();
  state.refillAnimSet.clear();
  state.grid = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => makeTile())
  );
}

// ---- Tile motion -----------------------------------------------------------
// Animations are tracked by tile position with a shared start time so that any
// re-render mid-flight (e.g. enemy debuffs graying/igniting tiles right after an
// attack) resumes the motion via a negative animation-delay instead of snapping.
const FALL_BASE_MS = 240;   // time for the first row of travel
const FALL_ROW_MS = 70;     // extra time per additional row
const FALL_STAGGER_MS = 45; // lower tiles in a column move first
const VANISH_MS = 160;      // let used tiles pop before gravity kicks in

const prefersReducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

function motionFor(rows, row) {
  const duration = FALL_BASE_MS + FALL_ROW_MS * Math.max(0, rows - 1);
  const delay = VANISH_MS + FALL_STAGGER_MS * (GRID_SIZE - 1 - row);
  return { duration, delay };
}

function applyMotion(btn, key, row, now) {
  const rows = state.dropAnimRowsMap.get(key);
  if (!rows) return;
  const { duration, delay } = motionFor(rows, row);
  const elapsed = now - (state.dropAnimStart || now);
  if (elapsed >= delay + duration) {
    state.dropAnimRowsMap.delete(key);
    return;
  }
  btn.classList.add('drop');
  if (state.refillAnimSet.has(key)) btn.classList.add('fresh');
  btn.style.setProperty('--drop-rows', String(rows));
  btn.style.animationDuration = `${duration}ms`;
  btn.style.animationDelay = `${delay - elapsed}ms`;
}

export function renderGrid() {
  gridEl.innerHTML = '';
  const now = performance.now();

  // Keep grid row-gap available to animations as a CSS variable
  try {
    const cs = window.getComputedStyle(gridEl);
    const rowGap = cs.rowGap || cs.gap;
    if (rowGap) gridEl.style.setProperty('--grid-gap', rowGap);
  } catch {}

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const btn = document.createElement('button');
      btn.className = 'tile';
      btn.type = 'button';
      btn.setAttribute('data-pos', `${r},${c}`);

      const cell = state.grid[r][c];
      const key = `${r},${c}`;

      if (cell && cell.empty) {
        // Invisible placeholder to preserve layout
        btn.classList.add('empty');
        btn.setAttribute('aria-hidden', 'true');
        btn.tabIndex = -1;
        gridEl.appendChild(btn);
        continue;
      }

      const typeClass = cell.type !== TILE_TYPES.NORMAL ? ` type-${cell.type}` : '';
      btn.className += typeClass;
      btn.setAttribute('aria-label', `Letter ${cell.ch}${cell.type !== TILE_TYPES.NORMAL ? ' ' + cell.type + ' tile' : ''}`);

      const badge = badgeFor(cell.type);
      btn.innerHTML = `<span class="ch">${cell.ch}</span>${badge ? `<span class="badge" aria-hidden="true">${badge}</span>` : ''}`;

      if (cell.type && cell.type !== TILE_TYPES.NORMAL) {
        btn.title = effectDescription(cell.type);
      }

      if (state.selectedSet.has(key)) btn.classList.add('selected');

      applyMotion(btn, key, r, now);

      btn.addEventListener('click', () => onTileClick(r, c));
      gridEl.appendChild(btn);
    }
  }

  if (state.dropAnimRowsMap.size === 0) state.refillAnimSet.clear();

  // Maintain keyboard focus on a visible tile (without scrolling the page)
  try {
    if (!state.keyboardFocus) state.keyboardFocus = { r: 0, c: 0 };
    const { r, c } = state.keyboardFocus;
    const preferred = gridEl.querySelector(`[data-pos="${r},${c}"]:not(.empty)`);
    const fallback = gridEl.querySelector('.tile:not(.empty)');
    const el = preferred || fallback;
    if (el) el.focus({ preventScroll: true });
  } catch {}
}

export function onTileClick(r, c) {
  if (state.gameOver) return;
  const key = `${r},${c}`;
  if (state.selectedSet.has(key)) {
    state.selectedSet.delete(key);
    state.selected = state.selected.filter(p => !(p.r === r && p.c === c));
  } else {
    state.selectedSet.add(key);
    state.selected.push({ r, c });
  }
  updateWordUI();
  renderGridSelectionOnly();
}

export function renderGridSelectionOnly() {
  const children = gridEl.children;
  for (let i = 0; i < children.length; i++) {
    const el = children[i];
    const key = el.getAttribute('data-pos');
    if (state.selectedSet.has(key)) el.classList.add('selected');
    else el.classList.remove('selected');
  }
}

export function getCurrentWord() {
  return state.selected.map(p => state.grid[p.r][p.c].ch).join('');
}

export function clearSelection() {
  state.selected = [];
  state.selectedSet.clear();
  updateWordUI();
  renderGridSelectionOnly();
  message('');
}

// Pop the used tiles out with short-lived ghosts layered over the grid
function spawnVanishGhosts(used) {
  if (prefersReducedMotion()) return;
  for (const { r, c } of used) {
    const el = gridEl.querySelector(`[data-pos="${r},${c}"]`);
    if (!el || el.classList.contains('empty')) continue;
    const ghost = el.cloneNode(true);
    ghost.classList.remove('selected', 'drop', 'fresh');
    ghost.classList.add('vanish');
    ghost.removeAttribute('data-pos');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.tabIndex = -1;
    // Ghosts live on the board (outside the grid) so re-renders do not wipe them
    ghost.style.cssText = `position:absolute;left:${el.offsetLeft + gridEl.offsetLeft}px;top:${el.offsetTop + gridEl.offsetTop}px;width:${el.offsetWidth}px;height:${el.offsetHeight}px;`;
    gridEl.parentElement.appendChild(ghost);
    setTimeout(() => ghost.remove(), 400);
  }
}

export function refillUsedTiles(used) {
  // Gravity: unused tiles fall to the bottom of their column.
  const usedSet = new Set(used.map(({ r, c }) => `${r},${c}`));
  spawnVanishGhosts(used);

  state.dropAnimRowsMap.clear();
  state.refillAnimSet.clear();

  const newGrid = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));

  for (let c = 0; c < GRID_SIZE; c++) {
    const kept = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      const key = `${r},${c}`;
      const t = state.grid[r][c];
      if (!usedSet.has(key) && t && !t.empty) kept.push({ tile: t, oldRow: r });
    }
    const startRow = GRID_SIZE - kept.length;

    for (let r = 0; r < startRow; r++) {
      newGrid[r][c] = { ch: '', type: null, empty: true };
    }

    for (let i = 0; i < kept.length; i++) {
      const newRow = startRow + i;
      newGrid[newRow][c] = kept[i].tile;
      const drop = newRow - kept[i].oldRow;
      if (drop > 0) state.dropAnimRowsMap.set(`${newRow},${c}`, drop);
    }
  }

  state.grid = newGrid;
  state.dropAnimStart = performance.now();
  renderGrid();

  // New tiles are created once the current (synchronous) turn has resolved,
  // exactly as before: enemy debuffs and hazards only see the surviving tiles.
  // They then fall in from above the board alongside the gravity drop.
  queueMicrotask(() => {
    let needRefill = false;
    for (let c = 0; c < GRID_SIZE; c++) {
      let empties = 0;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (state.grid[r][c] && state.grid[r][c].empty) empties++;
      }
      if (!empties) continue;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (state.grid[r][c] && state.grid[r][c].empty) {
          state.grid[r][c] = makeTile(); // respects current spawn percentages/bias
          const key = `${r},${c}`;
          state.refillAnimSet.add(key);
          state.dropAnimRowsMap.set(key, empties);
          needRefill = true;
        }
      }
    }
    if (needRefill) renderGrid();
  });
}

export function shuffleGrid() {
  if (state.gameOver) return;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      state.grid[r][c] = makeTile();
    }
  }
  state.dropAnimRowsMap.clear();
  state.refillAnimSet.clear();
  clearSelection();
  renderGrid();
}