# Present Clicker

A satirical clicker about working as an elf in Santa's workshop. Santa wants
numbers, not excuses. Management has cut the proofreading budget. A morale
visit has been scheduled. The intern will read the memo exactly as written.

Plain static files: open `index.html`, no build step.

- `assets/config.*.js`: producers and upgrades (including `dread` / `twist` text overrides)
- `assets/game-state.js`: state and progression math
- `assets/game-save.js`: localStorage save/load
- `assets/game-logging.js`: story, log, memo, and flavor text
- `assets/game-fx.js`: particles, floating numbers, ambient weather
- `assets/game-twist.js`: foreshadowing ("dread") and the summoning sequence
- `assets/game-ui.js`: shop rendering, input, main loop
- `assets/game-dev-console.js`: press `d` for the dev console (including jump-to-summoning)
