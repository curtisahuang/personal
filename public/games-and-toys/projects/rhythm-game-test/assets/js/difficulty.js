(() => {
  function getDifficulty() {
    // Prefer persisted/app-level setting
    if (window.RG && window.RG.Settings && window.RG.Settings.getDifficulty) {
      return window.RG.Settings.getDifficulty() || 'normal';
    }
    // Fallback to any legacy on-page select if present
    const el = window.RG.Dom && window.RG.Dom.difficultySelect;
    const v = (el && el.value) || 'normal';
    return (v === 'veryeasy' || v === 'easy' || v === 'hard' || v === 'extreme') ? v : 'normal';
  }

  function getDifficultyParams() {
    const d = getDifficulty();
    if (d === 'veryeasy') {
      return {
        name: 'Very Easy',
        // basic-pitch chart generator: beats only, sparse, no chords
        gridLevel: 0, targetNps: 1.2, minGapMs: 380, jackMs: 500, chordRate: 0,
        threshK: 1.8,
        minSpacingMs: 320,
        smoothRadius: 5,
        threshWindow: 52
      };
    } else if (d === 'easy') {
      return {
        name: 'Easy',
        gridLevel: 1, targetNps: 2.0, minGapMs: 220, jackMs: 350, chordRate: 0,
        threshK: 1.6,
        minSpacingMs: 260,
        smoothRadius: 4,
        threshWindow: 48
      };
    } else if (d === 'hard') {
      return {
        name: 'Hard',
        gridLevel: 2, targetNps: 3.2, minGapMs: 140, jackMs: 220, chordRate: 0.08,
        threshK: 1.2,
        minSpacingMs: 160,
        smoothRadius: 3,
        threshWindow: 40
      };
    } else if (d === 'extreme') {
      return {
        name: 'Extreme',
        gridLevel: 2, targetNps: 5.0, minGapMs: 90, jackMs: 140, chordRate: 0.15,
        threshK: 1.0,
        minSpacingMs: 100,
        smoothRadius: 2,
        threshWindow: 36
      };
    }
    return {
      name: 'Normal',
      // 8th notes at most, a little denser than Easy, with the odd chord
      gridLevel: 1, targetNps: 2.5, minGapMs: 190, jackMs: 300, chordRate: 0.04,
      threshK: 1.4,
      minSpacingMs: 210,
      smoothRadius: 4,
      threshWindow: 44
    };
  }

  function getActiveLaneIndices() {
    const d = getDifficulty();
    return d === 'veryeasy' ? [0, 2, 4] : [0, 1, 2, 3, 4];
  }

  window.RG.Difficulty = { getDifficulty, getDifficultyParams, getActiveLaneIndices };
})();