// The message window: speaker tab, typewriter text, inline markup.
//
// Inline markup in any line of dialogue:
//   *word*  emphasis   ~word~  wavy   ^word^  shaky   |  dramatic beat (a pause, not shown)
import { byId } from "./util.js";

export function createText({ speakers = {}, defaultVoice = { color: "#3a4560", speed: 22 } }, stage) {
  const box = byId("dialogueBox");
  const speakerEl = byId("speaker");
  const textEl = byId("text");
  const typing = { active: false, glyphs: [], idx: 0, speed: 22, timer: null };
  let waiting = null; // resolve() for the line on screen
  let linesSeen = 0;

  function renderMarkup(text) {
    const frag = document.createDocumentFragment();
    const glyphs = [];
    const mode = { em: false, wavy: false, shake: false };
    let wrapper = null, word = null, fxIndex = 0;

    const openWrapper = () => {
      const node = document.createElement(mode.em ? "em" : "span");
      if (mode.wavy) node.classList.add("wavy");
      if (mode.shake) node.classList.add("shake");
      frag.appendChild(node);
      wrapper = node;
      word = null;
      fxIndex = 0;
    };
    openWrapper();

    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i];
      if (c === "*" || c === "~" || c === "^") {
        if (c === "*") mode.em = !mode.em;
        if (c === "~") mode.wavy = !mode.wavy;
        if (c === "^") mode.shake = !mode.shake;
        openWrapper();
        continue;
      }
      if (c === "|") {
        if (glyphs.length) glyphs[glyphs.length - 1].pause += 320;
        continue;
      }
      if (c === " " || c === "\n") {
        wrapper.appendChild(document.createTextNode(" "));
        word = null;
        continue;
      }
      if (!word) {
        word = document.createElement("span");
        word.className = "w";
        wrapper.appendChild(word);
      }
      const span = document.createElement("span");
      span.className = "ch";
      span.textContent = c;
      span.style.setProperty("--i", String(fxIndex++));
      word.appendChild(span);

      // Punctuation rhythm: pause after sentence ends, a little after commas/dashes
      const nxt = chars[i + 1];
      const atBoundary = nxt === undefined || " \"*~^|'".includes(nxt);
      let pause = 0;
      if (".!?…".includes(c) && atBoundary) pause = 230;
      else if (",;:".includes(c) && atBoundary) pause = 110;
      else if (c === "—") pause = 140;
      glyphs.push({ span, pause });
    }
    return { frag, glyphs };
  }

  function show(speaker, text) {
    const voice = speakers[speaker] || defaultVoice;
    box.style.setProperty("--accent", voice.color || defaultVoice.color);
    box.classList.toggle("narration", !!voice.narration);
    box.classList.toggle("system", !!voice.system);
    if (speakerEl.textContent !== speaker) {
      speakerEl.textContent = speaker;
      speakerEl.classList.remove("pop");
      if (!voice.narration) {
        void speakerEl.offsetWidth;
        speakerEl.classList.add("pop");
      }
    }
    stage.spotlight(speaker, !!(voice.narration || voice.system));
    startTyping(text, voice.speed || defaultVoice.speed);
  }

  function startTyping(text, speed) {
    stop();
    const { frag, glyphs } = renderMarkup(String(text ?? ""));
    textEl.innerHTML = "";
    textEl.appendChild(frag);
    const caret = document.createElement("span");
    caret.className = "caret";
    caret.setAttribute("aria-hidden", "true");
    caret.textContent = "❄";
    textEl.appendChild(caret);
    fit();
    box.classList.remove("done");
    Object.assign(typing, { glyphs, idx: 0, speed, active: true });
    tick(60);
  }

  // The window has a fixed height; very long lines step the font down until they fit
  function fit() {
    textEl.style.fontSize = "";
    let size = parseFloat(getComputedStyle(textEl).fontSize) || 20;
    const min = size * 0.6;
    while (textEl.scrollHeight > textEl.clientHeight + 1 && size > min) {
      size -= 1;
      textEl.style.fontSize = `${size}px`;
    }
  }

  function tick(delay) {
    typing.timer = setTimeout(() => {
      if (!typing.active) return;
      if (typing.idx >= typing.glyphs.length) return complete();
      const g = typing.glyphs[typing.idx++];
      g.span.classList.add("in");
      tick(typing.speed + g.pause);
    }, delay);
  }

  function complete() {
    clearTimeout(typing.timer);
    typing.timer = null;
    for (let i = typing.idx; i < typing.glyphs.length; i++) typing.glyphs[i].span.classList.add("in");
    typing.idx = typing.glyphs.length;
    typing.active = false;
    box.classList.add("done");
  }

  function stop() {
    clearTimeout(typing.timer);
    Object.assign(typing, { timer: null, active: false, glyphs: [], idx: 0 });
  }

  return {
    // Show a line and resolve once the player moves past it
    say(speaker, text) {
      show(speaker, text);
      return new Promise((resolve) => { waiting = resolve; });
    },
    // First press finishes the typing, the next one moves on
    advance() {
      if (typing.active) return complete();
      if (!waiting) return;
      if (++linesSeen > 3) byId("advanceHint")?.classList.add("gone");
      const r = waiting;
      waiting = null;
      r();
    },
    clear() {
      stop();
      waiting = null;
      textEl.innerHTML = "";
      box.classList.remove("done");
    },
    fit,
  };
}
