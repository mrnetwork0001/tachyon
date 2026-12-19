"use client";

// Scroll effects for the landing page, in the spirit of Truvian's landing:
// section labels draw in, headline words rise out of line masks, cards and rows stagger in,
// figures count up once, and the race log sways with a scanning hairline.
// Everything hidden-before-reveal is scoped to `html.js-reveal`, which is only added here when
// IntersectionObserver exists and the visitor allows motion. Without JS or with reduced motion
// the page is fully visible and still.

import { useEffect } from "react";

/** Wrap each word (and each element, e.g. the serif accent) in a line mask. */
function wrapWords(heading: HTMLElement) {
  if (heading.dataset.wordsDone) return;
  heading.dataset.wordsDone = "1";
  let w = 0;
  const children = Array.from(heading.childNodes);
  for (const node of children) {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === "BR") continue;
    const parts = node.nodeType === Node.TEXT_NODE ? (node.textContent ?? "").split(/(\s+)/) : [node];
    const frag = document.createDocumentFragment();
    for (const part of parts) {
      if (typeof part === "string") {
        if (part === "") continue;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
          continue;
        }
        const outer = document.createElement("span");
        outer.className = "rw";
        const inner = document.createElement("span");
        inner.style.setProperty("--w", String(w++));
        inner.textContent = part;
        outer.appendChild(inner);
        frag.appendChild(outer);
      } else {
        const outer = document.createElement("span");
        outer.className = "rw";
        const inner = document.createElement("span");
        inner.style.setProperty("--w", String(w++));
        inner.appendChild(part.cloneNode(true));
        outer.appendChild(inner);
        frag.appendChild(outer);
      }
    }
    node.parentNode?.replaceChild(frag, node);
  }
}

function countUp(el: HTMLElement) {
  if (el.dataset.counted) return;
  el.dataset.counted = "1";
  // Find the first text node that starts with a number (optionally "$", commas, decimals).
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node: Text | null = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (/^\s*\$?[\d][\d,]*\.?\d*/.test(n.textContent ?? "")) {
      node = n as Text;
      break;
    }
  }
  if (!node) return;
  const text = node.textContent ?? "";
  const m = text.match(/^(\s*\$?)([\d,]*\.?\d+)([\s\S]*)$/);
  if (!m) return;
  const target = Number(m[2].replace(/,/g, ""));
  const dec = (m[2].split(".")[1] ?? "").length;
  const grouped = m[2].includes(",");
  const fmt = (v: number) =>
    grouped
      ? v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })
      : v.toFixed(dec);
  const t0 = performance.now();
  const dur = 1100;
  const step = (ts: number) => {
    const k = Math.min(1, (ts - t0) / dur);
    const eased = 1 - Math.pow(1 - k, 3);
    node!.textContent = m[1] + fmt(target * eased) + m[3];
    if (k < 1) requestAnimationFrame(step);
  };
  node.textContent = m[1] + fmt(0) + m[3];
  requestAnimationFrame(step);
}

export function LandingEffects() {
  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !("IntersectionObserver" in window)) return;

    const root = document.documentElement;
    root.classList.add("js-reveal");

    document.querySelectorAll<HTMLElement>("[data-words]").forEach(wrapWords);

    // Stagger containers: index their children and reveal the children one by one.
    const targets: HTMLElement[] = [];
    document.querySelectorAll<HTMLElement>("[data-stagger]").forEach((box) => {
      Array.from(box.children).forEach((child, i) => {
        if (!(child instanceof HTMLElement)) return;
        child.style.setProperty("--i", String(i));
        if (child.matches("[data-reveal]")) targets.push(child);
      });
    });
    document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
      if (!targets.includes(el)) targets.push(el);
    });

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          io.unobserve(el);
          el.classList.add("in");
          el.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
          if (el.matches("[data-count]")) countUp(el);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    targets.forEach((el) => io.observe(el));

    // Safety net: if anything above the fold never intersects (odd viewport), show it anyway.
    const fallback = window.setTimeout(() => {
      targets.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0 && !el.classList.contains("in")) {
          el.classList.add("in");
          el.querySelectorAll<HTMLElement>("[data-count]").forEach(countUp);
        }
      });
    }, 1500);

    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
      root.classList.remove("js-reveal");
    };
  }, []);

  return null;
}
