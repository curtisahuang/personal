// Small shared helpers. Nothing in here knows about any particular story.

export const byId = (id) => document.getElementById(id);
export const qs = (sel) => document.querySelector(sel);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function titleCase(s) {
  s = String(s ?? "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// 11 -> 十一, 24 -> 二十四 (for date-stamp cards)
export function kanjiNum(n) {
  const d = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  const tens = Math.floor(n / 10), ones = n % 10;
  return (tens > 1 ? d[tens] : "") + (tens ? "十" : "") + d[ones];
}

// "love.ryu" -> obj.love.ryu
export function getPath(obj, path) {
  let cur = obj;
  for (const part of String(path).split(".")) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

export function setPath(obj, path, value) {
  const parts = String(path).split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] == null || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

export const isPlainObject = (v) => v != null && typeof v === "object" && !Array.isArray(v);

// Merge b into a (objects merge key by key, everything else is replaced)
export function deepMerge(a, b) {
  for (const [k, v] of Object.entries(b || {})) {
    if (isPlainObject(v) && isPlainObject(a[k])) deepMerge(a[k], v);
    else a[k] = v;
  }
  return a;
}

export function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Brief on-screen message
export function toast(msg) {
  let t = byId("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    Object.assign(t.style, {
      position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)",
      background: "rgba(0,0,0,0.85)", color: "#fff", padding: "10px 14px", borderRadius: "10px",
      boxShadow: "0 8px 24px rgba(0,0,0,0.35)", zIndex: "9999", fontWeight: "700", pointerEvents: "none",
    });
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.style.opacity = "0";
  t.style.transition = "opacity 200ms ease";
  requestAnimationFrame(() => {
    t.style.opacity = "1";
    setTimeout(() => { t.style.opacity = "0"; }, 1600);
  });
}
