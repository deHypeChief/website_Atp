import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

gsap.registerPlugin(ScrollTrigger)

export { gsap, ScrollTrigger }

export const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
/** Scroll-linked (scrubbed) effects are kept to large screens with a mouse, so phones stay smooth. */
export const bigScreen = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 961px) and (pointer: fine)').matches)

let lenis = null
/** Smooth wheel scrolling, driven by GSAP's clock so scroll effects stay in step. */
export function startSmoothScroll() {
  if (lenis || reducedMotion() || !bigScreen()) return lenis
  lenis = new Lenis({ duration: 1.15, smoothWheel: true })
  lenis.on('scroll', ScrollTrigger.update)
  gsap.ticker.add(time => lenis?.raf(time * 1000))
  gsap.ticker.lagSmoothing(0)
  return lenis
}

/** Glide to an element on the page (used for links like /#story). */
export function scrollToTarget(el) {
  if (!el) return
  // A pinned section is shown at the end of its pin, where everything has settled.
  const pinned = ScrollTrigger.getAll().find(st => st.trigger === el && st.pin)
  if (pinned) { if (lenis) lenis.scrollTo(pinned.end, { duration: 1.2 }); else window.scrollTo({ top: pinned.end, behavior: 'smooth' }); return }
  if (lenis) lenis.scrollTo(el, { offset: -72, duration: 1.2 })
  else el.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' })
}

export function jumpToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true })
  else window.scrollTo(0, 0)
}

/**
 * Entrance effects shared by every page, scoped to `root`:
 *  [data-lines]   heading lines rise out of a mask
 *  [data-rise]    fades up
 *  [data-deal]    children deal in from depth, one after another
 *  [data-parallax] an image drifts inside its frame while scrolling
 */
export function revealIn(root) {
  if (!root || reducedMotion()) return () => {}
  const ctx = gsap.context(() => {
    root.querySelectorAll('[data-lines]').forEach(heading => {
      gsap.from(heading.querySelectorAll('.LnIn'), { yPercent: 118, rotateX: -55, opacity: 0, duration: 1.05, ease: 'power4.out', stagger: .09, scrollTrigger: { trigger: heading, start: 'top 90%', once: true } })
    })
    root.querySelectorAll('[data-rise]').forEach(el => {
      gsap.from(el, { y: 34, opacity: 0, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 92%', once: true } })
    })
    root.querySelectorAll('[data-deal]').forEach(group => {
      const kids = [...group.children]
      if (!kids.length) return
      gsap.from(kids, bigScreen()
        ? { opacity: 0, y: 70, rotateY: -18, z: -160, transformPerspective: 1400, transformOrigin: '0% 50%', duration: 1.05, ease: 'power3.out', stagger: .08, scrollTrigger: { trigger: group, start: 'top 88%', once: true } }
        : { opacity: 0, y: 40, duration: .8, ease: 'power3.out', stagger: .06, scrollTrigger: { trigger: group, start: 'top 92%', once: true } })
    })
    if (bigScreen()) {
      root.querySelectorAll('[data-parallax]').forEach(img => {
        gsap.fromTo(img, { yPercent: -7, scale: 1.14 }, { yPercent: 7, scale: 1.14, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } })
      })
    }
  }, root)
  return () => ctx.revert()
}

/** Buttons lean towards the pointer and spring back (large screens only). */
export function magneticButtons() {
  if (reducedMotion() || !bigScreen()) return () => {}
  let active = null
  const move = event => {
    const btn = event.target.closest?.('.Btn, .Magnet')
    if (btn !== active && active) gsap.to(active, { x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.5)', overwrite: 'auto' })
    active = btn
    if (!btn) return
    const box = btn.getBoundingClientRect()
    gsap.to(btn, { x: (event.clientX - box.left - box.width / 2) * .22, y: (event.clientY - box.top - box.height / 2) * .32, duration: .4, ease: 'power3.out', overwrite: 'auto' })
  }
  const leave = () => { if (active) gsap.to(active, { x: 0, y: 0, duration: .8, ease: 'elastic.out(1,.5)', overwrite: 'auto' }); active = null }
  window.addEventListener('pointermove', move, { passive: true })
  document.addEventListener('pointerleave', leave)
  return () => { window.removeEventListener('pointermove', move); document.removeEventListener('pointerleave', leave) }
}

/** Product boxes tilt a little towards the pointer (large screens only). */
export function tiltCards() {
  if (reducedMotion() || !bigScreen()) return () => {}
  let active = null
  const reset = el => gsap.to(el, { rotateX: 0, rotateY: 0, duration: .7, ease: 'power3.out', overwrite: 'auto' })
  const move = event => {
    const box = event.target.closest?.('.CardBox')
    if (box !== active && active) reset(active)
    active = box
    if (!box) return
    const r = box.getBoundingClientRect()
    const x = (event.clientX - r.left) / r.width - .5
    const y = (event.clientY - r.top) / r.height - .5
    gsap.to(box, { rotateY: x * 9, rotateX: -y * 9, transformPerspective: 900, duration: .5, ease: 'power3.out', overwrite: 'auto' })
    box.style.setProperty('--mx', `${(x + .5) * 100}%`)
    box.style.setProperty('--my', `${(y + .5) * 100}%`)
  }
  window.addEventListener('pointermove', move, { passive: true })
  return () => window.removeEventListener('pointermove', move)
}

/** Product grids: cards slide back in whenever the filters change. */
export function reshuffle(grid) {
  if (!grid || reducedMotion()) return
  gsap.fromTo([...grid.children], { opacity: 0, y: 34, scale: .97 }, { opacity: 1, y: 0, scale: 1, duration: .6, ease: 'power3.out', stagger: .035, overwrite: true, clearProps: 'transform,opacity' })
}
