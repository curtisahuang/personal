(function () {
  "use strict";

  /**
   * Save / load to localStorage.
   * Only raw progress is stored; multipliers and presents-per-click are rebuilt
   * by re-applying purchased upgrades in config order, so config tweaks are
   * picked up by old saves.
   */

  var PC = window.PRESENT_CLICKER;
  if (!PC || !PC.state) return;

  var KEY = "present-clicker-save-v1";
  var state = PC.state;
  var disabled = false; // set after a reset so the unload save can't undo it

  function serialize() {
    return {
      v: 1,
      savedAt: Date.now(),
      presents: state.presents,
      totalPresents: state.totalPresents,
      producersOwned: state.producersOwned,
      producerLevels: state.producerLevels,
      purchasedUpgrades: Array.from(state.purchasedUpgrades),
      flags: state.flags,
      shopsVisible: state.shopsVisible
    };
  }

  function save() {
    if (disabled) return false;
    try {
      window.localStorage.setItem(KEY, JSON.stringify(serialize()));
      return true;
    } catch (e) {
      return false; // private mode / storage full: play on without saving
    }
  }

  function num(v) {
    return typeof v === "number" && isFinite(v) && v >= 0 ? v : 0;
  }

  // Apply a parsed save object onto a fresh state. Returns true on success.
  function applySave(data) {
    if (!data || typeof data !== "object") return false;

    PC.resetState();

    state.presents = num(data.presents);
    state.totalPresents = Math.max(num(data.totalPresents), state.presents);

    PC.PRODUCERS.forEach(function (p) {
      if (data.producersOwned) state.producersOwned[p.id] = Math.floor(num(data.producersOwned[p.id]));
      if (data.producerLevels) state.producerLevels[p.id] = Math.max(1, Math.floor(num(data.producerLevels[p.id])));
    });

    var owned = new Set(Array.isArray(data.purchasedUpgrades) ? data.purchasedUpgrades : []);
    PC.UPGRADES.forEach(function (u) {
      if (!owned.has(u.id)) return;
      state.purchasedUpgrades.add(u.id);
      PC.applyUpgradeEffect(u, { silent: true });
    });

    if (data.flags && typeof data.flags === "object") {
      Object.keys(state.flags).forEach(function (k) {
        if (data.flags[k] === true) state.flags[k] = true;
      });
    }
    state.shopsVisible = !!data.shopsVisible;

    PC.recalcPps();
    return true;
  }

  function load() {
    var raw = null;
    try {
      raw = window.localStorage.getItem(KEY);
    } catch (e) {
      return false;
    }
    if (!raw) return false;
    try {
      return applySave(JSON.parse(raw));
    } catch (e) {
      return false;
    }
  }

  function clear() {
    disabled = true;
    try {
      window.localStorage.removeItem(KEY);
    } catch (e) { /* ignore */ }
  }

  function startAutosave() {
    window.setInterval(save, 10000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") save();
    });
    window.addEventListener("pagehide", save);
  }

  PC.save = {
    KEY: KEY,
    save: save,
    load: load,
    clear: clear,
    applySave: applySave,
    serialize: serialize,
    startAutosave: startAutosave
  };
})();
