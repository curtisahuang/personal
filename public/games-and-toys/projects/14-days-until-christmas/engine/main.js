/**
 * A small browser visual novel engine (no libraries, no build step).
 *
 * Load it with:  <script type="module" src="engine/main.js" data-game="game.json"></script>
 *
 * game.json holds the setup (characters, backgrounds, music, HUD, title screen, which story files to load),
 * story/*.json hold the scenes and dialogue, and an optional rules.js adds game-specific helpers.
 * The files are fetched, so serve the folder over http (opening index.html from disk won't work).
 */
import { byId } from "./util.js";
import { createStore } from "./store.js";
import { createAudio } from "./audio.js";
import { createStage } from "./stage.js";
import { createText } from "./text.js";
import { createChoice } from "./choice.js";
import { createRunner } from "./runner.js";
import { createUI } from "./ui.js";

async function fetchJSON(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw new Error(`${url.pathname} (${res.status})`);
  try {
    return await res.json();
  } catch (e) {
    throw new Error(`${url.pathname} is not valid JSON: ${e.message}`);
  }
}

async function boot() {
  const tag = document.querySelector("script[data-game]");
  const base = new URL(tag?.dataset.game || "game.json", location.href);
  const config = await fetchJSON(base);

  const flags = { uiHidden: false, transitioning: false, awaitingChoice: false };
  const store = createStore(config);
  store.load();
  const audio = createAudio(config.music || {}, config.save?.muteKey || "vn_muted");
  const stage = createStage(config, audio, flags);
  const text = createText(config, stage);
  const choice = createChoice(flags);

  const [rules, ...files] = await Promise.all([
    config.rules ? import(new URL(config.rules, base).href).then((m) => m.default || {}) : {},
    ...(config.story || []).map((f) => fetchJSON(new URL(f, base))),
  ]);

  let ui;
  const runner = createRunner({
    store, text, stage, choice, audio, rules,
    onTheEnd: (opts) => stage.theEnd(opts, config.credits, () => ui.returnToTitle()),
  });
  files.forEach((file, i) => runner.add(file, config.story[i]));

  ui = createUI({ config, store, audio, stage, text, choice, runner, flags });
  ui.start();
}

boot().catch((e) => {
  console.error(e);
  byId("titleScreen")?.classList.add("hidden");
  const t = byId("text");
  if (t) t.textContent = `Couldn't load the game: ${e.message}`;
});
