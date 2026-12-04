// Light snowfall on a canvas: soft round flakes at a few depths, drifting with a gentle sway.
// Near flakes are bigger, brighter and faster; far ones are small, dim and slow.
// Options (game.json "title.snow"): { "density": 1, "speed": 1, "wind": 0.25 }
// With prefers-reduced-motion it draws one still frame instead of animating.

export function createSnow(container, { density = 1, speed = 1, wind = 0.25 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.className = "snowfall";
  canvas.setAttribute("aria-hidden", "true");
  container.prepend(canvas);
  const ctx = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // One soft flake drawn once, then stamped at different sizes. A faint blue-gray halo
  // keeps white flakes readable over bright skies and snowy ground.
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const s = sprite.getContext("2d");
  const g = s.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.38, "rgba(255,255,255,0.95)");
  g.addColorStop(0.52, "rgba(236,242,252,0.7)");
  g.addColorStop(0.66, "rgba(70,90,125,0.22)");
  g.addColorStop(1, "rgba(70,90,125,0)");
  s.fillStyle = g;
  s.fillRect(0, 0, 32, 32);

  let w = 0, h = 0, flakes = [], raf = 0, last = 0, running = false;

  function makeFlake(anywhere) {
    const z = 0.25 + Math.random() * 0.75; // depth: 0.25 far … 1 near
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10 - Math.random() * 40,
      z,
      size: 4 + z * z * 10,                // px across, halo included
      fall: (14 + z * 46) * speed,         // px per second
      alpha: 0.45 + z * 0.5,
      phase: Math.random() * Math.PI * 2,
      sway: 6 + Math.random() * 18 * z,    // px
      swaySpeed: 0.4 + Math.random() * 0.8,
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = container.clientWidth;
    h = container.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // "light": about one flake per 14k px², capped for very large screens
    const want = Math.round(Math.min(160, Math.max(24, (w * h) / 14000)) * density);
    while (flakes.length < want) flakes.push(makeFlake(true));
    flakes.length = want;
    if (still) draw(0);
  }

  function draw(t) {
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      const x = f.x + Math.sin(f.phase + t * f.swaySpeed) * f.sway;
      ctx.globalAlpha = f.alpha;
      ctx.drawImage(sprite, x - f.size / 2, f.y - f.size / 2, f.size, f.size);
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    for (const f of flakes) {
      f.y += f.fall * dt;
      f.x += wind * f.fall * f.z * dt;
      if (f.y - f.size > h) Object.assign(f, makeFlake(false));
      if (f.x > w + 30) f.x -= w + 60;
      if (f.x < -30) f.x += w + 60;
    }
    draw(now / 1000);
    raf = requestAnimationFrame(frame);
  }

  const ro = new ResizeObserver(resize);
  ro.observe(container);
  // Don't burn frames while the tab is in the background
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(raf);
    else if (running) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });

  return {
    start() {
      resize();
      if (still || running) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
    },
  };
}
