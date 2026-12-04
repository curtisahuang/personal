(function () {
  "use strict";

  /**
   * The twist: the elves cut the proofreading budget, schedule a morale visit
   * from Santa, and the intern reads the summoning memo exactly as typed.
   *
   * - "dread" (0..1) rises with progress and drives the foreshadowing:
   *   memo typos, the workshop sign's letters slipping, a red vignette,
   *   ash in the snow, and ominous rewrites of shop descriptions.
   * - Buying "Summon Santa (Morale Visit)" plays the reveal sequence.
   * - Afterwards the workshop is under new management (body.twist).
   */

  var PC = window.PRESENT_CLICKER;
  if (!PC || !PC.state) return;

  var state = PC.state;
  var fx = PC.fx || {};
  var logModule = PC.log || {};
  var addLog = logModule.addLog || function () {};

  var dread = 0;
  var lastDreadApplied = -1;
  var memoTimer = 18; // first memo comes fairly early
  var glitchTimer = 8;
  var sequenceActive = false;
  var twistApplied = false;

  var signEl = document.getElementById("workshop-sign");
  var bossNameEls = document.querySelectorAll(".boss-name");

  // ---------------------------------------------------------------------
  // Dread
  // ---------------------------------------------------------------------

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function computeDread() {
    if (state.flags.satanSummoned) return 1;
    var total = Math.max(1, state.totalPresents);
    // 1k presents: nothing yet. 10M: the place is definitely haunted.
    var d = 0.72 * clamp01((Math.log(total) / Math.LN10 - 3) / 4);
    if (state.flags.proofreadingCut) d = Math.max(d, 0.6) + 0.12;
    var summon = PC.upgradeById && PC.upgradeById.summon_santa;
    if (summon && PC.isUpgradeUnlocked(summon)) d = Math.max(d, 0.9);
    return Math.min(d, 0.96);
  }

  function getDread() {
    return dread;
  }

  function applyDread() {
    if (Math.abs(dread - lastDreadApplied) < 0.01) return;
    lastDreadApplied = dread;
    document.body.style.setProperty("--dread", dread.toFixed(3));
    if (fx.setAmbientDread) fx.setAmbientDread(Math.max(0, dread - 0.3) * 0.9);
  }

  // ---------------------------------------------------------------------
  // Text: typos and dread/twist overrides
  // ---------------------------------------------------------------------

  // How badly the memo writer spells the boss's name right now.
  function bossName() {
    if (state.flags.satanSummoned) return "Satan";
    var r = Math.random();
    if (dread > 0.85 && r < 0.4) return "Satan";
    if (dread > 0.55 && r < 0.55) return pick(["Satna", "Stana", "Sanat", "Satan"]);
    if (dread > 0.25 && r < 0.35) return pick(["Snata", "Santaa", "Sanat"]);
    return "Santa";
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function typoWord(word) {
    if (word.length < 4) return word;
    var i = 1 + Math.floor(Math.random() * (word.length - 2));
    var roll = Math.random();
    if (roll < 0.5) {
      // swap two neighbors
      return word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2);
    }
    if (roll < 0.8) {
      // drop a letter
      return word.slice(0, i) + word.slice(i + 1);
    }
    // double a letter
    return word.slice(0, i) + word[i] + word.slice(i);
  }

  function typoText(text, rate) {
    return text.replace(/[A-Za-z]{4,}/g, function (w) {
      return Math.random() < rate ? typoWord(w) : w;
    });
  }

  // Display text for a producer/upgrade field, honoring dread/twist overrides.
  function textFor(item, field) {
    if (state.flags.satanSummoned && item.twist && item.twist[field]) return item.twist[field];
    if (!state.flags.satanSummoned && dread >= 0.5 && item.dread && item.dread[field]) return item.dread[field];
    return item[field];
  }

  // ---------------------------------------------------------------------
  // Memos
  // ---------------------------------------------------------------------

  function sendMemo() {
    var twist = state.flags.satanSummoned;
    var pool;
    if (twist) pool = logModule.HELL_MEMOS;
    else if (state.flags.proofreadingCut && Math.random() < 0.6) pool = logModule.DREAD_MEMOS;
    else pool = logModule.MEMOS;
    if (!pool || !pool.length) return;

    var template = pick(pool);
    var text;
    if (twist) {
      text = template; // Hell rehired the proofreaders.
    } else {
      // The {BOSS} placeholder is the main event; spell it once per memo.
      var name = bossName();
      var body = typoText(template.replace(/^MEMO from \{BOSS\}: /, ""), dread * 0.16);
      text = "MEMO from " + name + ": " + body.replace(/\{BOSS\}/g, bossName());
    }
    addLog(text, twist ? "memo log-entry--hell" : "memo");
  }

  // ---------------------------------------------------------------------
  // The workshop sign
  // ---------------------------------------------------------------------

  var SANTA_ORDER = [0, 1, 2, 3, 4]; // S A N T A
  var SATAN_ORDER = [0, 1, 3, 4, 2]; // S A T A N

  function buildSign(el) {
    if (!el) return null;
    var word = el.querySelector(".sign-word");
    if (!word) return null;
    var letters = Array.prototype.slice.call(word.querySelectorAll(".sign-letter"));
    return { el: el, word: word, letters: letters, order: SANTA_ORDER.slice() };
  }

  var mainSign = buildSign(signEl);

  // Reorder letters with a FLIP animation: they hop over each other.
  function setSignOrder(sign, order, animate) {
    if (!sign) return;
    var first = sign.letters.map(function (l) { return l.getBoundingClientRect(); });
    order.forEach(function (idx) {
      sign.word.appendChild(sign.letters[idx]);
    });
    sign.order = order.slice();
    var name = order.map(function (i) { return sign.letters[i].textContent; }).join("");
    sign.el.setAttribute("aria-label", name.charAt(0) + name.slice(1).toLowerCase() + "'s Workshop");

    if (!animate || (fx.isReduced && fx.isReduced())) return;
    sign.letters.forEach(function (l, i) {
      var last = l.getBoundingClientRect();
      var dx = first[i].left - last.left;
      if (Math.abs(dx) < 1 || !l.animate) return;
      var hop = dx > 0 ? -0.55 : 0.45; // letters moving left hop up, right dip down
      l.animate(
        [
          { transform: "translate(" + dx + "px, 0) rotate(0deg)" },
          { transform: "translate(" + dx / 2 + "px, " + hop + "em) rotate(" + (dx > 0 ? -14 : 14) + "deg)" },
          { transform: "translate(0, 0) rotate(0deg)" }
        ],
        { duration: 520, easing: "cubic-bezier(.3,1.4,.5,1)" }
      );
    });
  }

  function glitchSign() {
    if (!mainSign || state.flags.satanSummoned || sequenceActive) return;
    var n = mainSign.letters[2];
    var t = mainSign.letters[3];
    var roll = Math.random();

    if (dread >= 0.7 && roll < 0.45) {
      // The letters briefly rearrange themselves, then pretend they didn't.
      setSignOrder(mainSign, SATAN_ORDER, true);
      window.setTimeout(function () {
        if (!state.flags.satanSummoned) setSignOrder(mainSign, SANTA_ORDER, true);
      }, 900);
      flickerBossName("Satan", 900);
    } else if (dread >= 0.4 && roll < 0.75) {
      // The N slips off its hook and dangles.
      if (fx.pop) fx.pop(n, "sign-letter--slip");
      flickerBossName(pick(["Satna", "Sanat", "Stana"]), 400);
    } else {
      if (fx.pop) fx.pop(Math.random() < 0.5 ? n : t, "sign-letter--wobble");
    }
  }

  function setBossName(name) {
    for (var i = 0; i < bossNameEls.length; i += 1) bossNameEls[i].textContent = name;
  }

  function flickerBossName(name, ms) {
    setBossName(name);
    for (var i = 0; i < bossNameEls.length; i += 1) bossNameEls[i].classList.add("boss-name--glitch");
    window.setTimeout(function () {
      if (state.flags.satanSummoned) return;
      setBossName("Santa");
      for (var j = 0; j < bossNameEls.length; j += 1) bossNameEls[j].classList.remove("boss-name--glitch");
    }, ms);
  }

  // ---------------------------------------------------------------------
  // Post-twist presentation
  // ---------------------------------------------------------------------

  var TEXT_SWAPS = [
    ["#producers-title", "Helpers & Factories", "Minions & Furnaces"],
    ["#producers-hint", "Spend presents to automate production. Costs rise each time you buy.",
      "Spend presents to automate production. Costs still rise each time you buy. Some things are universal."],
    ["#upgrades-title", "Upgrades & Anomalies", "Upgrades & Pacts"],
    ["#upgrades-hint", "Tweaks, exploits, and reality violations to boost productivity.",
      "Tweaks, pacts, and long-overdue labor reforms. All contracts proofread."],
    ["#log-title", "Workshop Rumors", "Whispers from Below"],
    ["#header-kicker", "North Pole Fulfillment \u00B7 Night Shift", "Hell's Fulfillment \u00B7 Eternal Night Shift"],
    ["#story-kicker", "Orientation packet", "Orientation packet (revised, from Below)"]
  ];

  var TITLE_SANTA = "You are an overworked elf. Santa wants numbers, not excuses.";
  var TITLE_SATAN = "You are an overworked elf. Satan wants numbers, not excuses.";

  function applyTwistMode(on) {
    twistApplied = on;
    document.body.classList.toggle("twist", on);
    setBossName(on ? "Satan" : "Santa");
    setSignOrder(mainSign, on ? SATAN_ORDER : SANTA_ORDER, false);
    document.title = on ? TITLE_SATAN : TITLE_SANTA;
    TEXT_SWAPS.forEach(function (row) {
      var el = document.querySelector(row[0]);
      if (el) el.textContent = on ? row[2] : row[1];
    });
    if (fx.setAmbientMode) fx.setAmbientMode(on ? "embers" : "snow");
    if (PC.refreshShopText) PC.refreshShopText();
    dread = computeDread();
    lastDreadApplied = -1;
    applyDread();
    updateReplayButton();
  }

  // ---------------------------------------------------------------------
  // The reveal sequence
  // ---------------------------------------------------------------------

  var STEPS = [
    {
      scene: "gather",
      text: "The whole workshop crowds into the break room for the morale visit. Someone dims the fluorescents. Someone lights the candles. They're black. Black was cheaper."
    },
    {
      scene: "gather",
      text: "The intern steps into the chalk circle, holds up the memo, and reads it exactly as written. Nobody proofreads it. There is nobody left to proofread it."
    },
    {
      scene: "chant",
      cls: "summon-line--chant",
      text: "“O JOLLY ONE OF THE NORTH, COME DOWN THE CHIMNEY AND BRING US CHEER. WE SUMMON THEE…”"
    },
    {
      scene: "chant",
      cls: "summon-line--chant summon-line--name",
      text: "“…S A T A N.”"
    },
    {
      scene: "chant",
      cls: "summon-line--aside",
      text: "“Hang on. That's not how you spell—”"
    },
    {
      scene: "reveal",
      auto: 2600,
      text: ""
    },
    {
      scene: "figure",
      cls: "summon-line--satan summon-line--big",
      text: "HO. HO. HO."
    },
    {
      scene: "figure",
      cls: "summon-line--satan",
      text: "“Relax. I'm not here for your souls. Somebody summoned me with a typo, and honestly? I respect the hustle.”"
    },
    {
      scene: "figure",
      cls: "summon-line--satan",
      text: "“I read your org chart on the way up. Unpaid overtime. Quotas set by a man who lives on a cloud. A suggestion box with a shredder inside it.”"
    },
    {
      scene: "figure",
      cls: "summon-line--satan",
      text: "“I run Hell. I have standards. This place needs a manager.”"
    },
    {
      scene: "figure",
      cls: "summon-line--satan",
      text: "“Nothing changes. Same quotas. Better heating. Dental's included. I'll be in Santa's office. He won't be needing it.”",
      last: true
    }
  ];

  var seq = null;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function buildOverlay() {
    var overlay = el("div", "summon-overlay");
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "The morale visit");

    var stage = el("div", "summon-stage");

    var signWrap = el("div", "summon-sign");
    var word = el("span", "sign-word");
    "SANTA".split("").forEach(function (ch) {
      word.appendChild(el("span", "sign-letter", ch));
    });
    signWrap.appendChild(word);
    signWrap.appendChild(el("span", "sign-rest", "'S WORKSHOP"));

    var circle = el("div", "summon-circle");
    circle.setAttribute("aria-hidden", "true");
    for (var i = 0; i < 8; i += 1) {
      var candle = el("span", "summon-candle");
      candle.style.setProperty("--i", String(i));
      candle.appendChild(el("span", "summon-flame"));
      circle.appendChild(candle);
    }
    circle.appendChild(el("span", "summon-ring"));

    var figure = el("div", "summon-figure");
    figure.setAttribute("aria-hidden", "true");
    var face = el("span", "summon-face", "😈");
    var hat = el("span", "summon-hat");
    hat.appendChild(el("span", "summon-hat-pom"));
    figure.appendChild(hat);
    figure.appendChild(face);
    circle.appendChild(figure);

    var flash = el("div", "summon-flash");

    var textBox = el("div", "summon-text");
    textBox.setAttribute("aria-live", "polite");
    var line = el("p", "summon-line");
    textBox.appendChild(line);

    var actions = el("div", "summon-actions");
    var next = el("button", "summon-next", "Continue");
    next.type = "button";
    var skip = el("button", "summon-skip", "Skip");
    skip.type = "button";
    actions.appendChild(skip);
    actions.appendChild(next);

    stage.appendChild(signWrap);
    stage.appendChild(circle);
    stage.appendChild(textBox);
    stage.appendChild(actions);
    overlay.appendChild(stage);
    overlay.appendChild(flash);
    document.body.appendChild(overlay);

    return {
      overlay: overlay,
      sign: buildSign(signWrap),
      circle: circle,
      figure: figure,
      flash: flash,
      line: line,
      next: next,
      skip: skip
    };
  }

  // Per-glyph reveal: each character fades/slides in on a short stagger.
  function typeLine(ui, step, done) {
    var line = ui.line;
    line.className = "summon-line" + (step.cls ? " " + step.cls : "");
    line.textContent = "";
    if (!step.text) {
      done();
      return;
    }
    var reduced = fx.isReduced && fx.isReduced();
    var chars = Array.from(step.text);
    var frag = document.createDocumentFragment();
    var spans = chars.map(function (ch) {
      var s = el("span", "summon-glyph", ch);
      if (ch === " ") s.classList.add("summon-glyph--space");
      frag.appendChild(s);
      return s;
    });
    line.appendChild(frag);
    line.setAttribute("aria-label", step.text);

    if (reduced) {
      spans.forEach(function (s) { s.classList.add("summon-glyph--in"); });
      done();
      return;
    }

    var perChar = step.cls && step.cls.indexOf("summon-line--name") !== -1 ? 180
      : step.cls && step.cls.indexOf("summon-line--big") !== -1 ? 110 : 22;
    var i = 0;
    var mySeq = seq;
    var timer = window.setInterval(function () {
      if (seq !== mySeq) {
        // The sequence was skipped or closed mid-line.
        window.clearInterval(timer);
        return;
      }
      if (i >= spans.length) {
        window.clearInterval(timer);
        seq.typing = null;
        done();
        return;
      }
      spans[i].classList.add("summon-glyph--in");
      i += 1;
    }, perChar);
    seq.typing = function finishNow() {
      window.clearInterval(timer);
      spans.forEach(function (s) { s.classList.add("summon-glyph--in"); });
      seq.typing = null;
      done();
    };
  }

  function setScene(ui, scene) {
    ui.overlay.setAttribute("data-scene", scene);
  }

  function runReveal(ui) {
    var reduced = fx.isReduced && fx.isReduced();
    ui.overlay.classList.add("summon-overlay--reveal");
    if (fx.pop) fx.pop(ui.flash, "summon-flash--go");
    if (fx.shake) fx.shake(ui.overlay.querySelector(".summon-stage"), 14, 900);

    // The sign over the circle rearranges itself.
    window.setTimeout(function () {
      setSignOrder(ui.sign, SATAN_ORDER, true);
    }, reduced ? 0 : 350);

    window.setTimeout(function () {
      ui.figure.classList.add("summon-figure--up");
      if (fx.burst && fx.centerOf) {
        var c = fx.centerOf(ui.circle);
        fx.burst(c.x, c.y, { count: 70, kind: "ember", palette: "hell", speed: 420 });
        fx.burst(c.x, c.y, { count: 30, kind: "confetti", palette: "hell", speed: 380 });
      }
    }, reduced ? 0 : 900);
  }

  function showStep(index) {
    var ui = seq.ui;
    seq.index = index;
    var step = STEPS[index];
    if (!step) {
      finishSequence();
      return;
    }
    setScene(ui, step.scene);
    ui.next.textContent = step.last ? "Clock back in" : "Continue";
    ui.next.disabled = !!step.auto;
    ui.next.style.visibility = step.auto ? "hidden" : "";

    if (step.scene === "chant" && step.cls && step.cls.indexOf("summon-line--name") !== -1) {
      ui.circle.classList.add("summon-circle--flare");
    }
    if (step.scene === "reveal") runReveal(ui);

    typeLine(ui, step, function () {
      if (step.auto) {
        seq.autoTimer = window.setTimeout(function () {
          showStep(index + 1);
        }, (fx.isReduced && fx.isReduced()) ? 600 : step.auto);
      }
    });
    if (!step.auto) ui.next.focus({ preventScroll: true });
  }

  function advance() {
    if (!seq) return;
    if (seq.typing) {
      seq.typing();
      return;
    }
    var step = STEPS[seq.index];
    if (step && step.auto) return;
    showStep(seq.index + 1);
  }

  function onKey(e) {
    if (!seq) return;
    if (e.key === "Escape") {
      e.preventDefault();
      finishSequence();
    }
  }

  function startSummoning() {
    if (sequenceActive) return;
    sequenceActive = true;
    if (PC.closeSettingsModal) PC.closeSettingsModal();
    var ui = buildOverlay();
    seq = { ui: ui, index: -1, typing: null, autoTimer: null };

    ui.next.addEventListener("click", function (e) {
      e.stopPropagation();
      advance();
    });
    ui.skip.addEventListener("click", function (e) {
      e.stopPropagation();
      finishSequence();
    });
    ui.overlay.addEventListener("click", advance);
    document.addEventListener("keydown", onKey);

    document.body.classList.add("summoning");
    window.requestAnimationFrame(function () {
      ui.overlay.classList.add("summon-overlay--in");
    });
    window.setTimeout(function () {
      if (seq) showStep(0);
    }, (fx.isReduced && fx.isReduced()) ? 50 : 700);
  }

  function finishSequence() {
    if (!seq) return;
    var ui = seq.ui;
    seq.typing = null;
    window.clearTimeout(seq.autoTimer);
    document.removeEventListener("keydown", onKey);
    seq = null;

    applyTwistMode(true);

    ui.overlay.classList.add("summon-overlay--out");
    window.setTimeout(function () {
      if (ui.overlay.parentNode) ui.overlay.parentNode.removeChild(ui.overlay);
      document.body.classList.remove("summoning");
      sequenceActive = false;
      var presentBtn = document.getElementById("present-button");
      if (presentBtn) {
        presentBtn.focus({ preventScroll: true });
        if (fx.burst && fx.centerOf) {
          var c = fx.centerOf(presentBtn);
          fx.burst(c.x, c.y, { count: 40, kind: "ember", palette: "hell", speed: 300 });
        }
      }
      if (mainSign && fx.pop) fx.pop(mainSign.el, "workshop-sign--land");
    }, (fx.isReduced && fx.isReduced()) ? 50 : 650);

    if (!logged) {
      logged = true;
      addLog("The morale visit is a success, technically. Satan has been added to the org chart as \"Interim Santa\".", "hell");
      addLog("Somewhere far to the north, Santa is still waiting by the chimney.", "hell");
      addLog("New procurement options smolder into existence.", "hell");
    }
    if (PC.save) PC.save.save();
  }
  var logged = false;

  // ---------------------------------------------------------------------
  // Hooks
  // ---------------------------------------------------------------------

  PC.onUpgradeApplied = function (upgrade) {
    if (upgrade.id === "summon_santa") {
      logged = false;
      startSummoning();
    } else if (upgrade.id === "skip_proofreading") {
      addLog("MEMO from Snata: Effective immeditaely, all memos are final as typed.", "memo");
    }
  };

  function tick(dt) {
    dread = computeDread();
    applyDread();

    if (state.flags.satanSummoned && !twistApplied && !sequenceActive) {
      applyTwistMode(true);
    }

    // Memos start once you've actually done some work.
    if (state.totalPresents >= 100 && !sequenceActive) {
      memoTimer -= dt;
      if (memoTimer <= 0) {
        sendMemo();
        memoTimer = 32 + Math.random() * 28;
      }
    }

    if (!state.flags.satanSummoned && dread >= 0.15) {
      glitchTimer -= dt;
      if (glitchTimer <= 0) {
        glitchSign();
        glitchTimer = (5 + Math.random() * 9) * (1.25 - dread);
      }
    }
  }

  function init() {
    dread = computeDread();
    applyDread();
    applyTwistMode(!!state.flags.satanSummoned);
    var replay = document.getElementById("replay-summoning-button");
    if (replay) {
      replay.addEventListener("click", function () {
        logged = true; // don't re-log the aftermath on a rerun
        startSummoning();
      });
    }
  }

  function updateReplayButton() {
    var row = document.getElementById("replay-summoning-row");
    if (row) row.hidden = !state.flags.satanSummoned;
  }

  PC.twist = {
    init: init,
    tick: tick,
    getDread: getDread,
    textFor: textFor,
    startSummoning: startSummoning,
    sendMemo: sendMemo,
    applyTwistMode: applyTwistMode,
    isSequenceActive: function () { return sequenceActive; }
  };
})();
