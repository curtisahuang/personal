(() => {
  // Polyphonic note transcription with Spotify's basic-pitch (vendored, lazy-loaded).
  const BASE = 'assets/vendor/basic-pitch/';
  const SR = 22050;               // basic-pitch input rate
  const HOP = 256;                // model frame hop (samples)
  const WIN_FRAMES = 172;         // frames per 2 s model window
  // Same frame -> time mapping basic-pitch uses for its notes (corrects per-window drift)
  const WINDOW_OFFSET = (HOP / SR) * (WIN_FRAMES - (SR * 2 - HOP) / HOP) + 0.0018;
  const frameToSec = (f) => (f * HOP) / SR - WINDOW_OFFSET * Math.floor(f / WIN_FRAMES);

  let libPromise = null;
  let model = null;

  function loadLib() {
    if (window.BasicPitchLib) return Promise.resolve(window.BasicPitchLib);
    if (!libPromise) {
      libPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = BASE + 'basic-pitch.bundle.js';
        s.async = true;
        s.onload = () => window.BasicPitchLib
          ? resolve(window.BasicPitchLib)
          : reject(new Error('basic-pitch did not initialise'));
        s.onerror = () => { libPromise = null; reject(new Error('Could not load basic-pitch')); };
        document.head.appendChild(s);
      });
    }
    return libPromise;
  }

  async function resampleMono(audioBuf) {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const len = Math.max(1, Math.ceil(audioBuf.duration * SR));
    const off = new OAC(1, len, SR);
    const src = off.createBufferSource();
    src.buffer = audioBuf;
    src.connect(off.destination); // channels are down-mixed to mono here
    src.start();
    const out = await off.startRendering();
    return out.getChannelData(0);
  }

  /**
   * @returns {Promise<{ notes: {t,dur,pitch,amp}[], mono: Float32Array, sr: number,
   *   onsetTimes: Float32Array, pitchedOnset: Float32Array }>}
   */
  async function transcribe(audioBuf, onProgress) {
    const report = (p, label) => { if (onProgress) onProgress(p, label); };
    report(0, 'Loading note model…');
    const lib = await loadLib();
    if (!model) model = new lib.BasicPitch(BASE + 'model/model.json');
    await model.model; // weights must exist before we open a tensor scope

    const mono = await resampleMono(audioBuf);
    const frames = [];
    const onsets = [];

    // basic-pitch never disposes its intermediate tensors; scope them so
    // each analysed song doesn't leak tens of MB of GPU memory.
    const tf = lib.tf;
    tf.engine().startScope();
    try {
      await model.evaluateModel(
        mono,
        (f, o) => {
          for (let i = 0; i < f.length; i++) frames.push(f[i]);
          for (let i = 0; i < o.length; i++) onsets.push(o[i]);
        },
        (p) => report(p, 'Listening for notes…')
      );
    } finally {
      tf.engine().endScope();
    }
    report(1, 'Building chart…');

    // Onset strength per model frame, summed across pitches (read before
    // outputToNotesPoly, which modifies the arrays in place)
    const n = onsets.length;
    const pitchedOnset = new Float32Array(n);
    const onsetTimes = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const row = onsets[i];
      let s = 0;
      for (let k = 0; k < row.length; k++) if (row[k] > 0.1) s += row[k];
      pitchedOnset[i] = s;
      onsetTimes[i] = frameToSec(i);
    }

    const raw = lib.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11);
    const notes = lib.noteFramesToTime(raw).map((e) => ({
      t: e.startTimeSeconds,
      dur: e.durationSeconds,
      pitch: e.pitchMidi,
      amp: e.amplitude
    }));
    notes.sort((a, b) => a.t - b.t);
    return { notes, mono, sr: SR, onsetTimes, pitchedOnset };
  }

  window.RG.Transcribe = { transcribe, loadLib };
})();
