// The choice menu. Pass `answer` to make it a quiz: the picked option flashes right or wrong.
import { byId } from "./util.js";

export function createChoice(flags) {
  const overlay = byId("choiceOverlay");
  let pickByNumber = null;

  return {
    // options: [{ label, value }]. Resolves with the chosen value.
    show({ kicker, title, options, answer }) {
      flags.awaitingChoice = true;
      overlay.classList.remove("hidden");
      overlay.innerHTML = "";

      const panel = document.createElement("div");
      panel.className = "choicePanel";
      panel.setAttribute("role", "dialog");
      if (kicker) {
        const k = document.createElement("div");
        k.className = "choiceKicker";
        k.textContent = kicker;
        panel.appendChild(k);
      }
      const t = document.createElement("div");
      t.className = "choiceTitle";
      t.textContent = title || "";
      panel.appendChild(t);

      const cont = document.createElement("div");
      cont.className = "choiceOptions";
      cont.style.setProperty("--n", String(options.length));
      panel.appendChild(cont);
      overlay.appendChild(panel);

      return new Promise((resolve) => {
        const buttons = [];
        let chosen = false;
        options.forEach((opt, i) => {
          const btn = document.createElement("button");
          btn.className = "choiceBtn";
          btn.style.setProperty("--i", String(i));
          const key = document.createElement("span");
          key.className = "key";
          key.textContent = String(i + 1);
          const label = document.createElement("span");
          label.textContent = opt.label;
          btn.append(key, label);
          btn.addEventListener("click", () => {
            if (chosen) return;
            chosen = true;
            pickByNumber = null;
            cont.classList.add("locked");
            let delay = 280;
            if (answer !== undefined) {
              const right = opt.value === answer;
              btn.classList.add(right ? "right" : "wrong");
              if (!right) buttons[options.findIndex((o) => o.value === answer)]?.classList.add("right");
              delay = right ? 750 : 1150;
            } else {
              btn.classList.add("picked");
            }
            setTimeout(() => {
              overlay.classList.add("hidden");
              flags.awaitingChoice = false;
              resolve(opt.value);
            }, delay);
          });
          buttons.push(btn);
          cont.appendChild(btn);
        });
        pickByNumber = (n) => buttons[n - 1]?.click();
      });
    },

    pick(n) { pickByNumber?.(n); },

    close() {
      pickByNumber = null;
      flags.awaitingChoice = false;
      overlay.classList.add("hidden");
      overlay.innerHTML = "";
    },
  };
}
