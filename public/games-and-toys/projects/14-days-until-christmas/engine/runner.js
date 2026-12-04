// Runs story scenes: lists of steps loaded from story/*.json. See story/README.md for the step reference.
import { evaluate, interpolate } from "./expr.js";
import { getPath, shuffle, titleCase, kanjiNum, isPlainObject, deepMerge, wait, toast } from "./util.js";

class Goto { constructor(target) { this.target = target; } }
const STALE = Symbol("stale"); // thrown inside a run that a newer run replaced

export function createRunner({ store, text, stage, choice, audio, rules = {}, onTheEnd }) {
  const scenes = {};
  const data = {};
  let gen = 0;

  // Expression helpers available everywhere: {pick(list)}, "max(a, b) > 3", …
  const FUNCTIONS = {
    pick: (list) => (Array.isArray(list) && list.length ? list[Math.floor(store.rng() * list.length)] : undefined),
    shuffle: (list) => shuffle(list || [], store.rng),
    len: (x) => (Array.isArray(x) || typeof x === "string" ? x.length : Object.keys(x || {}).length),
    keys: (o) => Object.keys(o || {}),
    includes: (list, x) => (Array.isArray(list) ? list.includes(x) : String(list ?? "").includes(x)),
    max: Math.max, min: Math.min, floor: Math.floor, round: Math.round, abs: Math.abs,
    title: titleCase,
    kanji: kanjiNum,
    scene: (name) => Object.hasOwn(scenes, name), // does a scene with this name exist?
  };

  // Each run gets its own locals (from "each" loops and choice labels), so a replaced run can't leak them
  function makeScope(locals = []) {
    const scope = {
      get(name) {
        for (let i = locals.length - 1; i >= 0; i--) if (Object.hasOwn(locals[i], name)) return locals[i][name];
        if (name === "data") return data;
        return store.vars[name];
      },
    };
    const ev = (e) => evaluate(e, scope, FUNCTIONS);
    const tpl = (s) => interpolate(s, scope, FUNCTIONS);
    const tplDeep = (v) =>
      typeof v === "string" ? tpl(v)
        : Array.isArray(v) ? v.map(tplDeep)
        : isPlainObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tplDeep(x)]))
        : v;
    return { locals, ev, tpl, tplDeep };
  }
  const global = makeScope();

  // Pool items may be strings, lists of lines, or { "if": cond, "text" | "lines": … }
  function poolItems(path, ctx) {
    const list = getPath(data, path);
    if (!Array.isArray(list)) throw new Error(`No list called "${path}" in the story data`);
    return list.filter((it) => !(isPlainObject(it) && "if" in it) || ctx.ev(it.if));
  }
  const itemLines = (item) => (Array.isArray(item) ? item : item.lines);

  const rulesApi = {
    get vars() { return store.vars; },
    data,
    get: store.get,
    set: store.set,
    add: store.add,
    rng: () => store.rng(),
    pick: FUNCTIONS.pick,
    shuffle: FUNCTIONS.shuffle,
  };

  function applyEffects(step, ctx) {
    for (const [k, v] of Object.entries(step.set || {})) store.set(ctx.tpl(k), ctx.tplDeep(v));
    for (const [k, v] of Object.entries(step.add || {})) store.add(ctx.tpl(k), typeof v === "string" ? ctx.ev(v) : v);
    for (const [k, v] of Object.entries(step.eval || {})) store.set(ctx.tpl(k), ctx.ev(v));
  }

  function run(name) {
    const g = ++gen;
    choice.close();
    text.clear();
    const ctx = makeScope([]);
    const live = () => { if (g !== gen) throw STALE; };
    let where = name;

    async function say(step) {
      if (step.show !== undefined) stage.swap(ctx.tplDeep(step.show));
      const p = text.say(ctx.tpl(step.speaker ?? ""), ctx.tpl(step.text ?? ""));
      stage.fx(step.fx);
      await p;
      live();
    }

    async function line(step) {
      if (step.pick === undefined) return say(step);
      const n = step.count === undefined ? 1 : Number(ctx.ev(String(step.count))) || 0;
      const items = shuffle(poolItems(ctx.tpl(step.pick), ctx), store.rng).slice(0, n);
      for (const item of items) {
        if (typeof item === "string" || (isPlainObject(item) && "text" in item)) {
          await say({ ...step, text: typeof item === "string" ? item : item.text });
        } else {
          await exec(itemLines(item) || []);
        }
      }
    }

    async function doChoice(c) {
      const raw = c.optionsFrom !== undefined
        ? (ctx.ev(c.optionsFrom) || []).map((o) => (isPlainObject(o) ? o : { value: o }))
        : (c.options || []).filter((o) => o.if === undefined || ctx.ev(o.if));
      let options = raw.map((o) => {
        const value = o.value !== undefined ? ctx.tplDeep(o.value) : ctx.tpl(o.label);
        ctx.locals.push({ option: value });
        try {
          return { label: ctx.tpl(c.optionLabel ?? o.label ?? String(value)), value, src: o };
        } finally {
          ctx.locals.pop();
        }
      });
      if (c.shuffle) options = shuffle(options, store.rng);
      const value = await choice.show({
        kicker: ctx.tpl(c.kicker ?? ""),
        title: ctx.tpl(c.title ?? ""),
        options,
        answer: c.answer === undefined ? undefined : ctx.tpl(c.answer),
      });
      live();
      store.set(c.store || "choice", value);
      const picked = options.find((o) => o.value === value).src;
      applyEffects(picked, ctx);
      if (picked.steps) await exec(picked.steps);
      if (picked.goto) throw new Goto(ctx.tpl(picked.goto));
    }

    async function step(s) {
      // "if" with no then/else guards the step itself
      if ("if" in s && !("then" in s) && !("else" in s)) {
        if (!ctx.ev(s.if)) return;
        const { if: _, ...rest } = s;
        s = rest;
      }
      if ("speaker" in s || "pick" in s || "text" in s) return line(s);
      if (s.transition) { await stage.transition(ctx.tplDeep(s.transition)); return live(); }
      if (s.choice) return doChoice(s.choice);
      if ("if" in s) return exec(ctx.ev(s.if) ? s.then || [] : s.else || []);
      if (s.goto) throw new Goto(ctx.tpl(s.goto));
      if (s.include) return exec(sceneSteps(ctx.tpl(s.include)));
      if (s.each) {
        for (const item of ctx.ev(s.each) || []) {
          ctx.locals.push({ [s.as || "item"]: item });
          try { await exec(s.steps || []); } finally { ctx.locals.pop(); }
        }
        return;
      }
      if (s.run) {
        const fn = rules[s.run];
        if (typeof fn !== "function") throw new Error(`rules.js has no function called "${s.run}"`);
        await fn(rulesApi, ctx.tplDeep(s.args || {}));
        return live();
      }
      if (s.set || s.add || s.eval) return applyEffects(s, ctx);
      if ("show" in s) return stage.swap(ctx.tplDeep(s.show));
      if (s.music) return audio.play(ctx.tpl(s.music));
      if (s.wait) { await wait(Number(s.wait)); return live(); }
      if (s.save) return store.save();
      if (s.theEnd) return onTheEnd(ctx.tplDeep(s.theEnd));
      throw new Error(`Don't know how to run step ${JSON.stringify(s)}`);
    }

    async function exec(steps) {
      for (const s of steps) {
        live();
        await step(s);
      }
    }

    (async () => {
      while (where) {
        try {
          await exec(sceneSteps(where));
          where = null;
        } catch (e) {
          if (e === STALE) return;
          if (e instanceof Goto) { where = e.target; continue; }
          console.error(`Story error in scene "${where}":`, e);
          toast(`Story error in "${where}": ${e.message}`);
          return;
        }
      }
    })();
  }

  function sceneSteps(name) {
    if (!Object.hasOwn(scenes, name)) throw new Error(`No scene called "${name}"`);
    return scenes[name];
  }

  return {
    // Merge one story file: { "scenes": { name: [steps] }, "data": { … } }
    add(file, source = "") {
      for (const [name, steps] of Object.entries(file.scenes || {})) {
        if (Object.hasOwn(scenes, name)) console.warn(`Scene "${name}" in ${source} replaces an earlier one`);
        scenes[name] = steps;
      }
      deepMerge(data, file.data || {});
    },
    run,
    stop() {
      gen++;
      choice.close();
      text.clear();
    },
    ev: global.ev,
    tpl: global.tpl,
  };
}
