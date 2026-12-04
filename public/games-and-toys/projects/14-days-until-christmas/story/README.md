# Writing the story

The whole story (every scene, line, choice and ending) lives in the JSON files in this folder.
Edit them, run the checker, and reload the game.

```
node engine/check.mjs      # from the game folder: finds typos in scene names, lists and expressions
```

## Where things are

| File | What's in it |
|---|---|
| `prologue.json` | The opening scene |
| `morning.json` | Day title card, homeroom, Mei, gossip (plus the line pools for all of these) |
| `quiz.json` | The pop quiz, trivia questions, class and teacher reactions |
| `lunch.json` | The lunch choice, what each dish does, lunch lines |
| `after-school.json` | Where Yui goes after school, and which hangout tier plays |
| `hangouts/ryu.json` … | Each boy's hangout scenes, `ryu.0` (first meeting) to `ryu.13` |
| `evening.json` | Evenings at home, Kaito's nights, Yui's thoughts about each boy |
| `endings.json` | Christmas Eve: who wins, each ending, the secret Hard Mode endings |
| `dev.json` | Scenes used by the developer panel |
| `../game.json` | Setup: characters, speaker colors, backgrounds, music, HUD, title screen, credits |
| `../rules.js` | The few calculations that are easier in code (quiz pick, lunch menu, ending winner) |

Each story file has `"scenes"` (named lists of steps) and/or `"data"` (lists of lines to pick from,
trivia, numbers). All files are merged, so any scene can use any data.

## Lines of dialogue

```json
{ "speaker": "Kaito", "text": "Good luck, ~single~." }
```

- `speaker` is shown in the name tab. Colors and typing speed come from `speakers` in `game.json`.
  `Narrator` is italic with no tab. A speaker not listed there gets a default style.
- Markup inside `text`: `*emphasis*`, `~wavy~`, `^shaky^`, and `|` for a dramatic pause.
- `"show": ["kaito"]` changes who is on screen before the line: whoever leaves slides off to the left and
  the new character slides in from the right. Keep it to one character at a time (sprites share the
  center of the screen). Use `[]` to clear the stage.
- `"fx": "quake"` or `"fx": "flash"` plays an effect with the line.
- `{curly braces}` insert values: `"Today's special: *{special}.*"`.

## Picking random lines

```json
{ "speaker": "Teacher", "pick": "quiz.teacherRight" }
{ "speaker": "Yui", "pick": "evening.general", "count": 2 }
{ "pick": "mei.morning" }
```

`pick` names a list under `"data"` and shows one item at random (`count` shows several, no repeats).
An item can be:

- a string: one line, said by the step's `speaker`
- a list of lines: a mini-scene (that's how each Mei line comes with Yui's reply)
- `{ "if": "condition", "text": "…" }` or `{ "if": "condition", "lines": [ … ] }`: only picked when the condition is true

The list name can use `{…}` too: `"pick": "lunch.moments.{choice}"`.

## Steps

A scene is a list of steps, run top to bottom.

| Step | What it does |
|---|---|
| `{ "transition": { … } }` | Candy-cane wipe to a new place. `bg` (a name from `backgrounds` in `game.json`), `chars` (who's on screen after), `card` (`jp`, `kicker`, `title`, `sub` for a date-stamp card), `tag` (location label), `warm`, `hold` (ms the card stays), `music` |
| `{ "show": ["ryu"] }` | Change who is on screen (slides the old character off and the new one on) |
| `{ "choice": { … } }` | A menu, see below |
| `{ "set": { "eve": true } }` | Set variables |
| `{ "add": { "love.ryu": 1 } }` | Add to number variables (the amount can be an expression: `"choice == special ? 2 : 1"`) |
| `{ "eval": { "who": "pick(data.classroom.classmates)" } }` | Set variables to the result of an expression |
| `{ "if": "day <= 0", "then": [ … ], "else": [ … ] }` | Branch |
| `{ "if": "favLunch == 'Udon'", "speaker": "Haruto", "text": "…" }` | Any step with `if` (and no `then`) only runs when the condition is true |
| `{ "goto": "morning" }` | Jump to another scene (this scene stops) |
| `{ "include": "ryu.{tier}" }` | Play another scene, then carry on here |
| `{ "each": "suitors", "as": "s", "steps": [ … ] }` | Repeat steps for each item of a list |
| `{ "run": "pickQuiz" }` | Call a function from `rules.js` (`"args": { … }` passes values) |
| `{ "music": "christmas" }` | Change the music |
| `{ "wait": 500 }` | Pause (ms) |
| `{ "save": true }` | Save a checkpoint. Continue resumes from the `resume` scene with the variables as they were here (this game saves at the start of each morning and of the ending) |
| `{ "theEnd": { "kicker", "title", "sub", "after": { "title", "sub", "hint" }, "cast": ["yui", "ryu"], "image": "images/char/ryu_c.png" } }` | A short pause on the scene, the title card (e.g. "Merry Christmas!"), the credits from `game.json` (`credits.seconds` sets the scroll speed), and a final card with a Return to Title button. `cast` stands those characters side by side in the scene behind the cards (without it, the cards sit on a dark backdrop). `image` (a square picture) replaces them once the credits start, centered behind the credits and the final card |

### Choices

```json
{ "choice": {
  "kicker": "After School",
  "title": "Where do you go?",
  "options": [
    { "label": "The library, where it's quiet", "value": "library", "add": { "love.haruto": 1 }, "goto": "hangout.haruto" },
    { "label": "The gym, where it's loud", "value": "gym", "add": { "love.ryu": 1 }, "goto": "hangout.ryu" }
  ]
} }
```

- The picked `value` is stored in the variable `choice` (or the name given in `"store"`).
- Each option can have `set` / `add` / `eval`, `steps` to play, a `goto`, and an `if` to hide it.
- `"optionsFrom": "lunchMenu"` builds the options from a list variable instead, and
  `"optionLabel": "{option}…"` formats each one.
- `"answer": "{quiz.answer}"` makes it a quiz: the pick flashes green or red.
- `"shuffle": true` randomizes the order.

## Variables and expressions

Starting values are in `vars` in `game.json`. The ones listed in `save.vars` are written to the save at each
`{ "save": true }` checkpoint, so anything earned after the last checkpoint is replayed, not kept, if the player reloads.
This game uses:

| Variable | Meaning |
|---|---|
| `day` | Days left until Christmas (14 down to 1) |
| `love.ryu`, `love.haruto`, `love.kaoru` | Affection points |
| `progress.<boy>` | Highest hangout tier seen |
| `stats.lunches.<dish>`, `stats.quizzes.correct/total` | Used by the endings |
| `hard` | Hard Mode |
| `choice` | The last thing picked in a menu |
| `special`, `who`, `quiz`, `tier`, `winner`, `favLunch`, `quizRate`, … | Set during the day by scenes and `rules.js` |

Expressions (in `if`, `eval`, `add` and inside `{…}`) work like simple JavaScript:
`==  !=  <  <=  >  >=  &&  ||  !  + - * / %  a ? b : c`, `love.ryu`, `love[boy]`, `['a', 'b']`.
Story data is under `data`, e.g. `data.lunch.fans[choice]`.
Functions: `pick(list)`, `shuffle(list)`, `len(x)`, `keys(obj)`, `includes(list, x)`, `max`, `min`,
`floor`, `round`, `abs`, `title(text)` (capitalizes), `kanji(number)`, `scene(name)` (true if that scene exists).

## Recipes

**Add a Kaito evening on another day:** add a scene named `kaito.night<day>` to `evening.json`.
The evening scene plays it automatically on that day.

**Add a line Mei can say:** add a `[ { "speaker": "Mei", … }, { "speaker": "Yui", … } ]` pair to `mei.morning` in `morning.json`.

**Add a trivia question:** add `{ "q": …, "options": [ … ], "answer": … }` to a category in `quiz.json`.

**Add a new location:** add the image to `images/bg/`, list it under `backgrounds` in `game.json`
(with `music` if it has its own track), then use it as a `transition` `bg`.

**Add a character:** add their sprite to `images/char/`, list them under `characters` (sprite)
and `speakers` (name color and typing speed) in `game.json`.
