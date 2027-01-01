'use strict';
// Animaciones pequeñas. Ninguna se usa si el dispositivo pide reducir el movimiento, y sin este archivo la página se ve igual, quieta.
const Animar = (() => {
  const quieto = matchMedia('(prefers-reduced-motion:reduce)');
  const hayIO = 'IntersectionObserver' in self;
  const ojo = hayIO && new IntersectionObserver(es => {
    let n = 0;
    for (const e of es) if (e.isIntersecting) {
      ojo.unobserve(e.target);
      e.target.style.transitionDelay = `${n++ * 70}ms`;
      e.target.classList.remove('por-ver');
      e.target.classList.add('ya-visto');
      setTimeout(() => { e.target.style.transitionDelay = ''; }, 900);
    }
  }, {rootMargin: '0px 0px -6% 0px'});

  // Lo que está más abajo aparece al llegar a ello.
  function alBajar(raiz, sel) {
    if (!hayIO || quieto.matches) return;
    ojo.disconnect();
    raiz.querySelectorAll(sel).forEach(x => { if (x.getBoundingClientRect().top > innerHeight) { x.classList.add('por-ver'); ojo.observe(x); } });
  }

  // El modo claro u oscuro se abre en círculo desde su botón.
  function tema(boton) {
    if (!document.startViewTransition || quieto.matches) return cambiarTema();
    const c = boton.getBoundingClientRect(), x = c.left + c.width / 2, y = c.top + c.height / 2, r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    document.startViewTransition(cambiarTema).ready.then(() =>
      document.documentElement.animate({clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`]}, {duration: 450, easing: 'ease-out', pseudoElement: '::view-transition-new(root)'})).catch(() => {});
  }

  // Un latido al marcar favorito, leído o un día de un plan.
  addEventListener('click', e => {
    const b = e.target.closest?.('.favorito,.leido');
    if (b && !quieto.matches && b.getAttribute('aria-pressed') === 'true') b.animate({scale: [1, 1.12, .97, 1]}, {duration: 380, easing: 'ease-out'});
  });
  return {alBajar, tema};
})();
