'use strict';
// Botón flotante de los capítulos: dice en qué parte se está y abre el índice y el tamaño de letra (guardado solo en el dispositivo).
const Lectura = (() => {
  const TAMANOS = ['0.7', '0.8', '0.9', '1', '1.12', '1.25', '1.4'];
  let puesto = '1';
  try { const t = localStorage.getItem('letra'); if (TAMANOS.includes(t)) puesto = t; } catch {}
  const aplicar = t => { puesto = t; document.documentElement.style.setProperty('--zoom', t); };
  aplicar(puesto);
  let alMover = null;
  addEventListener('scroll', () => alMover?.(), {passive: true});

  // «A−» y «A+», con el tamaño en medio. Vale para los capítulos y para «Palabra por palabra».
  function control(envolver = f => f()) {
    const cuanto = el('output'), boton = (d, textContent, ariaLabel) => el('button', {type: 'button', textContent, ariaLabel, onclick: () => {
      const t = TAMANOS[TAMANOS.indexOf(puesto) + d];
      if (!t) return;
      envolver(() => aplicar(t));
      try { localStorage.setItem('letra', t); } catch {}
      poner();
    }});
    const menos = boton(-1, 'A−', 'Letra más pequeña'), mas = boton(1, 'A+', 'Letra más grande');
    const poner = () => {
      const i = TAMANOS.indexOf(puesto);
      cuanto.textContent = `${Math.round(TAMANOS[i] * 100)} %`;
      menos.disabled = !i;
      mas.disabled = i === TAMANOS.length - 1;
    };
    poner();
    return el('div', {className: 'util letra', role: 'group', ariaLabel: 'Tamaño de letra'}, el('span', {textContent: 'Letra'}), menos, cuanto, mas);
  }

  function hoja(partes, actual, art) {
    const ir = d => { h.close(); d.scrollIntoView(); };
    // Al cambiar la letra todo se mueve: se vuelve a la parte que se estaba leyendo.
    const letras = control(cambiar => {
      const y = actual?.getBoundingClientRect().top, alto = actual?.parentNode.offsetHeight;
      cambiar();
      if (actual) scrollBy(0, actual.getBoundingClientRect().top - y * actual.parentNode.offsetHeight / alto);
    });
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
  return {montar, control};
})();
