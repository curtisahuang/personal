// Long-press a tile (touch) to see what it does: base damage + special effect.
// Desktop keeps the native title tooltip on special tiles.
import { TILE_TYPES } from './constants.js';
import { state } from './state.js';
import { gridEl } from './dom.js';
import { effectDescription, badgeFor } from './tiles.js';
import { letterDamageHalves } from './letters.js';
import { formatHearts } from './ui.js';

const HOLD_MS = 420;
const MOVE_TOLERANCE = 10;
const LINGER_MS = 1800;

let tipEl = null;
let holdTimer = null;
let hideTimer = null;
let start = null;
let suppressNextClick = false;

function ensureTip() {
  if (tipEl) return tipEl;
  tipEl = document.createElement('div');
  tipEl.className = 'tile-tip';
  tipEl.setAttribute('role', 'tooltip');
  tipEl.hidden = true;
  gridEl.parentElement.appendChild(tipEl);
  return tipEl;
}

function hintFor(tile) {
  const ch = tile.ch;
  const dmg = formatHearts(letterDamageHalves(ch));
  const special = tile.type && tile.type !== TILE_TYPES.NORMAL;
  const badge = special ? badgeFor(tile.type) : '';
  const effect = special ? effectDescription(tile.type) : 'Normal tile: no special effect.';
  return { ch, dmg, badge, effect, type: special ? tile.type : 'normal' };
}

function showTip(btn) {
  const pos = btn.getAttribute('data-pos');
  if (!pos) return;
  const [r, c] = pos.split(',').map(Number);
  const tile = state.grid[r] && state.grid[r][c];
  if (!tile || tile.empty) return;

  const tip = ensureTip();
  const h = hintFor(tile);
  tip.className = `tile-tip type-${h.type}`;
  tip.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'tile-tip-head';
  head.textContent = `${h.badge ? h.badge + ' ' : ''}${h.ch} · ${h.dmg} base damage`;
  const body = document.createElement('div');
  body.className = 'tile-tip-body';
  body.textContent = h.effect;
  tip.append(head, body);
  tip.hidden = false;

  // Position above the tile (below it if there is no room), clamped to the board
  const board = gridEl.parentElement;
  const boardW = board.clientWidth;
  const tileLeft = btn.offsetLeft + gridEl.offsetLeft;
  const tileTop = btn.offsetTop + gridEl.offsetTop;
  const tipW = tip.offsetWidth;
  const tipH = tip.offsetHeight;
  let left = tileLeft + btn.offsetWidth / 2 - tipW / 2;
  left = Math.max(4, Math.min(boardW - tipW - 4, left));
  let top = tileTop - tipH - 10;
  let below = false;
  if (top + board.getBoundingClientRect().top < 4) {
    top = tileTop + btn.offsetHeight + 10;
    below = true;
  }
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
  tip.style.setProperty('--arrow-x', `${tileLeft + btn.offsetWidth / 2 - left}px`);
  tip.classList.toggle('below', below);
  tip.classList.add('show');

  btn.classList.add('hinting');
  if (navigator.vibrate) {
    try { navigator.vibrate(8); } catch {}
  }
}

export function hideTileTip() {
  clearTimeout(hideTimer);
  if (tipEl) {
    tipEl.classList.remove('show');
    tipEl.hidden = true;
  }
  gridEl.querySelectorAll('.tile.hinting').forEach((el) => el.classList.remove('hinting'));
}

function cancelHold() {
  clearTimeout(holdTimer);
  holdTimer = null;
  start = null;
}

export function attachTileHints() {
  gridEl.addEventListener('pointerdown', (e) => {
    hideTileTip();
    suppressNextClick = false;
    if (e.pointerType === 'mouse') return; // desktop uses the title tooltip
    const btn = e.target.closest('.tile:not(.empty)');
    if (!btn) return;
    start = { x: e.clientX, y: e.clientY };
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      holdTimer = null;
      suppressNextClick = true;
      showTip(btn);
    }, HOLD_MS);
  });

  gridEl.addEventListener('pointermove', (e) => {
    if (!start || !holdTimer) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > MOVE_TOLERANCE) cancelHold();
  });

  const release = () => {
    cancelHold();
    if (tipEl && !tipEl.hidden) {
      clearTimeout(hideTimer);
      hideTimer = setTimeout(hideTileTip, LINGER_MS);
    }
  };
  gridEl.addEventListener('pointerup', release);
  gridEl.addEventListener('pointercancel', release);

  // A long press should not also select the tile
  gridEl.addEventListener('click', (e) => {
    if (suppressNextClick) {
      suppressNextClick = false;
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  // No browser context menu / text callout on long press
  gridEl.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.tile')) e.preventDefault();
  });

  // Hide when the board changes or the page scrolls
  window.addEventListener('scroll', hideTileTip, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    if (!gridEl.contains(e.target)) hideTileTip();
  });
}
