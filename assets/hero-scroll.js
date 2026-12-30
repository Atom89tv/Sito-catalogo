// Reveal leggero: usa scroll-driven animations native quando supportate,
// altrimenti fallback IntersectionObserver senza librerie esterne.
const supportsViewTimeline = typeof CSS !== 'undefined'
  && CSS.supports
  && CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
const allowMotion = matchMedia('(prefers-reduced-motion: no-preference)').matches;

window.__reveal = () => {
  if (!window.__io) return;
  document.querySelectorAll('.reveal:not(.is-visible)').forEach((el) => window.__io.observe(el));
};

if (!supportsViewTimeline && allowMotion && 'IntersectionObserver' in window) {
  document.documentElement.classList.add('js-reveal');
  const io = window.__io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.14, rootMargin: '0px 0px -6% 0px' });
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
}

// Parallasse leggero: aggiorna --scroll solo su elementi .parallax, con rAF.
const parallaxItems = document.querySelectorAll('.parallax');
if (parallaxItems.length && allowMotion) {
  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y = Math.min(scrollY * 0.08, 72);
      parallaxItems.forEach((el) => el.style.setProperty('--scroll', y.toFixed(1)));
      ticking = false;
    });
  }, { passive: true });
}
