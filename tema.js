'use strict';
// Va en <head>, antes de pintar, para que no se vea un destello del otro modo.
// Sin elección guardada, sigue el modo del dispositivo.
{
  const raiz = document.documentElement, sistema = matchMedia('(prefers-color-scheme: dark)');
  let elegido = null;
  try { elegido = localStorage.getItem('tema'); } catch {}
  const poner = () => {
    const t = elegido === 'claro' || elegido === 'oscuro' ? elegido : sistema.matches ? 'oscuro' : 'claro';
    if (raiz.dataset.tema === t) return;
    raiz.dataset.tema = t;
    dispatchEvent(new CustomEvent('tema', {detail: t}));
  };
  poner();
  sistema.addEventListener('change', poner);
  addEventListener('storage', e => { if (e.key === 'tema') { elegido = e.newValue; poner(); } });
  self.cambiarTema = () => {
    elegido = raiz.dataset.tema === 'oscuro' ? 'claro' : 'oscuro';
    try { localStorage.setItem('tema', elegido); } catch {}
    poner();
  };
}
