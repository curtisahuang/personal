// Everything behind the message window: backgrounds, character sprites, scene transitions,
// date-stamp cards, location tags, flash/quake effects and the end credits.
import { byId, wait } from "./util.js";

const WIPE_MS = 660;

export function createStage(config, audio, flags) {
  const backgrounds = config.backgrounds || {};
  const characters = config.characters || {};
  const scene = byId("scene");
  const bg = byId("background");
  const bgNext = byId("bgNext");
  const dialogueBox = byId("dialogueBox");
  const choiceOverlay = byId("choiceOverlay");
  const textEl = byId("text");

  // One sprite element per character in game.json
  const charsWrap = byId("characters");
  const sprites = {};
  charsWrap.innerHTML = "";
  for (const [key, c] of Object.entries(characters)) {
    const node = document.createElement("div");
    node.className = `char ${key}`;
    node.dataset.name = c.name || key;
    node.setAttribute("aria-hidden", "true");
    charsWrap.appendChild(node);
    sprites[key] = node;
  }

  function bgImage(kind) { return backgrounds[kind]?.image; }

  // Backgrounds may ask for a sprite variant ("christmas" outfits for the ending, etc.)
  function dressFor(kind) {
    const variant = backgrounds[kind]?.sprites || "default";
    for (const [key, c] of Object.entries(characters)) {
      const src = c.sprites?.[variant] || c.sprites?.default;
      if (src) sprites[key].style.backgroundImage = `url("${src}")`;
    }
  }

  const preloaded = {};
  function preload(kind) {
    const src = bgImage(kind);
    if (!src) return Promise.resolve();
    preloaded[src] ||= new Promise((resolve) => {
      const img = new Image();
      img.onload = img.onerror = () => resolve();
      img.src = src;
    });
    return preloaded[src];
  }

  function paint(node, kind) {
    const src = bgImage(kind);
    node.style.backgroundImage = src ? `url("${src}")` : "";
    node.style.backgroundColor = "#0b1220";
    node.dataset.kind = kind;
  }

  function musicFor(kind) {
    return backgrounds[kind]?.music || config.music?.default;
  }

  // Portraits stand just behind the top edge of the dialogue box
  function alignPortraits() {
    const gap = Math.max(0, scene.getBoundingClientRect().bottom - dialogueBox.getBoundingClientRect().top);
    if (gap > 0) charsWrap.style.setProperty("--dlg-top", `${Math.round(gap)}px`);
  }

  // Fade the cast in/out in place (used under the wipe, where nobody sees them move).
  // spread: stand them side by side in evenly spaced slots instead of all at center.
  function showOnly(who = [], { spread = false } = {}) {
    const names = new Set(who);
    alignPortraits();
    for (const [key, node] of Object.entries(sprites)) {
      node.classList.remove("exit", "enter", "slide-in");
      const slot = who.indexOf(key);
      node.classList.toggle("spread", spread && slot >= 0);
      // centered on 50%, slots up to 44% apart (two characters stand at 28% and 72%)
      const gap = Math.min(44, 88 / who.length);
      if (spread && slot >= 0) node.style.setProperty("--slot-x", `${50 + (slot - (who.length - 1) / 2) * gap}%`);
      else node.style.removeProperty("--slot-x");
      if (names.has(key)) node.classList.add("visible");
      else node.classList.remove("visible", "speaking", "listening");
    }
  }

  // Jump a sprite to a new resting state without animating there
  function snap(node, fn) {
    node.style.transition = "none";
    fn();
    void node.offsetWidth;
    node.style.transition = "";
  }

  // Change the cast mid-scene: whoever leaves slides off to the left, then whoever arrives slides in from the right
  const SLIDE_OUT_MS = 480, SLIDE_GAP_MS = 260;
  function swap(who = []) {
    const names = new Set(who);
    alignPortraits();
    const visible = (k) => sprites[k].classList.contains("visible");
    const leaving = Object.keys(sprites).filter((k) => visible(k) && !names.has(k));
    const entering = [...names].filter((k) => sprites[k] && !visible(k));

    for (const k of leaving) {
      const node = sprites[k];
      node.classList.remove("visible", "speaking", "listening", "slide-in");
      node.classList.add("exit");
      setTimeout(() => {
        if (!node.classList.contains("visible")) snap(node, () => node.classList.remove("exit"));
      }, SLIDE_OUT_MS + 40);
    }
    for (const k of entering) {
      const node = sprites[k];
      snap(node, () => { node.classList.remove("exit"); node.classList.add("enter"); });
      node.style.setProperty("--enter-delay", `${leaving.length ? SLIDE_GAP_MS : 0}ms`);
      node.classList.remove("enter");
      node.classList.add("visible", "slide-in");
    }
  }

  // The on-screen character who is talking gets a little bob; if the talker is off-screen, the others dim.
  function spotlight(speaker, isNarration) {
    const key = Object.keys(sprites).find((k) => (characters[k].name || k) === speaker);
    const talkerVisible = key && sprites[key].classList.contains("visible");
    for (const [k, node] of Object.entries(sprites)) {
      if (!node.classList.contains("visible")) {
        node.classList.remove("listening", "speaking");
        continue;
      }
      if (k === key) {
        node.classList.remove("listening", "speaking");
        void node.offsetWidth;
        node.classList.add("speaking");
      } else {
        node.classList.remove("speaking");
        node.classList.toggle("listening", !isNarration && !talkerVisible);
      }
    }
  }

  function setCard(card) {
    const node = byId("sceneCard");
    node.querySelector(".card-jp").textContent = card.jp || "";
    node.querySelector(".card-kicker").textContent = card.kicker || "";
    node.querySelector(".card-title").innerHTML = card.title || "";
    node.querySelector(".card-sub").textContent = card.sub || "";
  }

  // clear = the card floats on top of the wipe's solid body instead of its own backdrop
  function showVeil(card, warm, clear) {
    const veil = byId("veil");
    const cardNode = byId("sceneCard");
    veil.classList.toggle("warm", !!warm && !clear);
    veil.classList.toggle("clear", !!clear);
    if (card) setCard(card);
    cardNode.classList.remove("show");
    veil.classList.add("show");
    if (card) setTimeout(() => cardNode.classList.add("show"), 220);
  }
  function hideVeil() {
    byId("sceneCard")?.classList.remove("show");
    byId("veil")?.classList.remove("show", "interactive", "ending", "credits", "on-art", "blackout");
    byId("endingArt")?.remove();
  }

  let tagTimer = null;
  function showLocationTag(html) {
    const tag = byId("locationTag");
    tag.innerHTML = html;
    tag.classList.add("show");
    clearTimeout(tagTimer);
    tagTimer = setTimeout(() => tag.classList.remove("show"), 2200);
  }

  function wipeCover(warm) {
    const w = byId("wipe");
    w.classList.toggle("warm", !!warm);
    w.classList.remove("leave");
    void w.offsetWidth;
    w.classList.add("cover");
    return wait(WIPE_MS);
  }
  function wipeLeave() {
    const w = byId("wipe");
    w.classList.add("leave");
    w.classList.remove("cover");
    return wait(WIPE_MS).then(() => w.classList.remove("leave"));
  }

  let token = 0;

  return {
    showOnly,
    swap,
    spotlight,
    alignPortraits,
    showVeil,
    hideVeil,
    setCard,

    fx(list) {
      if (!list) return;
      list = Array.isArray(list) ? list : [list];
      if (list.includes("flash")) {
        const f = byId("flash");
        f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
      }
      if (list.includes("quake")) {
        scene.classList.remove("quake"); void scene.offsetWidth; scene.classList.add("quake");
        setTimeout(() => scene.classList.remove("quake"), 450);
      }
    },

    // Put a background up with no transition (title screen, reset)
    setBackground(kind) {
      dressFor(kind);
      paint(bg, kind);
    },

    /**
     * Move to a new scene: a diagonal candy-cane wipe sweeps across, the scene changes
     * underneath it (optionally showing a date-stamp card), then it sweeps off.
     * Resolves when the new scene is ready for dialogue. A newer transition cancels this one.
     */
    transition({ bg: kind, chars = [], card = null, tag = null, warm = false, hold = 1500, music = null }) {
      const mine = ++token;
      const alive = () => mine === token;
      flags.transitioning = true;
      dialogueBox.classList.add("away");
      dialogueBox.classList.remove("done");
      choiceOverlay.classList.add("hidden");
      const track = music || musicFor(kind);
      if (track) audio.play(track);

      const ready = preload(kind);
      return new Promise((resolve) => {
        wipeCover(warm)
          .then(() => ready)
          .then(() => {
            if (!alive()) return;
            showOnly();
            textEl.innerHTML = "";
            dressFor(kind);
            paint(bg, kind);
            if (card) {
              showVeil(card, warm, true);
              return wait(hold + 500).then(() => { if (alive()) hideVeil(); return wait(420); });
            }
            return wait(140);
          })
          .then(() => {
            if (!alive()) return;
            wipeLeave();
            setTimeout(() => { if (alive()) showOnly(chars); }, 260);
            if (tag) setTimeout(() => { if (alive()) showLocationTag(tag); }, 420);
            setTimeout(() => {
              if (!alive()) return;
              dialogueBox.classList.remove("away");
              flags.transitioning = false;
              resolve();
            }, WIPE_MS - 80);
          });
      });
    },

    // A beat on the cast, then the title card -> rolling credits -> a final card with a Return to Title button.
    // cast: characters who stand side by side in the scene behind the cards (e.g. the couple);
    // without one, the cards sit on a warm full-screen backdrop instead.
    // image: once the credits start the scene fades to black and this picture sits centered behind them and the final card.
    async theEnd({ kicker = "", title = "The End", sub = "", after = {}, cast = [], image = "" }, credits = {}, onReturn) {
      const mine = ++token;
      flags.transitioning = true;
      dialogueBox.classList.add("offstage");
      const veil = byId("veil");
      cast = cast.filter((k) => sprites[k]);
      if (cast.length) {
        // a quiet beat on the couple alone before any text appears
        showOnly(cast, { spread: true });
        await wait(1800);
        if (mine !== token) return;
        showVeil({ kicker, title, sub }, false, false);
        veil.classList.add("ending");
      } else {
        showVeil({ kicker, title, sub }, true);
      }
      let art = null;
      if (image) {
        byId("endingArt")?.remove();
        art = document.createElement("img");
        art.id = "endingArt";
        art.alt = "";
        art.decoding = "async";
        art.src = image;
        veil.insertBefore(art, byId("sceneCard"));
      }
      await wait(5200);
      if (mine !== token) return;

      byId("sceneCard").classList.remove("show");
      const roll = byId("creditsRoll");
      roll.innerHTML = `<div class="big">${credits.title || ""}</div>` +
        (credits.roles || []).map(([role, who]) => `<div class="role">${role}</div><div class="who">${who}</div>`).join("");
      roll.classList.remove("rolling");
      roll.style.setProperty("--roll", `${credits.seconds || 32}s`);
      // one step at a time so nothing crossfades over anything else:
      // the card fades out, the whole scene fades to black, the picture fades in, then the roll starts
      await wait(800);
      if (mine !== token) return;
      veil.classList.add("blackout");
      await wait(1600);
      if (mine !== token) return;
      showOnly([]); // already hidden behind the black
      if (art) {
        art.classList.add("show", "dim");
        await wait(1400);
        if (mine !== token) return;
      }
      roll.classList.add("rolling");
      await new Promise((r) => roll.addEventListener("animationend", r, { once: true }));
      if (mine !== token) return;

      roll.classList.remove("rolling");
      art?.classList.remove("dim");
      setCard({ title: after.title || "", sub: after.sub || "" });
      const cardNode = byId("sceneCard");
      const btn = document.createElement("button");
      btn.className = "card-btn";
      btn.textContent = after.button || "Return to Title";
      btn.addEventListener("click", onReturn);
      const subEl = cardNode.querySelector(".card-sub");
      subEl.appendChild(document.createElement("br"));
      subEl.appendChild(btn);
      if (after.hint) {
        const hint = document.createElement("span");
        hint.className = "card-hint";
        hint.textContent = after.hint;
        subEl.appendChild(hint);
      }
      byId("veil").classList.add("interactive");
      // over a picture: a compact frosted panel at the bottom, clear of the faces
      byId("veil").classList.toggle("on-art", !!art);
      cardNode.classList.add("show");
      btn.focus();
    },

    // Cancel whatever is animating and clear the stage
    reset() {
      token++;
      flags.transitioning = false;
      hideVeil();
      dialogueBox.classList.remove("away", "offstage");
      choiceOverlay.classList.add("hidden");
      byId("wipe").classList.remove("cover", "leave");
      byId("creditsRoll").classList.remove("rolling");
      showOnly();
    },
  };
}
