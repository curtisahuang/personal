// Story variables: the game's starting values come from game.json "vars".
// Only the names listed in game.json "save.vars" are written to localStorage, and only at checkpoints
// (a { "save": true } step, New Game, and a few UI actions), so Continue resumes exactly from the last
// checkpoint instead of keeping half a day's progress.
import { getPath, setPath, isPlainObject, mulberry32 } from "./util.js";

export function createStore(config) {
  const initial = config.vars || {};
  const save = config.save || {};
  const listeners = new Set();
  let vars = structuredClone(initial);

  const store = {
    rng: mulberry32(Date.now() % 2 ** 31),
    get vars() { return vars; },
    get: (path) => getPath(vars, path),
    set(path, value) {
      setPath(vars, path, value);
      changed();
    },
    add(path, n) {
      setPath(vars, path, (Number(getPath(vars, path)) || 0) + Number(n));
      changed();
    },
    onChange(fn) { listeners.add(fn); },

    // Back to the starting values, with `overrides` ({ path: value }) applied on top
    reset(overrides = {}) {
      vars = structuredClone(initial);
      for (const [k, v] of Object.entries(overrides)) setPath(vars, k, v);
      changed();
    },

    // Write a checkpoint
    save() { persist(); },

    // Small settings kept outside the save (e.g. "Hard Mode for the next new game")
    getPref(name, fallback) {
      try {
        const raw = localStorage.getItem(`${save.key}:${name}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    setPref(name, value) {
      try { localStorage.setItem(`${save.key}:${name}`, JSON.stringify(value)); } catch {}
    },

    hasSave() {
      try { return !!localStorage.getItem(save.key); } catch { return false; }
    },
    clearSave() {
      try { localStorage.removeItem(save.key); } catch {}
    },
    load() {
      try {
        const raw = save.key && localStorage.getItem(save.key);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        for (const k of save.vars || []) {
          if (k in parsed) setPath(vars, k, sanitize(getPath(initial, k), parsed[k]));
        }
      } catch {}
      changed();
    },
  };

  function persist() {
    if (!save.key) return;
    try {
      const payload = {};
      for (const k of save.vars || []) payload[k] = getPath(vars, k);
      localStorage.setItem(save.key, JSON.stringify(payload));
    } catch {}
  }

  function changed() {
    for (const fn of listeners) fn(vars);
  }

  return store;
}

// Coerce a saved value to the shape of its starting value, so old or hand-edited saves can't break the game
function sanitize(shape, value) {
  if (typeof shape === "number") {
    const n = Number(value);
    return Number.isNaN(n) ? shape : n;
  }
  if (typeof shape === "boolean") return typeof value === "boolean" ? value : shape;
  if (typeof shape === "string") return typeof value === "string" ? value : shape;
  if (isPlainObject(shape)) {
    const out = structuredClone(shape);
    if (!isPlainObject(value)) return out;
    for (const k of Object.keys(shape)) if (k in value) out[k] = sanitize(shape[k], value[k]);
    return out;
  }
  return value ?? shape;
}
