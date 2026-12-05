# 14 Days Until Christmas

Visual Novel/Dating Sim

Visit https://cosineai.github.io/14-days-until-christmas/ to play, or serve this folder locally
(the game loads its story files, so opening `index.html` straight from disk won't work):

```
python3 -m http.server 8000     # then open http://localhost:8000
```

## How it's put together

- `story/*.json`: every scene, line of dialogue, choice and ending. See [story/README.md](story/README.md) for how to edit them.
- `game.json`: characters, speaker colors, backgrounds, music, HUD, title screen, credits.
- `rules.js`: the few game-specific calculations (quiz pick, lunch menu, hangout tier, ending winner).
- `engine/`: the visual novel engine itself. It knows nothing about this story.
- `node engine/check.mjs`: checks the story files for mistakes after editing.
- `assets/css/`: the styles, one file per part of the screen (`title`, `stage` for backgrounds, cards, ending and credits, `characters`, `dialogue`, `choice`, `effects`, `dev`). They load in the order listed in `index.html`; `overrides.css` stays last.

#retro-gaming #flash-games #newgrounds
