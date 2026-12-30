// Reveal leggero per statico/PWA, senza librerie esterne.
let revealItems = document.querySelectorAll('.reveal');
window.__reveal=()=>{document.querySelectorAll('.reveal:not(.is-visible)').forEach(el=>{if(window.__io)window.__io.observe(el);else el.classList.add('is-visible');});};
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = window.__io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    }
  }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
  revealItems.forEach((el) => io.observe(el));
} else {
  revealItems.forEach((el) => el.classList.add('is-visible'));
}
// Parallasse leggero: aggiorna --scroll solo su elementi .parallax, con rAF.
const parallaxItems = document.querySelectorAll('.parallax');
if (parallaxItems.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
