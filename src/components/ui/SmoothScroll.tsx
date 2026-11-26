"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SECTION_IDS } from "@/data/rail";
import { anchorToRail, anchorToTime, sectionRestRail } from "@/lib/railAnchors";
import { setLenis } from "@/lib/lenis";
import { experienceStore, frame } from "@/store/experience";

gsap.registerPlugin(ScrollTrigger);

/**
 * Lenis smooth scroll + GSAP ticker sync + the scroll → camera-rail driver.
 * Writes only to the mutable `frame` object (no React renders); touches the zustand store
 * only when the active section changes or the scroll-driven time of day moves a visible step.
 */
export function SmoothScroll() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reduced =
      params.has("reduced") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    experienceStore.setState({ reducedMotion: reduced, debug: params.has("debug") });
    document.documentElement.dataset.reduced = String(reduced);
    if (params.has("debug")) {
      // Dev handle for tuning from the console: __kinara.store.getState().setSeason("winter")
      (window as unknown as { __kinara: unknown }).__kinara = { store: experienceStore, frame };
    }

    const lenis = new Lenis({
      lerp: reduced ? 1 : 0.075,
      smoothWheel: !reduced,
      wheelMultiplier: 0.9,
      anchors: true,
    });
    setLenis(lenis);

    // Start at the top unless deep-linked, and keep scroll locked until the loader has gone.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (!window.location.hash) window.scrollTo(0, 0);
    const unsubEntered = experienceStore.subscribe((s, prev) => {
      if (s.entered && !prev.entered) lenis.start();
    });
    if (!experienceStore.getState().entered) lenis.stop();

    // Section boundaries in document space. A section "starts" when its top reaches mid-viewport.
    let starts: number[] = [];
    let maxScroll = 1;
    const measure = () => {
      const vh = window.innerHeight;
      const y = window.scrollY;
      starts = SECTION_IDS.map((id, i) => {
        const el = document.querySelector<HTMLElement>(`[data-section="${id}"]`);
        if (!el) return 0;
        const top = el.getBoundingClientRect().top + y;
        return i === 0 ? 0 : Math.max(0, top - vh * 0.5);
      });
      maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
    };

    const update = (scroll: number) => {
      // Global anchor coordinate: sectionIndex + local progress within the section.
      let a = 0;
      for (let i = 0; i < starts.length; i++) {
        const s = starts[i];
        const e = i < starts.length - 1 ? starts[i + 1] : maxScroll;
        if (scroll >= s && (scroll < e || i === starts.length - 1)) {
          a = i + Math.min(1, Math.max(0, (scroll - s) / Math.max(1, e - s)));
          break;
        }
      }
      const sectionIndex = Math.min(SECTION_IDS.length - 1, Math.floor(a));
      frame.page = scroll / maxScroll;
      frame.anchor = a;
      frame.railTarget = reduced ? sectionRestRail(sectionIndex) : anchorToRail(a);
      frame.scrollTime = anchorToTime(a);

      const st = experienceStore.getState();
      const active = SECTION_IDS[sectionIndex];
      if (st.activeSection !== active) st.setActiveSection(active);
      if (!st.timeOverride && Math.abs(st.timeOfDay - frame.scrollTime) >= 0.04) {
        st.setTimeOfDay(Math.round(frame.scrollTime * 25) / 25);
      }
    };

    measure();
    update(window.scrollY);

    lenis.on("scroll", (l: Lenis) => {
      ScrollTrigger.update();
      update(l.scroll);
    });

    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    // Layout can change height after load (no-WebGL lists, fonts, sheets): re-measure now and
    // re-place every ScrollTrigger once it settles, or reveals below would fire at stale offsets.
    let lastH = document.body.scrollHeight;
    let refreshTimer = 0;
    const ro = new ResizeObserver(() => {
      measure();
      update(lenis.scroll);
      const h = document.body.scrollHeight;
      if (Math.abs(h - lastH) > 2) {
        lastH = h;
        window.clearTimeout(refreshTimer);
        refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 200);
      }
    });
    ro.observe(document.body);
    ScrollTrigger.addEventListener("refresh", measure);

    return () => {
      unsubEntered();
      ro.disconnect();
      window.clearTimeout(refreshTimer);
      ScrollTrigger.removeEventListener("refresh", measure);
      gsap.ticker.remove(tick);
      lenis.destroy();
      setLenis(null);
    };
  }, []);

  return null;
}
