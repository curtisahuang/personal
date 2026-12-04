// Story variables: the game's starting values come from game.json "vars".
// Only the names listed in game.json "save.vars" are written to localStorage.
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

    // Back to the starting values; `keep` lists vars that survive (e.g. a difficulty toggle)
    reset(keep = []) {
      const kept = keep.map((k) => [k, getPath(vars, k)]);
      vars = structuredClone(initial);
      for (const [k, v] of kept) setPath(vars, k, v);
      changed();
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
      changed(false);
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

  function changed(write = true) {
    if (write) persist();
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
