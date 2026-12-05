#!/usr/bin/env node
// Story checker: run after editing story files to catch mistakes before playing.
//   node engine/check.mjs            (from the game folder; or pass the path to game.json)
// Reports invalid JSON, scenes that goto/include a scene that doesn't exist, picks from lists that
// don't exist, expressions that don't parse, and "run" steps with no matching function in rules.js.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { compile } from "./expr.js";

const gamePath = path.resolve(process.argv[2] || "game.json");
const root = path.dirname(gamePath);
const problems = [];
const warn = (where, msg) => problems.push(`${where}: ${msg}`);

function readJSON(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  } catch (e) {
    warn(file, e.code === "ENOENT" ? "file not found" : `not valid JSON (${e.message})`);
    return null;
  }
}

const config = readJSON(path.basename(gamePath)) || {};
const scenes = {}, sceneFile = {}, data = {};
const merge = (a, b) => {
  for (const [k, v] of Object.entries(b || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object") merge(a[k], v);
    else a[k] = v;
  }
};
for (const file of config.story || []) {
  const json = readJSON(file);
  if (!json) continue;
  for (const [name, steps] of Object.entries(json.scenes || {})) {
    if (scenes[name]) warn(file, `scene "${name}" is also defined in ${sceneFile[name]}`);
    scenes[name] = steps;
    sceneFile[name] = file;
  }
  merge(data, json.data);
}

let rules = {};
if (config.rules) {
  try {
    rules = (await import(pathToFileURL(path.join(root, config.rules)).href)).default || {};
  } catch (e) {
    warn(config.rules, `failed to load (${e.message})`);
  }
}

const get = (obj, p) => p.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
const hasSlots = (s) => typeof s === "string" && /\{[^{}]+\}/.test(s);

function expr(where, src) {
  if (typeof src !== "string") return;
  try { compile(src); } catch (e) { warn(where, `bad expression ${JSON.stringify(src)} (${e.message})`); }
}
function template(where, s) {
  if (typeof s !== "string") return;
  for (const m of s.matchAll(/\{([^{}]+)\}/g)) expr(where, m[1]);
}
function templates(where, v) {
  if (typeof v === "string") template(where, v);
  else if (Array.isArray(v)) v.forEach((x) => templates(where, x));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => templates(where, x));
}

// A templated name like "ryu.{tier}" can't be checked exactly; make sure something matches its fixed prefix
function sceneRef(where, name) {
  template(where, name);
  if (hasSlots(name)) {
    const prefix = name.slice(0, name.indexOf("{"));
    if (!Object.keys(scenes).some((s) => s.startsWith(prefix))) warn(where, `no scene starts with "${prefix}"`);
  } else if (!scenes[name]) warn(where, `no scene called "${name}"`);
}
function poolRef(where, p) {
  template(where, p);
  if (hasSlots(p)) {
    // check whatever is fixed before the first slot exists
    const prefix = p.slice(0, p.indexOf("{")).replace(/\.$/, "");
    if (prefix && get(data, prefix) === undefined) warn(where, `no data called "${prefix}"`);
    return;
  }
  const list = get(data, p);
  if (!Array.isArray(list)) warn(where, `no list called "${p}" in story data`);
  else list.forEach((item, i) => poolItem(`${where} → ${p}[${i}]`, item));
}
function poolItem(where, item) {
  if (typeof item === "string") return template(where, item);
  if (Array.isArray(item)) return steps(where, item);
  if (item && typeof item === "object") {
    expr(where, item.if);
    if (item.lines) steps(where, item.lines);
    template(where, item.text);
  }
}

function steps(where, list) {
  if (!Array.isArray(list)) return warn(where, "should be a list of steps");
  list.forEach((s, i) => step(`${where}[${i}]`, s));
}
function effects(where, s) {
  for (const k of Object.keys(s.set || {})) template(where, k);
  templates(where, s.set);
  for (const [k, v] of Object.entries(s.add || {})) { template(where, k); expr(where, typeof v === "string" ? v : undefined); }
  for (const [k, v] of Object.entries(s.eval || {})) { template(where, k); expr(where, v); }
}
function step(where, s) {
  if (!s || typeof s !== "object") return warn(where, "step should be an object");
  if ("if" in s) expr(where, s.if);
  if ("then" in s) steps(`${where}.then`, s.then);
  if ("else" in s) steps(`${where}.else`, s.else);
  if ("speaker" in s || "text" in s) { template(where, s.speaker); template(where, s.text); }
  if ("pick" in s) poolRef(where, s.pick);
  if ("count" in s) expr(where, String(s.count));
  if (s.show !== undefined) templates(where, s.show);
  if (s.transition) templates(where, s.transition);
  if (s.goto) sceneRef(where, s.goto);
  if (s.include) sceneRef(where, s.include);
  if (s.each) { expr(where, s.each); steps(`${where}.steps`, s.steps || []); }
  if (s.run && typeof rules[s.run] !== "function") warn(where, `rules.js has no function "${s.run}"`);
  if (s.theEnd) templates(where, s.theEnd);
  effects(where, s);
  if (s.choice) {
    const c = s.choice;
    ["kicker", "title", "answer", "optionLabel"].forEach((k) => template(where, c[k]));
    expr(where, c.optionsFrom);
    if (!c.options && !c.optionsFrom) warn(where, "choice needs options or optionsFrom");
    (c.options || []).forEach((o, i) => {
      const w = `${where}.options[${i}]`;
      expr(w, o.if);
      template(w, o.label);
      effects(w, o);
      if (o.goto) sceneRef(w, o.goto);
      if (o.steps) steps(`${w}.steps`, o.steps);
    });
  }
}

for (const [name, list] of Object.entries(scenes)) steps(`${sceneFile[name]} → ${name}`, list);
for (const k of ["new", "resume"]) if (config.start?.[k] && !scenes[config.start[k]]) warn("game.json start", `no scene called "${config.start[k]}"`);
for (const a of config.dev?.actions || []) if (!scenes[a.scene]) warn("game.json dev", `no scene called "${a.scene}"`);

if (problems.length) {
  console.log(problems.join("\n"));
  console.log(`\n${problems.length} problem${problems.length === 1 ? "" : "s"} found.`);
  process.exit(1);
}
console.log(`OK: ${Object.keys(scenes).length} scenes in ${(config.story || []).length} files, no problems found.`);
