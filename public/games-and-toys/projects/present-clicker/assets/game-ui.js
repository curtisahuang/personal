(function () {
  "use strict";

  /**
   * UI wiring, interactions, and main game loop.
   * Relies on:
   * - window.PRESENT_CLICKER.PRODUCERS / .UPGRADES / .state from game-state.js
   * - window.PRESENT_CLICKER.log.* from game-logging.js
   * - window.PRESENT_CLICKER.fx / .twist / .save (optional, degrade gracefully)
   */

  var PC = window.PRESENT_CLICKER;
  if (!PC) return;

  var PRODUCERS = PC.PRODUCERS || [];
  var UPGRADES = PC.UPGRADES || [];
  var state = PC.state;
  if (!state) return;

  var producerById = PC.producerById || {};
  var upgradeById = PC.upgradeById || {};

  var logModule = PC.log || {};
  var addLog = logModule.addLog || function () {};
  var logProducerPurchase = logModule.logProducerPurchase || function () {};
  var logUpgradePurchase = logModule.logUpgradePurchase || function () {};
  var logShopUpgrade = logModule.logShopUpgrade || function () {};
  var maybeLogMorale = logModule.maybeLogMorale || function () {};
  var updateGatesStatus = logModule.updateGatesStatus || function () {};
  var updateStoryForState = logModule.updateStoryForState || function () {};

  var noop = function () {};
  var fx = PC.fx || {
    burst: noop, floatText: noop, squash: noop, pop: noop, shake: noop,
    centerOf: function () { return { x: 0, y: 0 }; }, initAmbient: noop,
    isReduced: function () { return true; }
  };

  var getProducerCost = PC.getProducerCost;
  var getProducerLevel = PC.getProducerLevel;
  var getProducerUpgradeCost = PC.getProducerUpgradeCost;
  var getRitualGateBoost = PC.getRitualGateBoost;
  var isProducerUnlocked = PC.isProducerUnlocked;
  var isUpgradeUnlocked = PC.isUpgradeUnlocked;
  var recalcPps = PC.recalcPps;
  var spendPresents = PC.spendPresents;
  var earnPresents = PC.earnPresents;

  var presentCountEl = document.getElementById("present-count");
  var ppsCountEl = document.getElementById("pps-count");
  var ppcHintEl = document.getElementById("ppc-hint");
  var presentButton = document.getElementById("present-button");
  var presentEmoji = presentButton ? presentButton.querySelector(".present-emoji") : null;
  var presentStage = document.getElementById("present-stage");
  var producersListEl = document.getElementById("producers-list");
  var upgradesListEl = document.getElementById("upgrades-list");
  var shopsToggleButton = document.getElementById("shops-toggle-button");
  var settingsButton = document.getElementById("settings-button");
  var settingsModal = document.getElementById("settings-modal");
  var settingsCloseButton = settingsModal
    ? settingsModal.querySelector(".settings-close-button")
    : null;
  var resetButton = document.getElementById("reset-button");
  var gameShell = document.querySelector(".game-shell");

  if (!presentButton || !presentCountEl || !ppsCountEl) {
    return;
  }

  var producerViews = new Map();
  var upgradeViews = new Map();

  // Only touch the DOM when text actually changes (the loop runs 10x/sec).
  function setText(el, text) {
    if (el && el.__text !== text) {
      el.__text = text;
      el.textContent = text;
    }
  }

  function textFor(item, field) {
    if (PC.twist && PC.twist.textFor) return PC.twist.textFor(item, field);
    return item[field];
  }

  function formatNumber(value) {
    if (!isFinite(value)) return "∞";

    // Show full integers (with grouping) up to 1 quadrillion.
    if (Math.abs(value) < 1e15) {
      return Math.floor(value).toLocaleString("en-US");
    }

    // For truly enormous numbers, fall back to compact notation.
    var units = NUMBER_UNITS;
    var unitIndex = -1;
    var v = value;

    while (v >= 1000 && unitIndex < units.length - 1) {
      v /= 1000;
      unitIndex += 1;
    }

    // Beyond the named units, switch to scientific notation: 4.56e42.
    if (v >= 1000) return formatScientific(value, 2);

    var decimals;
    if (v < 10) decimals = 2;
    else if (v < 100) decimals = 1;
    else decimals = 0;

    return v.toFixed(decimals) + units[unitIndex];
  }

  // K through Dc (1e33). Past that, numbers render as scientific notation.
  var NUMBER_UNITS = ["K", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

  function formatScientific(value, decimals) {
    return value.toExponential(decimals).replace("e+", "e");
  }

  // Short form for floating numbers: 1.2K, 3.4M...
  function formatShort(value) {
    if (value < 1000) return String(Math.floor(value));
    var units = NUMBER_UNITS;
    var i = -1;
    var v = value;
    while (v >= 1000 && i < units.length - 1) {
      v /= 1000;
      i += 1;
    }
    if (v >= 1000) return formatScientific(value, 1);
    return (v < 10 ? v.toFixed(1) : Math.floor(v)) + units[i];
  }

  // ---------------------------------------------------------------------
  // Juicy counter: the displayed number eases toward the real one.
  // ---------------------------------------------------------------------

  var displayPresents = 0;
  var counterRunning = false;
  var counterLast = 0;

  function kickCounter() {
    if (counterRunning) return;
    counterRunning = true;
    counterLast = performance.now();
    window.requestAnimationFrame(counterFrame);
  }

  function counterFrame(now) {
    var dt = Math.min(0.1, (now - counterLast) / 1000);
    counterLast = now;
    var target = state.presents;
    var diff = target - displayPresents;
    if (fx.isReduced() || Math.abs(diff) < 1) {
      displayPresents = target;
    } else {
      displayPresents += diff * Math.min(1, dt * 14);
    }
    setText(presentCountEl, formatNumber(Math.floor(displayPresents)));
    if (displayPresents !== target) {
      window.requestAnimationFrame(counterFrame);
    } else {
      counterRunning = false;
    }
  }

  function updateStatsUI() {
    kickCounter();
    setText(ppsCountEl, formatNumber(state.presentsPerSecond));
    if (ppcHintEl) setText(ppcHintEl, "+" + formatNumber(PC.getPresentsPerClick()) + " per click");
    updateConveyor();
  }

  // The conveyor under the present speeds up with production (by order of magnitude).
  var lastBeltTier = -1;
  function updateConveyor() {
    var pps = state.presentsPerSecond;
    var tier = pps <= 0 ? 0 : Math.min(8, 1 + Math.floor(Math.log(pps + 1) / Math.LN10));
    if (tier === lastBeltTier) return;
    lastBeltTier = tier;
    var duration = tier === 0 ? 0 : Math.max(1.6, 14 - tier * 1.6);
    document.body.style.setProperty("--belt-duration", duration ? duration + "s" : "0s");
    document.body.classList.toggle("belt-idle", tier === 0);
  }

  // ---------------------------------------------------------------------
  // Shop rendering
  // ---------------------------------------------------------------------

  function showCard(view, visible) {
    if (visible === view.shown) return;
    view.shown = visible;
    view.card.style.display = visible ? "" : "none";
    // Slide newly revealed cards in (skip the very first paint).
    if (visible && initialized) fx.pop(view.card, "shop-card--enter");
  }

  function markAffordable(view, canAfford) {
    if (view.affordable === canAfford) return;
    var was = view.affordable;
    view.affordable = canAfford;
    if (canAfford && was === false && view.shown) fx.pop(view.card, "shop-card--ready");
  }

  function updateProducersUI() {
    PRODUCERS.forEach(function (producer) {
      var view = producerViews.get(producer.id);
      if (!view) return;

      var unlocked = isProducerUnlocked(producer);
      var revealAll = state.shopsVisible;

      if (!unlocked && !revealAll) {
        showCard(view, false);
        return;
      }
      showCard(view, true);

      var cost = getProducerCost(producer);
      var owned = state.producersOwned[producer.id] || 0;
      var level = getProducerLevel(producer.id);
      var unitPps = producer.basePps * level * PC.getMultiplierForProducer(producer);
      var upgradeCost = getProducerUpgradeCost(producer);

      setText(view.nameEl, textFor(producer, "name"));
      setText(view.descEl, textFor(producer, "description"));
      setText(view.flavorEl, textFor(producer, "flavor") || "");
      setText(view.costEl, formatNumber(cost) + " 🎁");
      setText(view.countEl, String(owned));
      setText(view.ppsEl, "+" + formatNumber(unitPps) + "/sec each");
      setText(view.levelEl, "Lvl " + level);
      setText(view.upgradeCostEl, "Level up: " + formatNumber(upgradeCost) + " 🎁");

      var canAfford = unlocked && state.presents >= cost;
      view.card.classList.toggle("shop-card--disabled", !canAfford);
      view.card.classList.toggle("shop-card--locked", !unlocked);
      view.card.setAttribute("aria-disabled", canAfford ? "false" : "true");
      markAffordable(view, canAfford);

      // Progress toward affording the next one.
      var progress = Math.min(1, state.presents / cost);
      var pct = Math.round(progress * 100);
      if (view.pct !== pct) {
        view.pct = pct;
        view.card.style.setProperty("--afford", String(progress));
      }

      view.upgradeButton.disabled = state.presents < upgradeCost || !unlocked;
    });
  }

  function updateShopsVisibility() {
    var revealAll = state.shopsVisible;

    if (shopsToggleButton) {
      shopsToggleButton.textContent = revealAll
        ? "Show only unlocked"
        : "Reveal all shops & upgrades";
      shopsToggleButton.setAttribute("aria-pressed", revealAll ? "true" : "false");
    }

    updateProducersUI();
    updateUpgradesUI();
  }

  function updateUpgradesUI() {
    UPGRADES.forEach(function (upgrade) {
      var view = upgradeViews.get(upgrade.id);
      if (!view) return;

      var revealAll = state.shopsVisible;
      var purchased = state.purchasedUpgrades.has(upgrade.id);
      var meetsUnlock = isUpgradeUnlocked(upgrade);

      if (!purchased && !meetsUnlock && !revealAll) {
        showCard(view, false);
        return;
      }
      showCard(view, true);

      setText(view.nameEl, textFor(upgrade, "name"));
      setText(view.descEl, textFor(upgrade, "description"));
      setText(view.costEl, formatNumber(upgrade.cost) + " 🎁");

      if (purchased) {
        view.card.disabled = true;
        view.card.classList.add("shop-card--purchased");
        view.purchasedEl.style.display = "";
      } else {
        view.card.classList.remove("shop-card--purchased");
        view.purchasedEl.style.display = "none";
        var canAfford = state.presents >= upgrade.cost && meetsUnlock;
        view.card.disabled = !canAfford;
        markAffordable(view, canAfford);
      }
    });

    updateGatesUI();
  }

  // Called when the twist flips, so names/descriptions update immediately.
  function refreshShopText() {
    updateProducersUI();
    updateUpgradesUI();
  }

  // ---------------------------------------------------------------------
  // Purchases
  // ---------------------------------------------------------------------

  function spendFeedback(amount) {
    var r = presentCountEl.getBoundingClientRect();
    fx.floatText(r.left + r.width / 2, r.top, "-" + formatShort(amount), {
      color: "#fca5a5",
      size: 16
    });
    fx.pop(presentCountEl, "stat-value--spend");
  }

  function buyProducer(id) {
    var producer = producerById[id];
    if (!producer) return;
    if (!isProducerUnlocked(producer)) return;

    var view = producerViews.get(id);
    var cost = getProducerCost(producer);
    if (state.presents < cost) {
      if (view) fx.pop(view.card, "shop-card--nope");
      return;
    }

    spendPresents(cost);
    state.producersOwned[id] = (state.producersOwned[id] || 0) + 1;

    logProducerPurchase(producer, state.producersOwned[id]);

    if (view) {
      fx.pop(view.card, "shop-card--bought");
      fx.pop(view.countEl, "fx-pop");
      var c = fx.centerOf(view.card);
      fx.burst(c.x, c.y, {
        count: 18,
        palette: producer.type === "ritual" || state.flags.satanSummoned ? "hell" : "festive",
        kind: producer.type === "ritual" ? "ember" : "confetti",
        speed: 240
      });
    }
    spendFeedback(cost);

    recalcPps();
    updateStatsUI();
    updateProducersUI();
    updateUpgradesUI();
  }

  function upgradeProducer(id) {
    var producer = producerById[id];
    if (!producer) return;
    if (!isProducerUnlocked(producer)) return;

    var upgradeCost = getProducerUpgradeCost(producer);
    if (state.presents < upgradeCost) return;

    spendPresents(upgradeCost);
    state.producerLevels[id] = (state.producerLevels[id] || 1) + 1;
    var newLevel = state.producerLevels[id];

    logShopUpgrade(producer, newLevel);

    var view = producerViews.get(id);
    if (view) {
      fx.pop(view.levelEl, "fx-pop");
      var c = fx.centerOf(view.upgradeButton);
      fx.burst(c.x, c.y, { count: 12, kind: "sparkle", palette: "gold", speed: 200 });
    }
    spendFeedback(upgradeCost);

    recalcPps();
    updateStatsUI();
    updateProducersUI();
    updateUpgradesUI();
  }

  function buyUpgrade(id) {
    if (state.purchasedUpgrades.has(id)) return;

    var upgrade = upgradeById[id];
    if (!upgrade) return;
    if (!isUpgradeUnlocked(upgrade)) return;
    if (state.presents < upgrade.cost) return;

    spendPresents(upgrade.cost);
    state.purchasedUpgrades.add(id);

    var view = upgradeViews.get(id);
    if (view) {
      fx.pop(view.card, "shop-card--stamp");
      var c = fx.centerOf(view.card);
      fx.burst(c.x, c.y, {
        count: 22,
        kind: "sparkle",
        palette: state.flags.satanSummoned ? "hell" : "gold",
        speed: 260
      });
    }
    spendFeedback(upgrade.cost);

    if (id !== "summon_santa") {
      addLog(textFor(upgrade, "name") + " acquired.", "system");
      logUpgradePurchase(upgrade);
    } else {
      addLog("Morale visit approved. The intern has been handed the memo.", "memo");
    }

    PC.applyUpgradeEffect(upgrade);

    updateStatsUI();
    updateProducersUI();
    updateUpgradesUI();
    if (PC.save) PC.save.save();
  }

  // ---------------------------------------------------------------------
  // Building the shop cards
  // ---------------------------------------------------------------------

  function make(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function initProducersUI() {
    if (!producersListEl) return;

    PRODUCERS.forEach(function (producer) {
      var card = make("div", "shop-card");
      card.style.display = "none";
      card.setAttribute("role", "button");
      card.tabIndex = 0;
      if (producer.type === "ritual") card.classList.add("shop-card--ritual");

      var top = make("div", "shop-card-top");
      var left = make("div", "shop-card-text");
      var nameEl = make("div", "shop-card-name", producer.name);
      var descEl = make("div", "shop-card-desc", producer.description);
      left.appendChild(nameEl);
      left.appendChild(descEl);

      var countWrap = make("div", "shop-card-count");
      countWrap.appendChild(make("span", "shop-card-count-label", "owned"));
      var countEl = make("span", "shop-card-count-value", "0");
      countWrap.appendChild(countEl);

      top.appendChild(left);
      top.appendChild(countWrap);

      var bottom = make("div", "shop-card-bottom");
      var meta = make("div", "shop-card-meta");
      var costEl = make("span", "shop-card-cost");
      var ppsEl = make("span", "shop-card-pps");
      var levelEl = make("span", "shop-card-level");
      meta.appendChild(costEl);
      meta.appendChild(ppsEl);
      meta.appendChild(levelEl);

      var flavorEl = make("div", "shop-card-flavor", producer.flavor || "");

      var upgradeRow = make("div", "shop-card-upgrade-row");
      var upgradeButton = make("button", "shop-card-upgrade-button");
      upgradeButton.type = "button";
      var upgradeCostEl = make("span", "shop-card-upgrade-cost");
      upgradeButton.appendChild(upgradeCostEl);
      upgradeButton.addEventListener("click", function (event) {
        event.stopPropagation();
        upgradeProducer(producer.id);
      });
      upgradeButton.addEventListener("keydown", function (event) {
        event.stopPropagation();
      });
      upgradeRow.appendChild(upgradeButton);

      bottom.appendChild(meta);
      bottom.appendChild(flavorEl);
      bottom.appendChild(upgradeRow);

      card.appendChild(make("span", "shop-card-progress"));
      card.appendChild(top);
      card.appendChild(bottom);

      card.addEventListener("click", function () {
        buyProducer(producer.id);
      });
      card.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          buyProducer(producer.id);
        }
      });

      producersListEl.appendChild(card);

      producerViews.set(producer.id, {
        card: card,
        nameEl: nameEl,
        descEl: descEl,
        flavorEl: flavorEl,
        costEl: costEl,
        countEl: countEl,
        ppsEl: ppsEl,
        levelEl: levelEl,
        upgradeButton: upgradeButton,
        upgradeCostEl: upgradeCostEl,
        shown: false,
        affordable: null
      });
    });
  }

  function initUpgradesUI() {
    if (!upgradesListEl) return;

    // Cheapest first, so the list reads as a progression.
    var sorted = UPGRADES.slice().sort(function (a, b) { return a.cost - b.cost; });

    sorted.forEach(function (upgrade) {
      var card = make("button", "shop-card shop-card--upgrade");
      card.type = "button";
      card.style.display = "none";
      if (upgrade.id === "summon_santa") card.classList.add("shop-card--summon");
      if (upgrade.unlock && upgrade.unlock.flag === "satanSummoned") card.classList.add("shop-card--pact");

      var top = make("div", "shop-card-top");
      var left = make("div", "shop-card-text");
      var nameEl = make("div", "shop-card-name", upgrade.name);
      var descEl = make("div", "shop-card-desc", upgrade.description);
      left.appendChild(nameEl);
      left.appendChild(descEl);
      top.appendChild(left);

      var bottom = make("div", "shop-card-bottom");
      var meta = make("div", "shop-card-meta");
      var costEl = make("span", "shop-card-cost");
      var purchasedEl = make("span", "shop-card-purchased-mark", "✓ approved");
      purchasedEl.style.display = "none";
      meta.appendChild(costEl);
      meta.appendChild(purchasedEl);
      bottom.appendChild(meta);

      card.appendChild(top);
      card.appendChild(bottom);
      card.appendChild(make("span", "shop-card-stamp", "APPROVED"));

      card.addEventListener("click", function () {
        buyUpgrade(upgrade.id);
      });

      upgradesListEl.appendChild(card);

      upgradeViews.set(upgrade.id, {
        card: card,
        nameEl: nameEl,
        descEl: descEl,
        costEl: costEl,
        purchasedEl: purchasedEl,
        shown: false,
        affordable: null
      });
    });

    // Gates toggle card (appears once rituals exist)
    var gatesCard = make("button", "shop-card shop-card--upgrade shop-card--gates");
    gatesCard.type = "button";
    gatesCard.style.display = "none";

    var gatesTop = make("div", "shop-card-top");
    var gatesLeft = make("div", "shop-card-text");
    var gatesNameEl = make("div", "shop-card-name", "OPEN THE GATES");
    var gatesDescEl = make("div", "shop-card-desc");
    gatesLeft.appendChild(gatesNameEl);
    gatesLeft.appendChild(gatesDescEl);
    gatesTop.appendChild(gatesLeft);

    var gatesBottom = make("div", "shop-card-bottom");
    var gatesMeta = make("div", "shop-card-meta");
    var gatesCostEl = make("span", "shop-card-cost");
    var gatesStatusEl = make("span", "shop-card-pps");
    gatesMeta.appendChild(gatesCostEl);
    gatesMeta.appendChild(gatesStatusEl);
    gatesBottom.appendChild(gatesMeta);
    gatesBottom.appendChild(make("div", "shop-card-flavor",
      "Costs about one minute of current automatic output each time you open it."));

    gatesCard.appendChild(gatesTop);
    gatesCard.appendChild(gatesBottom);
    gatesCard.addEventListener("click", function () {
      toggleGates();
    });

    upgradesListEl.insertBefore(gatesCard, upgradesListEl.firstChild);

    state.gates.ui = {
      card: gatesCard,
      nameEl: gatesNameEl,
      descEl: gatesDescEl,
      costEl: gatesCostEl,
      statusEl: gatesStatusEl
    };
  }

  // ---------------------------------------------------------------------
  // Clicking the present
  // ---------------------------------------------------------------------

  var clickStreak = 0;
  var lastClickAt = 0;

  function registerClick(event) {
    var gained = PC.getPresentsPerClick();
    earnPresents(gained);

    var now = performance.now();
    clickStreak = now - lastClickAt < 450 ? clickStreak + 1 : 0;
    lastClickAt = now;

    // Pointer position, or the button center for keyboard "clicks".
    var x, y;
    if (event && event.detail > 0 && (event.clientX || event.clientY)) {
      x = event.clientX;
      y = event.clientY;
    } else {
      var c = fx.centerOf(presentButton);
      x = c.x;
      y = c.y - 30;
    }

    var twist = state.flags.satanSummoned;
    fx.squash(presentEmoji);
    fx.floatText(x, y - 18, "+" + formatShort(gained), {
      color: twist ? "#fdba74" : "#fef9c3",
      size: Math.min(34, 20 + clickStreak * 0.6)
    });
    fx.burst(x, y, {
      count: 6 + Math.min(10, clickStreak),
      palette: twist ? "hell" : "festive",
      kind: twist ? "ember" : "confetti",
      speed: 230 + Math.min(200, clickStreak * 10)
    });
    fx.pop(presentCountEl, "stat-value--bump");

    updateStatsUI();
    updateProducersUI();
    updateUpgradesUI();
  }

  // ---------------------------------------------------------------------
  // Settings modal
  // ---------------------------------------------------------------------

  var modalCloseTimer = null;

  function openSettingsModal() {
    if (!settingsModal || !settingsButton) return;
    window.clearTimeout(modalCloseTimer);
    settingsModal.classList.remove("settings-modal--closing");
    settingsModal.removeAttribute("hidden");
    settingsButton.setAttribute("aria-expanded", "true");
    if (settingsCloseButton) settingsCloseButton.focus({ preventScroll: true });
  }

  function closeSettingsModal() {
    if (!settingsModal || !settingsButton || settingsModal.hasAttribute("hidden")) return;
    settingsButton.setAttribute("aria-expanded", "false");
    settingsModal.classList.add("settings-modal--closing");
    resetConfirmArmed(false);
    modalCloseTimer = window.setTimeout(function () {
      settingsModal.setAttribute("hidden", "");
      settingsModal.classList.remove("settings-modal--closing");
    }, fx.isReduced() ? 0 : 160);
  }

  var resetArmed = false;
  function resetConfirmArmed(on) {
    resetArmed = on;
    if (!resetButton) return;
    resetButton.textContent = on ? "Really quit? Click again" : "Quit your job (reset progress)";
    resetButton.classList.toggle("danger-button--armed", on);
  }

  function attachEvents() {
    presentButton.addEventListener("click", registerClick);

    if (shopsToggleButton) {
      shopsToggleButton.addEventListener("click", function () {
        state.shopsVisible = !state.shopsVisible;
        updateShopsVisibility();
      });
    }

    if (resetButton) {
      resetButton.addEventListener("click", function () {
        if (!resetArmed) {
          resetConfirmArmed(true);
          return;
        }
        if (PC.save) PC.save.clear();
        window.location.reload();
      });
    }

    if (settingsButton && settingsModal) {
      settingsButton.addEventListener("click", function () {
        var isOpen = !settingsModal.hasAttribute("hidden");
        if (isOpen) closeSettingsModal();
        else openSettingsModal();
      });

      if (settingsCloseButton) {
        settingsCloseButton.addEventListener("click", closeSettingsModal);
      }

      settingsModal.addEventListener("click", function (event) {
        if (event.target === settingsModal) closeSettingsModal();
      });

      document.addEventListener("keydown", function (event) {
        if ((event.key === "Escape" || event.key === "Esc") && !settingsModal.hasAttribute("hidden")) {
          closeSettingsModal();
        }
      });
    }

    // Toggle dev console with the "d" key.
    document.addEventListener("keydown", function (event) {
      var tag = (event.target && event.target.tagName) ? event.target.tagName.toLowerCase() : "";
      if (tag === "input" || tag === "textarea") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "d" || event.key === "D") {
        if (typeof PC.toggleDevConsole === "function") PC.toggleDevConsole();
      }
    });
  }

  // ---------------------------------------------------------------------
  // The Gates
  // ---------------------------------------------------------------------

  function getGatesToggleCost() {
    var pps = state.presentsPerSecond;
    if (!pps || pps <= 0) return 0;
    // Roughly one minute of current automatic production.
    return Math.ceil(pps * 60);
  }

  function updateGatesBodyClass() {
    document.body.classList.toggle("gates-open", !!state.gates.open);
  }

  function openGates() {
    var cost = getGatesToggleCost();
    if (cost > 0 && state.presents < cost) {
      addLog("You reach for the Ritual Circle, but accounting shakes its head.");
      return;
    }

    if (cost > 0) {
      spendPresents(cost);
      spendFeedback(cost);
    }

    state.gates.open = true;
    state.gates.openedAtMs = performance.now();
    state.gates.lastStageIndex = -1;

    addLog("You OPEN THE GATES. The Ritual Circle roars like a distant furnace.", "hell");
    updateGatesBodyClass();
    fx.shake(gameShell, 8, 500);
    var c = fx.centerOf(state.gates.ui.card);
    fx.burst(c.x, c.y, { count: 50, kind: "ember", palette: "hell", speed: 420 });
    recalcPps();
    updateStoryForState();
  }

  function closeGates() {
    if (!state.gates.open) return;

    state.gates.open = false;
    addLog("You CLOSE THE GATES. The workshop exhales, if only a little.");
    addLog("The Gates are shut and business carries on. But you'll be back. Everyone always comes back. HE is not worried.", "ominous");
    updateGatesBodyClass();
    recalcPps();
    updateStoryForState();
  }

  function toggleGates() {
    if (state.gates.open) closeGates();
    else openGates();
    updateGatesUI();
    updateStatsUI();
    updateProducersUI();
  }

  function updateGatesUI() {
    if (!state.gates.ui) return;

    var hasRitualCircle = state.producersOwned["ritual_circle"] > 0;
    var ui = state.gates.ui;

    ui.card.style.display = hasRitualCircle ? "" : "none";
    if (!hasRitualCircle) return;

    var cost = getGatesToggleCost();
    if (state.gates.open) {
      setText(ui.nameEl, "CLOSE THE GATES");
      setText(ui.descEl, "Seal the circle. Rituals return to their baseline efficiency.");
      setText(ui.costEl, "Free");
      setText(ui.statusEl, "Ritual multiplier: x" + getRitualGateBoost().toFixed(2));
      ui.card.disabled = false;
    } else {
      setText(ui.nameEl, "OPEN THE GATES");
      setText(ui.descEl, "Summon help from further down. Rituals surge to x6.66, then slowly slip to x0.5.");
      setText(ui.costEl, formatNumber(cost) + " 🎁");
      setText(ui.statusEl, "Productivity goes up. At what cost? (See left.)");
      ui.card.disabled = state.presents < cost || cost === 0;
    }
  }

  // ---------------------------------------------------------------------
  // Ambient decor
  // ---------------------------------------------------------------------

  function initDecor() {
    var lights = document.getElementById("string-lights");
    if (lights) {
      var count = 28;
      for (var i = 0; i < count; i += 1) {
        var bulb = make("span", "bulb");
        bulb.style.setProperty("--i", String(i));
        lights.appendChild(bulb);
      }
    }
    var belt = document.getElementById("conveyor-items");
    if (belt) {
      // Two identical rows so the loop is seamless.
      var items = ["🎁", "🧸", "🎁", "🚂", "🎁", "🪀", "🎁", "🧦"];
      for (var r = 0; r < 2; r += 1) {
        var row = make("span", "conveyor-row");
        items.forEach(function (it) { row.appendChild(make("span", "conveyor-item", it)); });
        belt.appendChild(row);
      }
    }
    fx.initAmbient(presentStage);
  }

  // ---------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------

  var initialized = false;

  function gameLoop() {
    var lastTick = performance.now();

    window.setInterval(function () {
      var now = performance.now();
      var deltaSeconds = (now - lastTick) / 1000;
      lastTick = now;

      // Recompute PPS so time-based effects (gates) stay accurate.
      recalcPps();

      if (state.presentsPerSecond > 0) {
        earnPresents(state.presentsPerSecond * deltaSeconds);
      }

      if (state.gates.open && state.gates.openedAtMs) {
        var elapsedSeconds = (now - state.gates.openedAtMs) / 1000;
        if (elapsedSeconds < 0) elapsedSeconds = 0;
        updateGatesStatus(elapsedSeconds);
      }

      maybeLogMorale(deltaSeconds);
      if (PC.twist) PC.twist.tick(deltaSeconds);
      updateStoryForState();
      updateStatsUI();
      updateProducersUI();
      updateUpgradesUI();

      if (typeof PC.updateDevConsole === "function") {
        PC.updateDevConsole();
      }
    }, 100);
  }

  function init() {
    var loaded = PC.save ? PC.save.load() : false;

    if (loaded && state.totalPresents > 0) {
      addLog("You clock back in. The presents you left are exactly where you left them. Nobody covered your shift.", "system");
    } else {
      addLog("You clock in at the workshop. The night stretches ahead.");
      addLog("Santa slides a spreadsheet across the table.");
      addLog("\"Just hit the target,\" he says. \"Whatever it takes.\"");
    }

    initDecor();
    initProducersUI();
    initUpgradesUI();
    recalcPps();
    displayPresents = state.presents;
    if (PC.twist) PC.twist.init();
    updateStoryForState();
    updateStatsUI();
    updateShopsVisibility();
    attachEvents();
    gameLoop();
    initialized = true;

    // Let the restored look paint before enabling palette transitions.
    // (A timeout, not rAF: rAF never fires in a background tab.)
    window.setTimeout(function () {
      document.body.classList.remove("preload");
    }, 80);

    if (PC.save) PC.save.startAutosave();
  }

  PC.formatNumber = formatNumber;
  PC.updateStatsUI = updateStatsUI;
  PC.updateProducersUI = updateProducersUI;
  PC.updateUpgradesUI = updateUpgradesUI;
  PC.updateShopsVisibility = updateShopsVisibility;
  PC.refreshShopText = refreshShopText;
  PC.closeSettingsModal = closeSettingsModal;
  PC.initProducersUI = initProducersUI;
  PC.initUpgradesUI = initUpgradesUI;
  PC.registerClick = registerClick;
  PC.attachEvents = attachEvents;
  PC.getGatesToggleCost = getGatesToggleCost;
  PC.updateGatesUI = updateGatesUI;
  PC.updateGatesBodyClass = updateGatesBodyClass;
  PC.toggleGates = toggleGates;
  PC.gameLoop = gameLoop;
  PC.initGame = init;

  window.PRESENT_CLICKER = PC;
})();
