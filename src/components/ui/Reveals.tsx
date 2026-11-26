"use client";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef } from "react";
import { splitText, type SplitResult } from "@/lib/split";
import { experienceStore, useExperience } from "@/store/experience";

gsap.registerPlugin(ScrollTrigger);

const EASE = "power3.out"; // long and soft; nothing overshoots
const revealed = new WeakSet<Element>();

/**
 * Wires every `[data-reveal]` element:
 *  - `lines`  masked line rise (hero: timed intro after the loader; elsewhere: on enter)
 *  - `words`  word-by-word brightening scrubbed by scroll
 *  - `fade`   soft fade-up
 * Hero copy also drifts away, scrubbed, as the camera starts its descent.
 * Text is fully visible without JS and under reduced motion (nothing is hidden by CSS).
 */
export function Reveals() {
  const entered = useExperience((s) => s.entered);
  const heroTl = useRef<gsap.core.Timeline | null>(null);

  useEffect(() => {
    if (experienceStore.getState().reducedMotion) return;

    let splits: SplitResult[] = [];
    let ctx: gsap.Context | null = null;

    const setup = () => {
      ctx = gsap.context(() => {
        const heroLines: HTMLElement[] = [];
        const heroFades: HTMLElement[] = [];

        document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
          const kind = el.dataset.reveal;
          const inHero = !!el.closest("#hero");
          const section = el.closest("section") ?? el;

          if (kind === "lines") {
            const s = splitText(el, "lines");
            splits.push(s);
            if (inHero) {
              heroLines.push(...s.lines);
              if (!experienceStore.getState().entered) gsap.set(s.lines, { yPercent: 115 });
              return;
            }
            if (revealed.has(el)) return;
            gsap.set(s.lines, { yPercent: 115 });
            ScrollTrigger.create({
              trigger: section,
              start: "top 72%",
              end: "max",
              once: true,
              onEnter: () => {
                revealed.add(el);
                gsap.to(s.lines, { yPercent: 0, duration: 1.5, stagger: 0.12, ease: EASE });
              },
            });
          } else if (kind === "words") {
            const s = splitText(el, "words");
            splits.push(s);
            gsap.fromTo(
              s.words,
              { opacity: 0.14 },
              {
                opacity: 1,
                ease: "none",
                stagger: 0.08,
                scrollTrigger: { trigger: section, start: "top 55%", end: "top -35%", scrub: 1.2 },
              },
            );
          } else if (kind === "fade") {
            if (inHero) {
              heroFades.push(el);
              if (!experienceStore.getState().entered) gsap.set(el, { opacity: 0, y: 14 });
              return;
            }
            if (revealed.has(el)) return;
            gsap.set(el, { opacity: 0, y: 14 });
            ScrollTrigger.create({
              trigger: section,
              start: "top 72%",
              end: "max",
              once: true,
              onEnter: () => {
                revealed.add(el);
                gsap.to(el, { opacity: 1, y: 0, duration: 1.4, ease: EASE });
              },
            });
          }
        });

        // Hero intro, played once the loader has gone.
        const [eyebrow, ...rest] = heroFades;
        heroTl.current = gsap
          .timeline({ paused: true })
          .to(eyebrow ?? [], { opacity: 1, y: 0, duration: 1.4, ease: EASE }, 0.15)
          .to(heroLines, { yPercent: 0, duration: 1.8, stagger: 0.16, ease: EASE }, 0.3)
          .to(rest, { opacity: 1, y: 0, duration: 1.4, ease: EASE }, 1.1);
        if (experienceStore.getState().entered) heroTl.current.progress(1);

        // Hero copy drifts up and away as the descent begins.
        gsap.to("[data-hero-content]", {
          opacity: 0,
          y: -70,
          ease: "none",
          scrollTrigger: { trigger: "#hero", start: "top top", end: "38% top", scrub: 1 },
        });
      });
    };

    const teardown = () => {
      ctx?.revert();
      splits.forEach((s) => s.revert());
      splits = [];
    };

    setup();

    // Re-split measured lines when the width changes (line breaks move).
    let width = window.innerWidth;
    let timer = 0;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        teardown();
        setup();
        ScrollTrigger.refresh();
      }, 250);
    };
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      window.clearTimeout(timer);
      teardown();
    };
  }, []);

  useEffect(() => {
    if (entered) heroTl.current?.play();
  }, [entered]);

  return null;
}
