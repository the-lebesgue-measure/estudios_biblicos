'use strict';
// Capítulos leídos. Se guardan solo en este dispositivo.
const Leidos = (() => {
  const CLAVE = 'leidos';
  const leer = () => {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || JSON.parse(localStorage.getItem('notas'))?.leidos || {}; } catch { return {}; }
  };
  function boton(donde) {
    const b = el('button', {type: 'button', className: 'leido'});
    const poner = () => { const x = !!leer()[donde]; b.textContent = x ? '✓ Leído' : 'Marcar como leído'; b.setAttribute('aria-pressed', x); };
    b.onclick = () => {
      const d = leer();
      if (d[donde]) delete d[donde]; else d[donde] = Date.now();
      try { localStorage.setItem(CLAVE, JSON.stringify(d)); } catch (e) { console.error(e); avisar('No se pudo guardar. Revisa que el navegador permita guardar datos.'); }
      poner();
    };
    poner();
    return el('div', {className: 'fin'}, b);
  }
  // Une los de una copia de seguridad con los que ya hay.
  function sumar(mas) {
    try { localStorage.setItem(CLAVE, JSON.stringify({...mas, ...leer()})); return true; } catch (e) { console.error(e); return false; }
  }
  return {leer, boton, sumar};
})();

function avisar(t) {
  document.querySelector('.aviso-breve')?.remove();
  const a = el('div', {className: 'aviso-breve', textContent: t});
  a.setAttribute('role', 'status');
  document.body.append(a);
  setTimeout(() => a.remove(), 3200);
}
