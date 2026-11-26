/**
 * Minimal text splitter for masked reveals (no paid GSAP plugins).
 *
 * - Elements with `[data-line]` children: each child is a line; its content is wrapped in an
 *   inner span so it can slide inside the overflow-hidden line.
 * - Otherwise the text is split into words (and, in "lines" mode, words are grouped into
 *   measured visual lines). A visually hidden copy keeps the sentence intact for screen
 *   readers; the animated copy is `aria-hidden`.
 *
 * Only use on static text: the DOM under the element is replaced.
 */
export interface SplitResult {
  lines: HTMLElement[];
  words: HTMLElement[];
  revert: () => void;
}

const inner = () => {
  const s = document.createElement("span");
  s.className = "split-line-inner";
  return s;
};

export function splitText(el: HTMLElement, mode: "lines" | "words"): SplitResult {
  const original = el.innerHTML;
  const lines: HTMLElement[] = [];
  const words: HTMLElement[] = [];
  const revert = () => {
    el.innerHTML = original;
  };

  const explicit = el.querySelectorAll<HTMLElement>(":scope > [data-line]");
  if (explicit.length) {
    explicit.forEach((line) => {
      const i = inner();
      while (line.firstChild) i.appendChild(line.firstChild);
      line.classList.add("split-line");
      line.appendChild(i);
      lines.push(i);
    });
    return { lines, words, revert };
  }

  const text = (el.textContent ?? "").replace(/\s+/g, " ").trim();
  el.textContent = "";
  const sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = text;
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  el.append(sr, visual);

  const tokens = text.split(" ");
  tokens.forEach((t, i) => {
    const w = document.createElement("span");
    w.className = "split-word";
    w.textContent = i < tokens.length - 1 ? `${t} ` : t;
    visual.appendChild(w);
    words.push(w);
  });

  if (mode === "lines") {
    const groups: HTMLElement[][] = [];
    let top = Number.NaN;
    for (const w of words) {
      const t = w.offsetTop;
      if (!(Math.abs(t - top) <= 2)) {
        groups.push([]);
        top = t;
      }
      groups[groups.length - 1].push(w);
    }
    visual.textContent = "";
    for (const g of groups) {
      const line = document.createElement("span");
      line.className = "split-line";
      const i = inner();
      g.forEach((w) => i.appendChild(w));
      line.appendChild(i);
      visual.appendChild(line);
      lines.push(i);
    }
  }

  return { lines, words, revert };
}
