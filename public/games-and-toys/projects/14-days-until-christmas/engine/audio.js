// Looping music tracks with crossfades and a persisted mute toggle.
// game.json "music": { "tracks": { key: file }, "volume": 0.7 }

export function createAudio(config, muteKey) {
  const volume = config.volume ?? 0.7;
  const tracks = {};
  for (const [key, src] of Object.entries(config.tracks || {})) {
    const a = new Audio(src);
    a.loop = true;
    a.preload = "auto";
    a.volume = volume;
    tracks[key] = a;
  }

  let muted = false;
  try { muted = localStorage.getItem(muteKey) === "1"; } catch {}
  for (const a of Object.values(tracks)) a.muted = muted;

  let current = null; // the track the scene wants, even while muted
  let fadeToken = 0;

  const audio = {
    get muted() { return muted; },
    get current() { return current; },

    // Fade the given track in and everything else out
    play(key, { duration = 900 } = {}) {
      const target = tracks[key];
      if (!target) return;
      current = key;
      if (muted) return;
      const others = Object.entries(tracks).filter(([k, a]) => k !== key && !a.paused);
      if (!target.paused && others.length === 0) return;

      const token = ++fadeToken;
      const from = Object.fromEntries(others.map(([k, a]) => [k, a.volume]));
      if (target.paused) {
        target.volume = 0;
        target.play().catch(() => {});
      }
      const startVol = target.volume;
      const start = performance.now();
      const step = () => {
        if (token !== fadeToken) return;
        const p = Math.min(1, (performance.now() - start) / duration);
        const e = 0.5 - 0.5 * Math.cos(Math.PI * p);
        target.volume = startVol + (volume - startVol) * e;
        for (const [k, a] of others) {
          a.volume = Math.max(0, from[k] * (1 - e));
          if (p >= 1) { a.pause(); a.currentTime = 0; a.volume = volume; }
        }
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    },

    // Browsers block autoplay until the first gesture; call this from one to start the wanted track
    resume() {
      const a = current && tracks[current];
      if (a && a.paused && !muted) {
        a.volume = volume;
        a.play().catch(() => {});
      }
    },

    stopAll() {
      fadeToken++;
      for (const a of Object.values(tracks)) { a.pause(); a.currentTime = 0; a.volume = volume; }
      current = null;
    },

    toggleMute() {
      muted = !muted;
      try { localStorage.setItem(muteKey, muted ? "1" : "0"); } catch {}
      fadeToken++;
      for (const a of Object.values(tracks)) {
        a.muted = muted;
        if (muted) { a.pause(); a.volume = volume; }
      }
      if (!muted && current) {
        const a = tracks[current];
        a.volume = volume;
        a.play().catch(() => {});
      }
      return muted;
    },
  };
  return audio;
}
