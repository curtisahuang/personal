(() => {
  // Chart generation from a transcription (see transcribe.js):
  //   1. onset strength = pitched onsets (basic-pitch) + percussive loudness jumps
  //   2. tempo by autocorrelation, beats by dynamic programming (Ellis 2007)
  //   3. note/drum events snapped to a beat grid whose resolution follows difficulty
  //   4. strongest events kept up to a notes-per-second target (locally normalised)
  //   5. lanes follow the melody's pitch contour, with playability limits
  const SR = 22050;
  const HOP = 256;
  const FPS = SR / HOP; // ~86.13 frames/s

  // ---------- small helpers ----------
  function percentile(arr, q) {
    if (!arr.length) return 0;
    const s = Array.from(arr).sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))];
  }
  function normalise(env) {
    const p = percentile(env.filter ? env.filter((v) => v > 0) : env, 0.98) || 1;
    for (let i = 0; i < env.length; i++) env[i] = Math.min(1.5, env[i] / p);
    return env;
  }
  function median(arr) { return percentile(arr, 0.5); }
  function lowerBound(arr, t, key) {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (key(arr[m]) < t) lo = m + 1; else hi = m; }
    return lo;
  }

  // ---------- 1. onset strength ----------
  // Positive change in log-loudness: catches drums that basic-pitch ignores.
  function percussiveEnv(mono) {
    const n = Math.floor(mono.length / HOP);
    const env = new Float32Array(n);
    const half = 512;
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const c = i * HOP;
      const a = Math.max(0, c - half), b = Math.min(mono.length, c + half);
      let s = 0;
      for (let j = a; j < b; j++) s += mono[j] * mono[j];
      const v = Math.log(1 + 1000 * Math.sqrt(s / Math.max(1, b - a)));
      env[i] = Math.max(0, v - prev);
      prev = v;
    }
    return env;
  }

  function combinedOnset(perc, onsetTimes, pitchedOnset) {
    const n = perc.length;
    const pitched = new Float32Array(n);
    for (let i = 0; i < pitchedOnset.length; i++) {
      const k = Math.round(onsetTimes[i] * FPS);
      if (k >= 0 && k < n && pitchedOnset[i] > pitched[k]) pitched[k] = pitchedOnset[i];
    }
    normalise(pitched);
    const p = normalise(Float32Array.from(perc));
    const on = new Float32Array(n);
    for (let i = 0; i < n; i++) on[i] = 0.5 * p[i] + 0.5 * pitched[i];
    // Remove slow trend (local mean) so loud sections don't dominate
    const r = 16;
    const out = new Float32Array(n);
    let sum = 0, cnt = 0;
    for (let i = 0; i < Math.min(n, r); i++) { sum += on[i]; cnt++; }
    for (let i = 0; i < n; i++) {
      if (i + r < n) { sum += on[i + r]; cnt++; }
      if (i - r - 1 >= 0) { sum -= on[i - r - 1]; cnt--; }
      out[i] = Math.max(0, on[i] - sum / cnt);
    }
    return out;
  }

  // ---------- 2. tempo + beats ----------
  function estimatePeriod(on) {
    const minLag = Math.floor((FPS * 60) / 200);
    const maxLag = Math.ceil((FPS * 60) / 60);
    const top = Math.min(on.length - 1, 2 * maxLag + 2);
    const ac = new Float32Array(top + 1);
    for (let lag = minLag - 1; lag <= top; lag++) {
      let s = 0;
      for (let i = lag; i < on.length; i++) s += on[i] * on[i - lag];
      ac[lag] = s / Math.max(1, on.length - lag);
    }
    let best = -Infinity, bestLag = 0;
    for (let lag = minLag; lag <= maxLag && 2 * lag <= top; lag++) {
      const bpm = (60 * FPS) / lag;
      const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 0.9, 2));
      const score = prior * (ac[lag] + 0.5 * ac[2 * lag]); // harmonic support curbs octave errors
      if (score > best) { best = score; bestLag = lag; }
    }
    if (!bestLag) return 0;
    const a = ac[bestLag - 1], b = ac[bestLag], c = ac[bestLag + 1];
    const denom = a - 2 * b + c;
    const d = denom ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * denom))) : 0;
    return bestLag + d;
  }

  function trackBeats(on, period) {
    const n = on.length;
    if (!period || n < period * 4) return [];
    // Local score: onset strength smoothed by a narrow Gaussian (as in librosa)
    const w = Math.max(1, Math.round(period / 8));
    const local = new Float32Array(n);
    const kern = [];
    for (let k = -w; k <= w; k++) kern.push(Math.exp(-0.5 * Math.pow((k * 32) / period, 2)));
    let sd = 0, mean = 0;
    for (let i = 0; i < n; i++) mean += on[i];
    mean /= n;
    for (let i = 0; i < n; i++) sd += (on[i] - mean) * (on[i] - mean);
    sd = Math.sqrt(sd / n) || 1;
    for (let i = 0; i < n; i++) {
      let s = 0;
      for (let k = -w; k <= w; k++) { const j = i + k; if (j >= 0 && j < n) s += on[j] * kern[k + w]; }
      local[i] = s / sd;
    }
    const tight = 100;
    const lo = Math.max(1, Math.round(period / 2));
    const hi = Math.round(period * 2);
    const score = new Float32Array(n);
    const back = new Int32Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      let best = -Infinity, bi = -1;
      for (let p = i - hi; p <= i - lo; p++) {
        if (p < 0) continue;
        const v = score[p] - tight * Math.pow(Math.log((i - p) / period), 2);
        if (v > best) { best = v; bi = p; }
      }
      score[i] = local[i] + (bi >= 0 && best > 0 ? best : 0);
      back[i] = bi >= 0 && best > 0 ? bi : -1;
    }
    let end = n - 1, bestEnd = -Infinity;
    for (let i = Math.max(0, n - Math.round(period * 1.5)); i < n; i++) {
      if (score[i] > bestEnd) { bestEnd = score[i]; end = i; }
    }
    const beats = [];
    for (let i = end; i >= 0; i = back[i]) beats.push(i);
    beats.reverse();
    // Trim weak beats at the edges (silence / fades)
    const strong = beats.map((b) => local[b]);
    const thr = 0.5 * Math.sqrt(strong.reduce((a, v) => a + v * v, 0) / Math.max(1, strong.length));
    let a = 0, z = beats.length - 1;
    while (a < z && local[beats[a]] < thr) a++;
    while (z > a && local[beats[z]] < thr) z--;
    return beats.slice(a, z + 1).map((f) => f / FPS);
  }

  // Choose which beat is "1" (for the strong gridlines): the phase with most low-end punch
  function downbeatPhase(beatsSec, perc) {
    let best = 0, bestV = -1;
    for (let ph = 0; ph < 4; ph++) {
      let v = 0;
      for (let i = ph; i < beatsSec.length; i += 4) {
        const k = Math.round(beatsSec[i] * FPS);
        if (k >= 0 && k < perc.length) v += perc[k];
      }
      if (v > bestV) { bestV = v; best = ph; }
    }
    return best;
  }

  // Beat grid with 16th subdivisions; level 0 = beat, 1 = 8th, 2 = 16th
  function buildGrid(beatsSec) {
    const grid = [];
    for (let i = 0; i + 1 < beatsSec.length; i++) {
      const b0 = beatsSec[i], step = (beatsSec[i + 1] - b0) / 4;
      grid.push({ t: b0, level: 0, step: step * 4 });
      grid.push({ t: b0 + step, level: 2, step: step * 4 });
      grid.push({ t: b0 + 2 * step, level: 1, step: step * 4 });
      grid.push({ t: b0 + 3 * step, level: 2, step: step * 4 });
    }
    if (beatsSec.length) {
      const last = beatsSec[beatsSec.length - 1];
      const prevStep = beatsSec.length > 1 ? last - beatsSec[beatsSec.length - 2] : 0.5;
      grid.push({ t: last, level: 0, step: prevStep });
    }
    return grid;
  }

  // ---------- 3. events ----------
  function pitchedEvents(notes) {
    const events = [];
    let cur = null;
    for (const n of notes) {
      if (!cur || n.t - cur.t > 0.04) {
        cur = { t: n.t, amp: 0, notes: [] };
        events.push(cur);
      }
      cur.notes.push(n);
      cur.amp = Math.max(cur.amp, n.amp);
    }
    let prevPitches = new Set();
    let prevT = -Infinity;
    for (const e of events) {
      // Melody = loudest *new* pitch (higher wins ties). basic-pitch often
      // re-reports the previous, still-ringing note, so skip pitches heard
      // in the event just before unless nothing else is left.
      const loud = e.notes.filter((n) => n.amp >= 0.75 * e.amp);
      const recent = e.t - prevT < 0.6 ? prevPitches : new Set();
      const fresh = loud.filter((n) => !recent.has(n.pitch));
      const pool = fresh.length ? fresh : loud;
      const best = Math.max(...pool.map((n) => n.amp));
      e.melody = Math.max(...pool.filter((n) => n.amp >= best - 0.05).map((n) => n.pitch));
      prevPitches = new Set(e.notes.map((n) => n.pitch));
      prevT = e.t;
      e.bass = Math.min(...e.notes.map((n) => n.pitch));
      e.span = e.melody - e.bass;
      e.dur = Math.max(...e.notes.map((n) => n.dur));
    }
    return events;
  }

  function percussiveEvents(perc, pitched) {
    const out = [];
    const win = Math.round(FPS); // ±1 s adaptive threshold
    const n = perc.length;
    // prefix sums for mean / variance
    const s1 = new Float64Array(n + 1), s2 = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) { s1[i + 1] = s1[i] + perc[i]; s2[i + 1] = s2[i] + perc[i] * perc[i]; }
    const pMax = percentile(perc, 0.98) || 1;
    let last = -1;
    for (let i = 1; i < n - 1; i++) {
      if (!(perc[i] > perc[i - 1] && perc[i] >= perc[i + 1])) continue;
      const a = Math.max(0, i - win), b = Math.min(n, i + win), c = b - a;
      const m = (s1[b] - s1[a]) / c;
      const sd = Math.sqrt(Math.max(0, (s2[b] - s2[a]) / c - m * m));
      if (perc[i] < m + 1.2 * sd || i - last < FPS * 0.08) continue;
      last = i;
      const t = i / FPS;
      const near = lowerBound(pitched, t - 0.05, (e) => e.t);
      if (near < pitched.length && Math.abs(pitched[near].t - t) <= 0.05) continue;
      out.push({ t, amp: Math.min(1, perc[i] / pMax) * 0.8, melody: null, perc: true, span: 0, dur: 0 });
    }
    return out;
  }

  // ---------- 4. snap + select ----------
  const LEVEL_WEIGHT = [1.0, 0.85, 0.7];

  function snapEvents(events, grid, maxLevel, onEnv) {
    const pts = grid.filter((g) => g.level <= maxLevel);
    const slots = new Map();
    for (const e of events) {
      let snapped, level = 0;
      if (pts.length) {
        const i = lowerBound(pts, e.t, (g) => g.t);
        let best = null;
        for (const j of [i - 1, i]) {
          if (j >= 0 && j < pts.length && (!best || Math.abs(pts[j].t - e.t) < Math.abs(best.t - e.t))) best = pts[j];
        }
        if (!best) continue;
        const interval = best.step / Math.pow(2, maxLevel); // spacing of the finest allowed subdivision
        if (Math.abs(best.t - e.t) > 0.35 * interval) continue; // off-grid for this difficulty
        snapped = best.t;
        level = best.level;
      } else {
        snapped = e.t; // no beat grid: keep raw timing
      }
      const k = Math.round(e.t * FPS);
      const env = k >= 0 && k < onEnv.length ? Math.min(1, onEnv[k]) : 0;
      const strength = 0.6 * e.amp + 0.4 * env + 0.15 * Math.min(1, e.dur / 0.5);
      const key = snapped.toFixed(4);
      const prev = slots.get(key);
      if (!prev || strength > prev.strength) {
        slots.set(key, { ...e, t: snapped, level, strength, span: Math.max(e.span || 0, prev ? prev.span || 0 : 0) });
      }
    }
    return Array.from(slots.values()).sort((a, b) => a.t - b.t);
  }

  function selectByDensity(slots, diff, startSec, endSec) {
    const inRange = slots.filter((s) => s.t >= startSec && s.t <= endSec);
    if (!inRange.length) return [];
    const gMax = Math.max(...inRange.map((s) => s.strength)) || 1;
    // Local normalisation (±3 s) so quiet passages still get notes
    for (let i = 0, lo = 0, hi = 0; i < inRange.length; i++) {
      const t = inRange[i].t;
      while (inRange[lo].t < t - 3) lo++;
      while (hi < inRange.length && inRange[hi].t <= t + 3) hi++;
      let lMax = 0;
      for (let j = lo; j < hi; j++) lMax = Math.max(lMax, inRange[j].strength);
      const s = inRange[i];
      s.score = (0.6 * (s.strength / (lMax || 1)) + 0.4 * (s.strength / gMax)) * LEVEL_WEIGHT[s.level || 0];
    }
    const budget = Math.round(diff.targetNps * (endSec - startSec));
    const minGap = diff.minGapMs / 1000;
    const ranked = inRange.filter((s) => s.strength / gMax > 0.06).sort((a, b) => b.score - a.score);
    const picked = [];
    for (const s of ranked) {
      if (picked.length >= budget) break;
      const i = lowerBound(picked, s.t, (p) => p.t);
      if (i > 0 && s.t - picked[i - 1].t < minGap) continue;
      if (i < picked.length && picked[i].t - s.t < minGap) continue;
      picked.splice(i, 0, s);
    }
    return picked;
  }

  // ---------- 5. lanes ----------
  function assignLanes(picked, activeLanes, diff) {
    const L = activeLanes.length;
    const pitchedIdx = picked.map((p, i) => (p.melody != null ? i : -1)).filter((i) => i >= 0);
    const out = [];
    let prevPos = Math.floor(L / 2), prevPitch = null, prevT = -1, bounce = 1;
    let w0 = 0, w1 = 0;
    for (let i = 0; i < picked.length; i++) {
      const p = picked[i];
      const gapMs = prevT < 0 ? Infinity : (p.t - prevT) * 1000;
      let pos;
      if (p.melody != null) {
        // Pitch range of nearby melody notes (±3 s) defines the keyboard span
        // (full range, not percentiles: clipping pins runs against the edge)
        while (w0 < pitchedIdx.length && picked[pitchedIdx[w0]].t < p.t - 3) w0++;
        while (w1 < pitchedIdx.length && picked[pitchedIdx[w1]].t <= p.t + 3) w1++;
        const near = [];
        for (let j = w0; j < w1; j++) near.push(picked[pitchedIdx[j]].melody);
        let lo = Math.min(...near), hi = Math.max(...near);
        if (hi - lo < L + 1) { const c = (lo + hi) / 2; lo = c - (L + 1) / 2; hi = c + (L + 1) / 2; }
        pos = Math.round(Math.max(0, Math.min(1, (p.melody - lo) / (hi - lo))) * (L - 1));
        if (prevPitch != null) {
          const dp = p.melody - prevPitch;
          // Runs longer than the keyboard trill on the last two keys
          // instead of hammering the edge key
          if (dp > 0 && pos <= prevPos) pos = prevPos === L - 1 ? L - 2 : prevPos + 1;
          else if (dp < 0 && pos >= prevPos) pos = prevPos === 0 ? 1 : prevPos - 1;
          else if (dp === 0) pos = prevPos;
        }
        prevPitch = p.melody;
      } else {
        // Drum hit: hop two lanes, bouncing off the edges
        pos = prevPos + 2 * bounce;
        if (pos > L - 1 || pos < 0) { bounce = -bounce; pos = prevPos + 2 * bounce; }
        pos = Math.max(0, Math.min(L - 1, pos));
      }
      // Too-fast repeat on one key -> step toward the centre instead
      if (pos === prevPos && gapMs < diff.jackMs) {
        pos = prevPos < (L - 1) / 2 ? prevPos + 1 : prevPos - 1;
      }
      // Fast notes: no wild jumps
      if (gapMs < 200 && Math.abs(pos - prevPos) > 2) pos = prevPos + 2 * Math.sign(pos - prevPos);
      out.push({ timeMs: p.t * 1000, lane: activeLanes[pos], pos });
      prevPos = pos;
      prevT = p.t;
    }
    return out;
  }

  // Two-key chords on strong on-beat events with real harmonic spread
  function addChords(picked, laned, activeLanes, diff) {
    if (!diff.chordRate || activeLanes.length < 3) return [];
    const cands = picked
      .map((p, i) => ({ p, i }))
      .filter(({ p, i }) => p.level === 0 && p.span >= 3 && p.melody != null &&
        (i === 0 || (p.t - picked[i - 1].t) >= 0.2) &&
        (i === picked.length - 1 || (picked[i + 1].t - p.t) >= 0.2))
      .sort((a, b) => b.p.score - a.p.score)
      .slice(0, Math.round(picked.length * diff.chordRate));
    const L = activeLanes.length;
    return cands.map(({ p, i }) => {
      const pos = laned[i].pos;
      // Bass note goes to the left of the melody (or right if no room)
      const off = Math.min(2, Math.max(1, Math.round(p.span / 5)));
      const second = pos - off >= 0 ? pos - off : Math.min(L - 1, pos + off);
      return { timeMs: p.t * 1000, lane: activeLanes[second] };
    });
  }

  /**
   * @param tx transcription from RG.Transcribe.transcribe
   * @param diff difficulty params (see difficulty.js)
   */
  function buildChart(tx, diff, activeLanes, durationMs, padMs) {
    const perc = percussiveEnv(tx.mono);
    const on = combinedOnset(perc, tx.onsetTimes, tx.pitchedOnset);
    const period = estimatePeriod(on);
    let beats = trackBeats(on, period);
    if (beats.length < 8) beats = [];
    const bpm = beats.length > 1 ? 60 / median(beats.slice(1).map((b, i) => b - beats[i])) : null;
    const grid = buildGrid(beats);

    const pitched = pitchedEvents(tx.notes);
    const events = pitched.concat(percussiveEvents(perc, pitched)).sort((a, b) => a.t - b.t);
    const slots = snapEvents(events, grid, diff.gridLevel, on);

    const startSec = padMs / 1000;
    const endSec = (durationMs - padMs) / 1000;
    const picked = selectByDensity(slots, diff, startSec, endSec);
    const laned = assignLanes(picked, activeLanes, diff);
    const chords = addChords(picked, laned, activeLanes, diff);
    const notes = laned.map(({ timeMs, lane }) => ({ timeMs, lane })).concat(chords)
      .sort((a, b) => a.timeMs - b.timeMs);

    const phase = beats.length ? downbeatPhase(beats, perc) : 0;
    return {
      notes,
      bpm,
      beats: beats.slice(phase).map((b) => b * 1000)
    };
  }

  window.RG.MapGen = { buildChart };
})();
