// Game-specific helpers for 14 Days Until Christmas.
// Story files call these with { "run": "name" }; each one reads the numbers it needs from
// story data and writes its results into variables that the scenes then use.
// `game` gives access to: vars, data, get(path), set(path, value), add(path, n), rng(), pick(list), shuffle(list)

const BOYS = ["ryu", "haruto", "kaoru"];

export default {
  // Pick a random trivia question -> quiz = { label, boy, q, options, answer }
  pickQuiz(game) {
    const categories = game.data.quiz.categories;
    const cat = categories[game.pick(Object.keys(categories))];
    const item = game.pick(cat.questions);
    game.set("quiz", { label: cat.label, boy: cat.boy, q: item.q, options: game.shuffle(item.options), answer: item.answer });
  },

  // Today's special plus two other dishes, in random order -> lunchMenu
  lunchMenu(game) {
    const special = game.get("special");
    const others = game.shuffle(game.data.lunch.menu.filter((d) => d !== special)).slice(0, 2);
    game.set("lunchMenu", game.shuffle([special, ...others]));
  },

  // Which hangout scene to play: the lowest tier not seen yet, up to what this boy's love has unlocked -> tier
  hangoutTier(game, { boy }) {
    const love = game.get(`love.${boy}`) || 0;
    const unlocked = game.data.hangouts.tierAt.filter((at) => love >= at).length;
    const seen = game.get(`progress.${boy}`) ?? -1;
    game.set("tier", Math.min(seen + 1, unlocked));
  },

  // Boys Yui has feelings for, most-liked first -> suitors = [{ key, mood: "low" | "mid" | "high" }]
  suitorsByLove(game) {
    const order = game.data.ending.tieBreak;
    const suitors = BOYS
      .map((key) => ({ key, v: game.get(`love.${key}`) || 0 }))
      .filter((s) => s.v > 0)
      .sort((a, b) => b.v - a.v || order.indexOf(a.key) - order.indexOf(b.key))
      .map(({ key, v }) => ({ key, mood: v >= 12 ? "high" : v >= 5 ? "mid" : "low" }));
    game.set("suitors", suitors);
  },

  // Christmas Eve: who (if anyone) won, plus the stats the endings mention -> winner, favLunch, quizRate
  pickWinner(game) {
    const { threshold, tieBreak, favLunchOrder } = game.data.ending;
    const need = game.get("hard") ? threshold.hard : threshold.normal;
    const best = BOYS
      .map((key) => ({ key, v: game.get(`love.${key}`) || 0 }))
      .filter((s) => s.v >= need)
      .sort((a, b) => b.v - a.v || tieBreak.indexOf(a.key) - tieBreak.indexOf(b.key))[0];
    game.set("winner", best ? best.key : "");

    const lunches = game.get("stats.lunches") || {};
    let fav = favLunchOrder[0], max = -1;
    for (const dish of favLunchOrder) {
      const n = Number(lunches[dish]) || 0;
      if (n > max) { max = n; fav = dish; }
    }
    game.set("favLunch", fav);

    const { correct = 0, total = 0 } = game.get("stats.quizzes") || {};
    game.set("quizRate", total > 0 ? correct / total : 0);
  },
};
