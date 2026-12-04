(function () {
  "use strict";

  /**
   * Visual effects: one full-screen canvas for click particles and floating
   * numbers, one small canvas behind the present for ambient weather, plus a
   * few helpers for one-shot element animations (squash, pop, shake).
   *
   * Everything runs on requestAnimationFrame and only while there is
   * something to draw. prefers-reduced-motion turns off particles, shake and
   * squash; floating numbers stay but just fade in place.
   */

  var PC = window.PRESENT_CLICKER || {};

  var motionQuery = window.matchMedia
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
  var reduced = !!(motionQuery && motionQuery.matches);
  if (motionQuery) {
    var onMotionChange = function (e) {
      reduced = e.matches;
      document.documentElement.classList.toggle("reduced-motion", reduced);
    };
    if (motionQuery.addEventListener) motionQuery.addEventListener("change", onMotionChange);
    else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
  }
  document.documentElement.classList.toggle("reduced-motion", reduced);

  var MAX_PARTICLES = 450;

  var PALETTES = {
    festive: ["#dc2626", "#16a34a", "#facc15", "#f8fafc", "#ef4444", "#22c55e"],
    gold: ["#facc15", "#fde047", "#fbbf24", "#fef9c3"],
    hell: ["#f97316", "#ef4444", "#facc15", "#7f1d1d", "#fb923c"],
    spend: ["#fca5a5", "#f87171"]
  };

  // ---------------------------------------------------------------------
  // Overlay canvas (particles + floating text)
  // ---------------------------------------------------------------------

  var canvas = document.createElement("canvas");
  canvas.className = "fx-layer";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  var ctx = canvas.getContext("2d");
  var dpr = 1;
  var viewW = 0;
  var viewH = 0;

  function resizeOverlay() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + "px";
    canvas.style.height = viewH + "px";
  }
  resizeOverlay();
  window.addEventListener("resize", resizeOverlay);

  var particles = [];
  var texts = [];
  var running = false;
  var lastFrame = 0;

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function ensureRunning() {
    if (running) return;
    running = true;
    lastFrame = performance.now();
    window.requestAnimationFrame(frame);
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    // Particles
    for (var i = particles.length - 1; i >= 0; i -= 1) {
      var p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - p.drag * dt;
      p.vy *= 1 - p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;

      var t = p.life / p.maxLife;
      var alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      if (p.shape === "rect") {
        // Confetti flutters by squashing its width.
        var flutter = Math.abs(Math.cos(p.rot * 2.3));
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size * (0.3 + 0.7 * flutter), p.size / 2);
      } else if (p.shape === "star") {
        drawStar(p.size);
      } else {
        if (p.glow) {
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
        }
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating text
    for (var j = texts.length - 1; j >= 0; j -= 1) {
      var ft = texts[j];
      ft.life += dt;
      if (ft.life >= ft.maxLife) {
        texts.splice(j, 1);
        continue;
      }
      var k = ft.life / ft.maxLife;
      ft.y += ft.vy * dt;
      ft.vy *= 1 - 2.2 * dt;
      var a = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      // Quick overshoot pop on spawn.
      var s = k < 0.12 ? 0.6 + (k / 0.12) * 0.55 : k < 0.22 ? 1.15 - ((k - 0.12) / 0.1) * 0.15 : 1;

      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(ft.x, ft.y);
      ctx.scale(s, s);
      ctx.font = "800 " + ft.size + "px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 4;
      ctx.strokeStyle = ft.stroke;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    if (particles.length || texts.length) {
      window.requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, viewW, viewH);
      running = false;
    }
  }

  function drawStar(size) {
    var r = size / 2;
    ctx.beginPath();
    for (var i = 0; i < 8; i += 1) {
      var rad = i % 2 === 0 ? r : r * 0.35;
      var ang = (Math.PI / 4) * i;
      ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  /**
   * opts: count, palette (name or array), kind ("confetti" | "sparkle" | "ember"),
   *       speed, spread (radians), angle (radians, default up)
   */
  function burst(x, y, opts) {
    if (reduced) return;
    opts = opts || {};
    var count = opts.count || 14;
    var palette = Array.isArray(opts.palette) ? opts.palette : PALETTES[opts.palette || "festive"];
    var kind = opts.kind || "confetti";
    var speed = opts.speed || 260;
    var spread = opts.spread != null ? opts.spread : Math.PI * 2;
    var baseAngle = opts.angle != null ? opts.angle : -Math.PI / 2;

    for (var i = 0; i < count; i += 1) {
      var ang = baseAngle + rand(-spread / 2, spread / 2);
      var v = speed * rand(0.45, 1);
      var p = {
        x: x,
        y: y,
        vx: Math.cos(ang) * v,
        vy: Math.sin(ang) * v,
        life: 0,
        maxLife: rand(0.6, 1.1),
        size: rand(5, 10),
        rot: rand(0, Math.PI * 2),
        vr: rand(-10, 10),
        color: pick(palette),
        shape: "rect",
        gravity: 620,
        drag: 1.6,
        glow: false
      };
      if (kind === "sparkle") {
        p.shape = "star";
        p.size = rand(6, 12);
        p.gravity = 120;
        p.drag = 3;
        p.maxLife = rand(0.45, 0.8);
      } else if (kind === "ember") {
        p.shape = "circle";
        p.size = rand(3, 6);
        p.gravity = -180; // embers float up
        p.drag = 2.2;
        p.glow = true;
        p.maxLife = rand(0.7, 1.3);
      }
      particles.push(p);
    }
    if (particles.length > MAX_PARTICLES) {
      particles.splice(0, particles.length - MAX_PARTICLES);
    }
    ensureRunning();
  }

  /** opts: color, stroke, size */
  function floatText(x, y, text, opts) {
    opts = opts || {};
    texts.push({
      x: x + (reduced ? 0 : rand(-14, 14)),
      y: y,
      vy: reduced ? 0 : -150,
      life: 0,
      maxLife: reduced ? 0.7 : 1.05,
      text: text,
      size: opts.size || 22,
      color: opts.color || "#fef9c3",
      stroke: opts.stroke || "rgba(15, 23, 42, 0.85)"
    });
    if (texts.length > 40) texts.shift();
    ensureRunning();
  }

  // ---------------------------------------------------------------------
  // One-shot element animations
  // ---------------------------------------------------------------------

  var squashAnims = new WeakMap();

  // Squash and stretch: squish down on press, spring back with overshoot.
  function squash(el) {
    if (!el || reduced || !el.animate) return;
    var prev = squashAnims.get(el);
    if (prev) prev.cancel();
    var anim = el.animate(
      [
        { transform: "scale(1, 1)" },
        { transform: "scale(1.2, 0.8) translateY(6%)", offset: 0.18 },
        { transform: "scale(0.88, 1.14) translateY(-6%)", offset: 0.45 },
        { transform: "scale(1.05, 0.96)", offset: 0.7 },
        { transform: "scale(1, 1)" }
      ],
      { duration: 340, easing: "ease-out" }
    );
    squashAnims.set(el, anim);
  }

  // Restart a CSS animation class.
  function pop(el, className) {
    if (!el) return;
    className = className || "fx-pop";
    el.classList.remove(className);
    void el.offsetWidth; // reflow so the animation restarts
    el.classList.add(className);
    // Drop the class when done, so a later DOM move can't replay it.
    var done = function (e) {
      if (e.target !== el && !el.contains(e.target)) return;
      el.classList.remove(className);
      el.removeEventListener("animationend", done);
    };
    el.addEventListener("animationend", done);
  }

  function shake(target, intensity, duration) {
    if (reduced || !target || !target.animate) return;
    intensity = intensity || 6;
    duration = duration || 400;
    var frames = [];
    for (var i = 0; i < 8; i += 1) {
      var f = 1 - i / 8;
      frames.push({
        transform: "translate(" + rand(-1, 1) * intensity * f + "px," + rand(-1, 1) * intensity * f + "px)"
      });
    }
    frames.push({ transform: "translate(0,0)" });
    target.animate(frames, { duration: duration, easing: "linear" });
  }

  function centerOf(el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  // ---------------------------------------------------------------------
  // Ambient weather behind the present: snow -> ash -> embers
  // ---------------------------------------------------------------------

  var ambient = {
    canvas: null,
    ctx: null,
    w: 0,
    h: 0,
    flakes: [],
    ashRatio: 0, // 0..1, how much of the snow is ash (dread)
    mode: "snow", // "snow" | "embers"
    running: false,
    last: 0,
    visible: true
  };

  function initAmbient(stageEl) {
    if (!stageEl) return;
    var c = document.createElement("canvas");
    c.className = "present-stage-weather";
    c.setAttribute("aria-hidden", "true");
    stageEl.insertBefore(c, stageEl.firstChild);
    ambient.canvas = c;
    ambient.ctx = c.getContext("2d");

    function size() {
      var r = stageEl.getBoundingClientRect();
      ambient.w = r.width;
      ambient.h = r.height;
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      c.style.width = r.width + "px";
      c.style.height = r.height + "px";
    }
    size();
    window.addEventListener("resize", size);

    for (var i = 0; i < 46; i += 1) ambient.flakes.push(newFlake(true));

    // Don't burn frames when the stage is scrolled off-screen (mobile).
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        ambient.visible = entries[0].isIntersecting;
        if (ambient.visible) startAmbient();
      }).observe(stageEl);
    }
    startAmbient();
  }

  function newFlake(anywhere) {
    var ember = ambient.mode === "embers";
    var isAsh = !ember && Math.random() < ambient.ashRatio;
    return {
      x: Math.random() * (ambient.w || 200),
      y: anywhere ? Math.random() * (ambient.h || 200) : ember ? (ambient.h || 200) + 6 : -6,
      r: ember ? rand(1, 2.6) : rand(1, 2.8),
      vy: ember ? -rand(18, 46) : rand(14, 34),
      sway: rand(0.5, 1.6),
      phase: rand(0, Math.PI * 2),
      kind: ember ? "ember" : isAsh ? "ash" : "snow"
    };
  }

  function startAmbient() {
    if (ambient.running || !ambient.canvas || reduced) return;
    ambient.running = true;
    ambient.last = performance.now();
    window.requestAnimationFrame(ambientFrame);
  }

  function ambientFrame(now) {
    if (!ambient.visible || reduced) {
      ambient.running = false;
      if (reduced && ambient.ctx) ambient.ctx.clearRect(0, 0, ambient.canvas.width, ambient.canvas.height);
      return;
    }
    var dt = Math.min(0.05, (now - ambient.last) / 1000);
    ambient.last = now;
    var c = ambient.ctx;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, ambient.w, ambient.h);

    for (var i = 0; i < ambient.flakes.length; i += 1) {
      var f = ambient.flakes[i];
      f.phase += dt * f.sway;
      f.y += f.vy * dt;
      f.x += Math.sin(f.phase) * 12 * dt;
      var out = f.kind === "ember" ? f.y < -6 : f.y > ambient.h + 6;
      if (out) {
        ambient.flakes[i] = newFlake(false);
        continue;
      }
      if (f.kind === "ember") {
        var flick = 0.55 + 0.45 * Math.sin(now / 90 + f.phase * 3);
        c.fillStyle = "rgba(251, 146, 60," + flick.toFixed(2) + ")";
      } else if (f.kind === "ash") {
        c.fillStyle = "rgba(68, 64, 60, 0.75)";
      } else {
        c.fillStyle = "rgba(255, 255, 255, 0.85)";
      }
      c.beginPath();
      c.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      c.fill();
    }
    window.requestAnimationFrame(ambientFrame);
  }

  function setAmbientDread(ratio) {
    ambient.ashRatio = Math.max(0, Math.min(1, ratio));
  }

  function setAmbientMode(mode) {
    if (ambient.mode === mode) return;
    ambient.mode = mode;
    for (var i = 0; i < ambient.flakes.length; i += 1) ambient.flakes[i] = newFlake(true);
  }

  PC.fx = {
    PALETTES: PALETTES,
    isReduced: function () { return reduced; },
    burst: burst,
    floatText: floatText,
    squash: squash,
    pop: pop,
    shake: shake,
    centerOf: centerOf,
    initAmbient: initAmbient,
    setAmbientDread: setAmbientDread,
    setAmbientMode: setAmbientMode
  };
  window.PRESENT_CLICKER = PC;
})();
