(function () {
  "use strict";

  /**
   * Core game state and progression math.
   * - Reads producer/upgrade configuration from window.PRESENT_CLICKER_PRODUCERS/UPGRADES
   *   (populated by assets/config.producers.js and assets/config.upgrades.js).
   * - Exposes state and helpers on window.PRESENT_CLICKER for other modules to use.
   */

  var PC = window.PRESENT_CLICKER || {};
  var PRODUCERS = window.PRESENT_CLICKER_PRODUCERS || [];
  var UPGRADES = window.PRESENT_CLICKER_UPGRADES || [];

  var state = {
    presents: 0,
    totalPresents: 0,
    presentsPerClick: 1,
    // Fraction of presents/second added to every click (0.01 = 1%).
    clickPpsShare: 0,
    presentsPerSecond: 0,
    producersOwned: {},
    // Per-producer upgrade levels (1 = base). Upgrades can go as high as you can afford.
    producerLevels: {},
    multipliers: {
      global: 1,
      byType: {},
      byId: {}
    },
    purchasedUpgrades: new Set(),
    flags: {
      proofreadingCut: false,
      satanSummoned: false
    },
    gates: {
      open: false,
      openedAtMs: 0,
      lastStageIndex: -1,
      ui: null
    },
    // When true, show all producers/upgrades in the UI (even if not yet unlocked).
    // Purchase rules still respect unlock conditions and costs.
    shopsVisible: false,
    devConsole: {
      element: null,
      visible: false,
      presentsInput: null
    }
  };

  var producerById = {};
  PRODUCERS.forEach(function (p) {
    producerById[p.id] = p;
    if (!state.multipliers.byType[p.type]) {
      state.multipliers.byType[p.type] = 1;
    }
    state.producersOwned[p.id] = 0;
    state.producerLevels[p.id] = 1;
  });

  var upgradeById = {};
  UPGRADES.forEach(function (u) {
    upgradeById[u.id] = u;
  });

  function getProducerLevel(producerId) {
    return state.producerLevels[producerId] || 1;
  }

  function getProducerCost(producer) {
    var owned = state.producersOwned[producer.id] || 0;
    var cost = producer.baseCost * Math.pow(producer.costMultiplier, owned);
    return Math.ceil(cost);
  }

  // Level-up cost: baseCost * 10 * 3^(level - 1).
  // Each level adds one more basePps per unit owned, so the payoff grows
  // linearly while the cost grows exponentially. That keeps levels a handful
  // of meaningful purchases (~10-15 per producer over a full run) instead of
  // something income outruns until you are clicking "Level up" thousands
  // of times (the old baseCost * 5 * level^2 curve did exactly that).
  //
  // Past LEVEL_COST_SOFTCAP the curve eases from exponential to polynomial
  // (continuous at the switch) so the price keeps climbing but stays a finite
  // number. 3^(level-1) alone overflows to Infinity around level 640, which
  // only old saves from the quadratic era can reach. Nobody can afford a
  // level that high anyway: level 60 already costs ~1e29 x baseCost.
  var LEVEL_COST_BASE = 10;
  var LEVEL_COST_GROWTH = 3;
  var LEVEL_COST_SOFTCAP = 60;
  var LEVEL_COST_TAIL_POWER = 8;

  function getProducerUpgradeCost(producer) {
    var level = getProducerLevel(producer.id);
    var expLevel = Math.min(level, LEVEL_COST_SOFTCAP);
    var cost = producer.baseCost * LEVEL_COST_BASE * Math.pow(LEVEL_COST_GROWTH, expLevel - 1);
    if (level > LEVEL_COST_SOFTCAP) {
      cost *= Math.pow(level / LEVEL_COST_SOFTCAP, LEVEL_COST_TAIL_POWER);
    }
    return Math.ceil(cost);
  }

  function getRitualGateBoost() {
    if (!state.gates.open || !state.gates.openedAtMs) return 1;

    var now = performance.now();
    var elapsedSeconds = (now - state.gates.openedAtMs) / 1000;
    if (elapsedSeconds < 0) elapsedSeconds = 0;

    // Exponential decay from ~6.66x down towards 0, clamped at 0.5x.
    // 6.66 * exp(-k * t) = 0.5 at t = 399.6s (~6.66 minutes)
    // => k = ln(6.66 / 0.5) / 399.6
    var initialBoost = 6.66;
    var targetSeconds = 6.66 * 60;
    var k = Math.log(initialBoost / 0.5) / targetSeconds;
    var boost = initialBoost * Math.exp(-k * elapsedSeconds);
    if (boost < 0.5) boost = 0.5;
    return boost;
  }

  function getMultiplierForProducer(producer) {
    var byType = state.multipliers.byType[producer.type] || 1;
    var byId = state.multipliers.byId[producer.id] || 1;
    var result = state.multipliers.global * byType * byId;

    if (producer.type === "ritual") {
      result *= getRitualGateBoost();
    }

    return result;
  }

  function recalcPps() {
    var total = 0;

    PRODUCERS.forEach(function (producer) {
      var owned = state.producersOwned[producer.id] || 0;
      if (!owned) return;

      var level = getProducerLevel(producer.id);
      var unitPps = producer.basePps * level * getMultiplierForProducer(producer);
      total += unitPps * owned;
    });

    state.presentsPerSecond = total;
  }

  function isProducerUnlocked(producer) {
    if (typeof producer.unlockAtPresents === "number" &&
        state.totalPresents < producer.unlockAtPresents) {
      return false;
    }

    if (typeof producer.unlockAtPps === "number" &&
        state.presentsPerSecond < producer.unlockAtPps) {
      return false;
    }

    if (producer.requiresFlag && !state.flags[producer.requiresFlag]) {
      return false;
    }

    return true;
  }

  function isUpgradeUnlocked(upgrade) {
    if (state.purchasedUpgrades.has(upgrade.id)) return false;

    var unlock = upgrade.unlock || {};
    if (unlock.flag && !state.flags[unlock.flag]) return false;
    if (unlock.upgrade && !state.purchasedUpgrades.has(unlock.upgrade)) return false;
    if (typeof unlock.totalPresents === "number" &&
        state.totalPresents < unlock.totalPresents) {
      return false;
    }
    if (typeof unlock.pps === "number" &&
        state.presentsPerSecond < unlock.pps) {
      return false;
    }

    return true;
  }

  // What one click earns: the flat per-click value plus a share of
  // presents/second, so clicking stays worth doing once automation takes over.
  function getPresentsPerClick() {
    return state.presentsPerClick + state.presentsPerSecond * state.clickPpsShare;
  }

  function spendPresents(amount) {
    state.presents -= amount;
    if (state.presents < 0) state.presents = 0;
  }

  function earnPresents(amount) {
    state.presents += amount;
    state.totalPresents += amount;
  }

  function applySingleEffect(effect) {
    if (!effect || !effect.type) return;

    if (effect.type === "ppcMultiplier") {
      state.presentsPerClick *= effect.value;
    } else if (effect.type === "ppcAdd") {
      state.presentsPerClick += effect.value;
    } else if (effect.type === "ppcPpsShare") {
      state.clickPpsShare += effect.value;
    } else if (effect.type === "typeMultiplier") {
      var current = state.multipliers.byType[effect.targetType] || 1;
      state.multipliers.byType[effect.targetType] = current * effect.value;
    } else if (effect.type === "producerMultiplier") {
      var currentIdMulti = state.multipliers.byId[effect.targetId] || 1;
      state.multipliers.byId[effect.targetId] = currentIdMulti * effect.value;
    } else if (effect.type === "globalMultiplier") {
      state.multipliers.global *= effect.value;
    } else if (effect.type === "setFlag") {
      state.flags[effect.flag] = effect.value;
    }
  }

  // opts.silent: re-applying from a save, so skip any narrative side effects.
  function applyUpgradeEffect(upgrade, opts) {
    var effects = Array.isArray(upgrade.effect) ? upgrade.effect : [upgrade.effect];
    effects.forEach(applySingleEffect);
    recalcPps();

    if (!(opts && opts.silent) && typeof PC.onUpgradeApplied === "function") {
      PC.onUpgradeApplied(upgrade);
    }
  }

  // Back to a fresh hire: zero presents, nothing owned, no flags.
  function resetState() {
    state.presents = 0;
    state.totalPresents = 0;
    state.presentsPerClick = 1;
    state.clickPpsShare = 0;
    state.presentsPerSecond = 0;
    state.multipliers.global = 1;
    state.multipliers.byId = {};
    PRODUCERS.forEach(function (p) {
      state.multipliers.byType[p.type] = 1;
      state.producersOwned[p.id] = 0;
      state.producerLevels[p.id] = 1;
    });
    state.purchasedUpgrades = new Set();
    Object.keys(state.flags).forEach(function (k) { state.flags[k] = false; });
    state.gates.open = false;
    state.gates.openedAtMs = 0;
    state.gates.lastStageIndex = -1;
  }

  // Expose core state and helpers on a single namespace.
  PC.PRODUCERS = PRODUCERS;
  PC.UPGRADES = UPGRADES;
  PC.state = state;
  PC.producerById = producerById;
  PC.upgradeById = upgradeById;

  PC.getProducerLevel = getProducerLevel;
  PC.getProducerCost = getProducerCost;
  PC.getProducerUpgradeCost = getProducerUpgradeCost;
  PC.getRitualGateBoost = getRitualGateBoost;
  PC.getMultiplierForProducer = getMultiplierForProducer;
  PC.recalcPps = recalcPps;
  PC.isProducerUnlocked = isProducerUnlocked;
  PC.isUpgradeUnlocked = isUpgradeUnlocked;
  PC.getPresentsPerClick = getPresentsPerClick;
  PC.spendPresents = spendPresents;
  PC.earnPresents = earnPresents;
  PC.applyUpgradeEffect = applyUpgradeEffect;
  PC.resetState = resetState;

  window.PRESENT_CLICKER = PC;
})();