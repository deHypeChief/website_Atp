import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

export { gsap, ScrollTrigger };

// The same motion as the ATP ROYALE shop (shop/src/lib/motion.js), for the public pages.

export const reducedMotion = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
/** Scroll-linked (scrubbed) effects are kept to large screens with a mouse, so phones stay smooth. */
export const bigScreen = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(min-width: 961px) and (pointer: fine)").matches);

let lenis = null;
let tick = null;
/** Smooth wheel scrolling, driven by GSAP's clock so scroll effects stay in step. */
export function startSmoothScroll() {
  if (lenis || reducedMotion() || !bigScreen()) return lenis;
  // Each frame closes 10% of the distance to the target: close to the hand, never floaty.
  lenis = new Lenis({ lerp: 0.1, smoothWheel: true, wheelMultiplier: 1 });
  lenis.on("scroll", ScrollTrigger.update);
  tick = time => lenis?.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  return lenis;
}
/** The dashboard and coach portal scroll natively, so smooth scrolling stops there. */
export function stopSmoothScroll() {
  if (!lenis) return;
  gsap.ticker.remove(tick);
  lenis.destroy();
  lenis = null;
  tick = null;
}
export function jumpToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo(0, 0);
}

/**
 * Decorative animations that repaint every frame (the metal heading, the shimmer) pause
 * while the page is scrolling and while they're off screen, so scrolling gets the frame.
 */
export function quietWhileScrolling() {
  if (typeof window === "undefined") return () => {};
  const html = document.documentElement;
  let timer = 0;
  const onScroll = () => {
    if (!timer) html.classList.add("is-scrolling");
    clearTimeout(timer);
    timer = setTimeout(() => { html.classList.remove("is-scrolling"); timer = 0; }, 160);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  return () => { window.removeEventListener("scroll", onScroll); clearTimeout(timer); html.classList.remove("is-scrolling"); };
}

/**
 * Entrance effects, scoped to `root`:
 *   [data-lines]    heading lines rise out of a mask
 *   [data-rise]     fades up
 *   [data-deal]     children deal in from depth, one after another
 *   [data-parallax] a photo drifts inside its frame while scrolling (large screens)
 * Pages fill in as their data arrives, so anything that appears later is picked up too.
 */
export function revealIn(root) {
  if (!root || reducedMotion()) return () => {};
  const ctx = gsap.context(() => {});
  const run = () => ctx.add(() => {
    root.querySelectorAll("[data-lines]:not([data-in])").forEach(heading => {
      heading.dataset.in = "1";
      const lines = heading.querySelectorAll(".LnIn");
      if (lines.length) gsap.from(lines, { yPercent: 118, rotateX: -55, opacity: 0, duration: 1.05, ease: "power4.out", stagger: .09, scrollTrigger: { trigger: heading, start: "top 92%", once: true } });
    });
    root.querySelectorAll("[data-rise]:not([data-in])").forEach(el => {
      el.dataset.in = "1";
      gsap.from(el, { y: 34, opacity: 0, duration: .9, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 92%", once: true } });
    });
    root.querySelectorAll("[data-deal]:not([data-in])").forEach(group => {
      const kids = [...group.children];
      if (!kids.length) return;
      group.dataset.in = "1";
      gsap.from(kids, bigScreen()
        ? { opacity: 0, y: 70, rotateY: -18, z: -160, transformPerspective: 1400, transformOrigin: "0% 50%", duration: 1.05, ease: "power3.out", stagger: .08, scrollTrigger: { trigger: group, start: "top 88%", once: true } }
        : { opacity: 0, y: 40, duration: .8, ease: "power3.out", stagger: .06, scrollTrigger: { trigger: group, start: "top 92%", once: true } });
    });
    if (bigScreen()) root.querySelectorAll("[data-parallax]:not([data-in])").forEach(frame => {
      frame.dataset.in = "1";
      const img = frame.querySelector("img, video");
      if (img) gsap.fromTo(img, { yPercent: -7, scale: 1.14 }, { yPercent: 7, scale: 1.14, ease: "none", scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: true } });
    });
  });
  run();
  let timer = 0;
  const seen = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => { run(); ScrollTrigger.refresh(); }, 140); });
  seen.observe(root, { childList: true, subtree: true });
  return () => { seen.disconnect(); clearTimeout(timer); ctx.revert(); root.querySelectorAll("[data-in]").forEach(el => delete el.dataset.in); };
}

/** Buttons lean towards the pointer and spring back (large screens only). */
export function magneticButtons() {
  if (reducedMotion() || !bigScreen()) return () => {};
  let active = null;
  const settle = el => gsap.to(el, { x: 0, y: 0, duration: .8, ease: "elastic.out(1,.5)", overwrite: "auto" });
  const move = event => {
    const btn = event.target.closest?.(".atpButton, .clubMagnet");
    if (btn !== active && active) settle(active);
    active = btn;
    if (!btn) return;
    const box = btn.getBoundingClientRect();
    gsap.to(btn, { x: (event.clientX - box.left - box.width / 2) * .22, y: (event.clientY - box.top - box.height / 2) * .32, duration: .4, ease: "power3.out", overwrite: "auto" });
  };
  const leave = () => { if (active) settle(active); active = null; };
  window.addEventListener("pointermove", move, { passive: true });
  document.addEventListener("pointerleave", leave);
  return () => { window.removeEventListener("pointermove", move); document.removeEventListener("pointerleave", leave); };
}

/** Photo cards tilt a little towards the pointer, and their sheen follows it (large screens only). */
export function tiltCards() {
  if (reducedMotion() || !bigScreen()) return () => {};
  let active = null;
  const reset = el => gsap.to(el, { rotateX: 0, rotateY: 0, duration: .7, ease: "power3.out", overwrite: "auto" });
  const move = event => {
    const box = event.target.closest?.(".clubCard");
    if (box !== active && active) reset(active);
    active = box;
    if (!box) return;
    const r = box.getBoundingClientRect();
    const x = (event.clientX - r.left) / r.width - .5;
    const y = (event.clientY - r.top) / r.height - .5;
    gsap.to(box, { rotateY: x * 9, rotateX: -y * 9, transformPerspective: 900, duration: .5, ease: "power3.out", overwrite: "auto" });
    box.style.setProperty("--mx", `${(x + .5) * 100}%`);
    box.style.setProperty("--my", `${(y + .5) * 100}%`);
  };
  window.addEventListener("pointermove", move, { passive: true });
  return () => window.removeEventListener("pointermove", move);
}

/** The thin green bar along the top that fills as you read down the page. */
export function readingProgress(bar) {
  if (!bar || reducedMotion()) return () => {};
  const tween = gsap.fromTo(bar, { scaleX: 0 }, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });
  return () => { tween.scrollTrigger?.kill(); tween.kill(); };
}
