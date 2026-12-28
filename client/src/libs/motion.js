import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

export const reducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
/** Scroll-linked (scrubbed) effects are kept to large screens with a mouse, so phones stay smooth. */
export const bigScreen = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(min-width: 961px) and (pointer: fine)").matches);

/**
 * The same entrances as the ATP ROYALE shop, for the public pages:
 *   [data-lines]    each heading line rises out of its own mask
 *   [data-parallax] a photo drifts inside its frame while the page scrolls (large screens)
 *
 * Pages fill in as their data arrives, so headings that appear later are picked up too.
 * Returns a function that undoes everything, for when the page changes.
 */
export function revealIn(root) {
  if (!root || reducedMotion()) return () => {};
  const ctx = gsap.context(() => {});
  const run = () => ctx.add(() => {
    root.querySelectorAll("[data-lines]:not([data-in])").forEach(heading => {
      heading.dataset.in = "1";
      const lines = heading.querySelectorAll(".LnIn");
      if (!lines.length) return;
      gsap.from(lines, { yPercent: 118, rotateX: -55, opacity: 0, duration: 1.05, ease: "power4.out", stagger: .09, scrollTrigger: { trigger: heading, start: "top 92%", once: true } });
    });
    if (bigScreen()) root.querySelectorAll("[data-parallax]:not([data-in])").forEach(frame => {
      frame.dataset.in = "1";
      const img = frame.querySelector("img, video");
      if (img) gsap.fromTo(img, { yPercent: -7, scale: 1.14 }, { yPercent: 7, scale: 1.14, ease: "none", scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: true } });
    });
  });
  run();
  let timer = 0;
  const seen = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => { run(); ScrollTrigger.refresh(); }, 120); });
  seen.observe(root, { childList: true, subtree: true });
  return () => { seen.disconnect(); clearTimeout(timer); ctx.revert(); root.querySelectorAll("[data-in]").forEach(el => delete el.dataset.in); };
}
