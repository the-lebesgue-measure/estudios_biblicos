'use strict';
// Botón flotante de los capítulos: dice en qué parte se está y abre el índice y el tamaño de letra (guardado solo en el dispositivo).
const Lectura = (() => {
  const TAMANOS = [['1', 'normal'], ['1.12', 'grande'], ['1.25', 'muy grande']];
  const guardado = () => { try { const t = localStorage.getItem('letra'); return TAMANOS.some(x => x[0] === t) ? t : '1'; } catch { return '1'; } };
  const aplicar = t => document.documentElement.style.setProperty('--zoom', t);
  aplicar(guardado());
  let alMover = null;
  addEventListener('scroll', () => alMover?.(), {passive: true});

  function hoja(partes, actual, art) {
    const ir = d => { h.close(); d.scrollIntoView(); };
    const letras = el('div', {className: 'util letra', role: 'group', ariaLabel: 'Tamaño de letra'}, el('span', {textContent: 'Letra'}), ...TAMANOS.map(([t, nombre], i) => {
      const b = el('button', {type: 'button', textContent: 'A', ariaLabel: 'Letra ' + nombre, style: `font-size:${15 + i * 4}px`, onclick: () => {
        // Al cambiar la letra todo se mueve: se vuelve a la parte que se estaba leyendo.
        const y = actual?.getBoundingClientRect().top, alto = actual?.parentNode.offsetHeight;
        aplicar(t);
        try { localStorage.setItem('letra', t); } catch {}
        if (actual) scrollBy(0, actual.getBoundingClientRect().top - y * actual.parentNode.offsetHeight / alto);
        letras.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
      }});
      b.setAttribute('aria-pressed', t === guardado());
      return b;
    }));
    const lista = el('ol', {}, ...partes.map(([d, t]) => {
      const b = el('button', {type: 'button', textContent: t, onclick: () => ir(d)});
      if (d === actual) b.setAttribute('aria-current', 'true');
      return el('li', {}, b);
    }));
    const h = el('dialog', {className: 'hoja', ariaLabel: 'Partes del capítulo'}, el('div', {className: 'asa'}, letras, el('button', {type: 'button', className: 'x', textContent: '×', ariaLabel: 'Cerrar', onclick: () => h.close()})),
      lista, el('button', {type: 'button', className: 'arriba', textContent: '↑ Principio del capítulo', onclick: () => { h.close(); scrollTo(0, 0); }}));
    h.onclick = e => { if (e.target === h) h.close(); };
    h.onclose = () => h.remove();
    art.after(h);
    h.showModal();
    lista.querySelector('[aria-current]')?.scrollIntoView({block: 'center'});
  }

  function montar(art) {
    alMover = null;
    const partes = [...art.querySelectorAll('h2[id]')].map(d => [d, d.textContent.replace(/\s*\(versículos?[^)]*\)\s*$/, '')]);
    if (partes.length < 3) return;
    const rotulo = el('span'), boton = el('button', {type: 'button', className: 'donde', onclick: () => hoja(partes, actual, art)}, rotulo);
    boton.setAttribute('aria-haspopup', 'dialog');
    let actual = null, antes = scrollY, bajado = 0, espera = 0;
    const mirar = () => {
      espera = 0;
      if (!boton.isConnected) { alMover = null; return; }
      let p = null;
      for (const x of partes) { if (x[0].getBoundingClientRect().top > 140) break; p = x; }
      if ((p && p[0]) !== actual) { actual = p && p[0]; rotulo.textContent = p ? p[1] : ''; boton.setAttribute('aria-label', `Partes del capítulo. Ahora: ${rotulo.textContent}`); }
      // Se aparta al ir leyendo hacia abajo y vuelve al subir un poco o al saltar a otra parte.
      const d = scrollY - antes;
      antes = scrollY;
      bajado = d < -3 || d > innerHeight ? 0 : bajado + Math.max(0, d);
      boton.classList.toggle('fuera', !p || bajado > 500);
      boton.inert = boton.classList.contains('fuera');
    };
    alMover = () => { espera ||= requestAnimationFrame(mirar); };
    boton.classList.add('fuera');
    art.after(boton);
    mirar();
  }
  return {montar};
})();
