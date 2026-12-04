// The chrome around the story: HUD, title screen, developer panel, keyboard/mouse input.
// Everything game-specific here comes from game.json ("hud", "title", "dev", "start").
import { byId, qs, toast } from "./util.js";

export function createUI({ config, store, audio, stage, text, choice, runner, flags }) {
  const titleCfg = config.title || {};
  const toggleCfg = titleCfg.toggle || null;
  const devCfg = config.dev || {};
  const titleScreen = byId("titleScreen");
  const devPanel = byId("devPanel");
  const muteBtn = byId("muteToggle");
  let devOpen = false;

  const titleVisible = () => titleScreen && !titleScreen.classList.contains("hidden");

  // ---------- HUD ----------
  function refreshHUD() {
    const hud = config.hud || {};
    const counter = byId(hud.counterId || "dayCounter");
    if (counter && hud.counter) counter.textContent = runner.tpl(hud.counter);
    for (const [id, cond] of Object.entries(hud.flags || {})) {
      const node = byId(id);
      if (!node) continue;
      const on = !!runner.ev(cond);
      node.classList.toggle("active", on);
      node.setAttribute("aria-hidden", String(!on));
    }
    syncDev();
  }

  function setUiHidden(hidden) {
    flags.uiHidden = !!hidden;
    byId("game").classList.toggle("ui-hidden", flags.uiHidden);
    const btn = byId("hideUiToggle");
    if (btn) {
      btn.setAttribute("aria-pressed", String(flags.uiHidden));
      btn.title = flags.uiHidden ? "Show text (H)" : "Hide text (H)";
    }
  }

  function updateMuteIcon() {
    if (!muteBtn) return;
    const muted = audio.muted;
    muteBtn.setAttribute("aria-pressed", String(muted));
    muteBtn.title = muted ? "Unmute (M)" : "Mute (M)";
    muteBtn.setAttribute("data-icon", muted ? "muted" : "unmuted");
    const span = muteBtn.querySelector(".icon");
    if (span) span.textContent = muted ? "🔇" : "🔊";
  }

  function toggleMute() {
    audio.toggleMute();
    updateMuteIcon();
  }

  // ---------- Title screen ----------
  // A game is in progress when there's a save that Continue would resume (start.resumeIf)
  const start = config.start || {};
  const inProgress = () => store.hasSave() && (start.resumeIf === undefined || !!runner.ev(start.resumeIf));

  // The title-screen switch (here: Hard Mode) is a setting for the next new game, kept outside the save,
  // so flipping it never changes a game already in progress
  let nextToggle = toggleCfg ? !!store.getPref(toggleCfg.var, !!store.get(toggleCfg.var)) : false;

  function refreshTitle() {
    const btn = byId("btnContinue");
    if (btn) {
      btn.hidden = !store.hasSave();
      const label = titleCfg.continueLabel;
      if (label) btn.textContent = inProgress() ? runner.tpl(label.text) : (titleCfg.continueText || "Continue Game");
    }
    if (toggleCfg?.hint) {
      const hint = qs(toggleCfg.hint);
      hint?.classList.toggle("active", nextToggle);
      hint?.setAttribute("aria-hidden", String(!nextToggle));
    }
  }

  function toggleOption() {
    if (!toggleCfg || confirming) return;
    nextToggle = !nextToggle;
    store.setPref(toggleCfg.var, nextToggle);
    const msg = nextToggle ? toggleCfg.on : toggleCfg.off;
    toast(inProgress() ? `${msg} ${toggleCfg.nextGame || "for your next new game"}` : msg);
    refreshTitle();
  }

  // "Start over?" in place of the title buttons, before New Game overwrites a game in progress
  let confirming = false;
  function confirmNewGame() {
    const actions = qs(".title-actions");
    if (!actions) return startGame(true);
    confirming = true;
    const buttons = [...actions.children];
    buttons.forEach((b) => (b.hidden = true));
    const box = document.createElement("div");
    box.className = "title-confirm";
    box.innerHTML = `<p></p><div class="title-confirm-buttons">
      <button class="primary" data-act="yes"></button><button class="secondary" data-act="no"></button></div>`;
    box.querySelector("p").textContent = runner.tpl(titleCfg.confirmNew?.text || "Start a new game? Your saved game will be lost.");
    box.querySelector('[data-act="yes"]').textContent = titleCfg.confirmNew?.yes || "Start over";
    box.querySelector('[data-act="no"]').textContent = titleCfg.confirmNew?.no || "Keep my game";
    const close = () => {
      confirming = false;
      box.remove();
      buttons.forEach((b) => (b.hidden = false));
      refreshTitle();
    };
    box.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.act;
      if (act === "no") { close(); byId("btnNewGame")?.focus(); }
      if (act === "yes") { close(); startGame(true); }
    });
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
    actions.appendChild(box);
    box.querySelector('[data-act="no"]').focus();
  }

  function addSparkles(titleEl) {
    const wrap = document.createElement("div");
    wrap.className = "sparkles";
    for (let i = 0; i < 14; i++) {
      const s = document.createElement("span");
      s.className = "sparkle";
      s.style.left = Math.random() * 100 + "%";
      s.style.top = Math.random() * 100 + "%";
      s.style.animationDelay = `${Math.round(Math.random() * 2600)}ms, 0ms`;
      s.style.animationDuration = `${Math.round(2000 + Math.random() * 1600)}ms, var(--spin, 3200ms)`;
      const size = 12 + Math.round(Math.random() * 6);
      s.style.width = s.style.height = `${size}px`;
      s.style.setProperty("--spin", `${2800 + Math.round(Math.random() * 2200)}ms`);
      s.style.animationDirection = `normal, ${Math.random() < 0.5 ? "normal" : "reverse"}`;
      wrap.appendChild(s);
    }
    titleEl.parentElement?.insertBefore(wrap, titleEl);
  }

  function showTitle() {
    titleScreen?.classList.remove("hidden");
    stage.setBackground(titleCfg.background || "title");
    if (titleCfg.music) audio.play(titleCfg.music);
    refreshTitle();
  }

  function setupTitle() {
    const titleEl = qs(".game-title");
    if (titleEl) {
      titleEl.classList.add("title-entrance");
      addSparkles(titleEl);
      let last = 0;
      titleEl.addEventListener("click", () => {
        const now = performance.now();
        if (now - last < 320) { toggleOption(); last = 0; } else last = now;
      });
    }
    // Continue resumes a game in progress; a save that hasn't really started yet just starts fresh
    byId("btnContinue")?.addEventListener("click", () => startGame(!inProgress()));
    byId("btnNewGame")?.addEventListener("click", () => (inProgress() ? confirmNewGame() : startGame(true)));
    showTitle();
  }

  // Starting values for a new game (plus the title switch), saved straight away
  function freshVars() {
    store.clearSave();
    store.reset(toggleCfg ? { [toggleCfg.var]: nextToggle } : {});
    store.save();
  }

  function startGame(fresh) {
    if (fresh) freshVars();
    if (titleScreen) {
      titleScreen.classList.add("fade-out");
      setTimeout(() => titleScreen.classList.add("hidden"), 320);
      setTimeout(() => titleScreen.classList.remove("fade-out"), 340);
    }
    runner.run(!fresh && start.resume ? start.resume : start.new);
  }

  // ---------- Developer panel ----------
  function buildDev() {
    if (!devPanel) return;
    const fields = devCfg.fields || [];
    const actions = devCfg.actions || [];
    devPanel.innerHTML = `
      <h3>Developer Mode</h3>
      <div class="row">
        ${fields.map((f, i) => `<label>${f.label}: <input data-field="${i}" type="number" step="1"></label>`).join("")}
        ${fields.length ? `<button data-act="apply">Set</button>` : ""}
      </div>
      <div class="row">
        ${actions.map((a, i) => `<button data-act="${i}">${a.label}</button>`).join("")}
        <button data-act="reset">Reset Game</button>
      </div>
      <div id="debugLine"></div>`;
    devPanel.addEventListener("click", (e) => {
      const act = e.target.closest("button")?.dataset.act;
      if (act === undefined) return;
      if (act === "apply") {
        // Read every field before setting any: each set refreshes the panel from the current values
        const values = [...devPanel.querySelectorAll("input[data-field]")]
          .map((input) => [fields[input.dataset.field].var, parseInt(input.value || "0", 10) || 0]);
        for (const [path, value] of values) store.set(path, value);
        store.save();
      } else if (act === "reset") {
        resetGame();
      } else {
        titleScreen?.classList.add("hidden");
        runner.run(actions[act].scene);
      }
    });
  }

  function syncDev() {
    if (!devPanel || !devOpen) return;
    devPanel.querySelectorAll("input[data-field]").forEach((input) => {
      if (document.activeElement !== input) input.value = String(store.get(devCfg.fields[input.dataset.field].var) ?? "");
    });
    const line = byId("debugLine");
    if (line && devCfg.debug) line.textContent = runner.tpl(devCfg.debug);
  }

  function toggleDev(force) {
    const open = force ?? !devOpen;
    if (open && devCfg.disabledIf && runner.ev(devCfg.disabledIf)) {
      toast(devCfg.disabledMessage || "Developer tools are disabled right now.");
      return;
    }
    devOpen = open;
    devPanel.classList.toggle("hidden", !devOpen);
    devPanel.setAttribute("aria-hidden", String(!devOpen));
    syncDev();
  }

  function resetGame() {
    runner.stop();
    stage.reset();
    freshVars();
    setUiHidden(false);
    showTitle();
  }

  // ---------- Input ----------
  function advance() {
    if (flags.uiHidden || flags.awaitingChoice || flags.transitioning || titleVisible()) return;
    text.advance();
  }

  function bindInput() {
    // Clicking anywhere on the scene advances; buttons, choices and title/end cards handle their own clicks.
    // While the text is hidden, a click just brings it back.
    byId("scene").addEventListener("click", (e) => {
      if (e.target.closest("button, a, input, label, select, #choiceOverlay, #veil")) return;
      if (flags.uiHidden) return setUiHidden(false);
      advance();
    });

    let lastD = 0;
    document.addEventListener("keydown", (e) => {
      const key = e.key || "";
      const lower = key.toLowerCase();
      const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
      if (e.target.closest?.("input, textarea")) return;

      if (titleVisible()) {
        // Space/Enter don't start the game from the title, except on a focused button
        if ((key === " " || key === "Enter") && document.activeElement?.tagName !== "BUTTON") return e.preventDefault();
        if (key === " " || key === "Enter") return;
        if (toggleCfg?.key && lower === toggleCfg.key && plain) toggleOption();
      } else {
        if (lower === "h" && plain) return setUiHidden(!flags.uiHidden);
        if (flags.uiHidden && (key === " " || key === "Enter" || key === "Escape")) {
          e.preventDefault();
          return setUiHidden(false);
        }
        if (!flags.uiHidden && flags.awaitingChoice && /^[1-9]$/.test(key)) {
          e.preventDefault();
          return choice.pick(Number(key));
        }
        if (key === " " || key === "Enter") {
          // let focused buttons (choices, end card) handle their own activation
          const ae = document.activeElement;
          if (ae?.tagName === "BUTTON" && ae.closest("#choiceOverlay, #veil")) return;
          // HUD/dev buttons keep focus after a click; don't let Space re-trigger them
          if (ae?.tagName === "BUTTON") ae.blur();
          if (!flags.awaitingChoice) {
            e.preventDefault();
            advance();
          }
        }
      }
      // Dev panel: double-press D
      if (lower === "d" && plain) {
        const now = performance.now();
        if (now - lastD < 300) { toggleDev(); lastD = 0; } else lastD = now;
      }
      if (lower === "m" && plain) toggleMute();
    });

    // Browsers hold music until the first gesture
    const unlock = () => audio.resume();
    document.addEventListener("pointerdown", unlock, { once: true });
    document.addEventListener("keydown", unlock, { once: true });

    window.addEventListener("resize", () => { stage.alignPortraits(); text.fit(); });

    const hideBtn = byId("hideUiToggle");
    hideBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      setUiHidden(!flags.uiHidden);
      hideBtn.blur();
    });
    muteBtn?.addEventListener("click", toggleMute);
    byId("devToggle")?.addEventListener("click", () => toggleDev());
  }

  return {
    start() {
      buildDev();
      bindInput();
      store.onChange(refreshHUD);
      refreshHUD();
      updateMuteIcon();
      if (new URLSearchParams(location.search).get("dev") === "1") toggleDev(true);
      setupTitle();
    },
    // After the end credits: wipe the save and start over from the title
    returnToTitle() {
      store.clearSave();
      location.reload();
    },
  };
}
