'use strict';
// Traducción palabra por palabra de Anthonny: pronunciación, original y traducción literal, con la Reina-Valera 1909 encima.
// Los datos salen de sus PDF (analisis/herramientas/palabra/). Direcciones: #palabra, #palabra-rut, #palabra-rut-1 y #palabra-rut-1-16.
const Palabra = (() => {
  const CAPAS = [['pr', 'Pronunciación'], ['or', 'Original'], ['li', 'Literal'], ['es', 'Reina-Valera']], GUARDA = 'palabra-sin';
  let lista = null;
  const traerLista = async () => lista ||= JSON.parse(await leer('palabra/indice'));
  const grupoDe = id => indice.find(g => g.libros.some(l => l.id === id));
  const hebreo = id => grupoDe(id)?.titulo === 'Antiguo Testamento';
  const nombre = id => libros().find(l => l.id === id)?.nombre || id;
  const idioma = t => /[\u0590-\u05ff]/.test(t) ? 'he' : 'el';
  const original = t => el('span', {className: 'orig', lang: idioma(t), dir: idioma(t) === 'he' ? 'rtl' : 'ltr', textContent: t});
  const creditos = he => el('p', {className: 'menor'}, 'Traducción literal y pronunciación: Anthonny Flores Rojas. Español: Reina-Valera 1909 con ortografía actualizada. ',
    ...(he ? ['Hebreo y arameo: Códice de Leningrado, de ', el('a', {href: 'https://github.com/openscriptures/morphhb', textContent: 'Open Scriptures Hebrew Bible'})]
      : ['Griego: ', el('a', {href: 'https://github.com/LogosBible/SBLGNT', textContent: 'SBLGNT'}), ', © 2010 Society of Biblical Literature y Logos Bible Software']), ' (CC BY 4.0).');

  const ocultas = () => { try { return new Set((localStorage.getItem(GUARDA) || '').split(' ').filter(Boolean)); } catch { return new Set(); } };
  function capas() {
    const sin = ocultas(), poner = () => CAPAS.forEach(([k]) => vista.classList.toggle('sin-' + k, sin.has(k)));
    poner();
    const g = el('div', {className: 'chips'}, ...CAPAS.map(([k, t]) => {
      const b = el('button', {type: 'button', textContent: t, onclick: () => {
        // Siempre queda algo a la vista.
        if (!sin.delete(k)) { if (sin.size === CAPAS.length - 1) return; sin.add(k); }
        b.setAttribute('aria-pressed', !sin.has(k));
        try { localStorage.setItem(GUARDA, [...sin].join(' ')); } catch {}
        poner();
      }});
      b.setAttribute('aria-pressed', !sin.has(k));
      return b;
    }));
    g.setAttribute('role', 'group');
    g.setAttribute('aria-label', 'Qué se muestra');
    return g;
  }

  function verIndice() {
    document.title = 'Palabra por palabra';
    const fila = l => el('li', {}, el('a', {href: '#palabra-' + l.id}, el('span', {className: 'nom', textContent: nombre(l.id)}), el('span', {className: 'num', textContent: l.caps.length})));
    const parte = t => el('section', {}, el('h2', {textContent: t}), el('ul', {className: 'libros'}, ...lista.filter(l => grupoDe(l.id)?.titulo === t).map(fila)));
    vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'Palabra por palabra'}),
      el('p', {className: 'entrada', textContent: 'El Antiguo y el Nuevo Testamento con cada palabra en su idioma original, cómo se pronuncia y qué dice literalmente, junto a la Reina-Valera 1909.'}),
      parte('Antiguo Testamento'), creditos(true), parte('Nuevo Testamento'), creditos(false)));
  }

  function verLibro(l) {
    document.title = nombre(l.id) + ', palabra por palabra';
    vista.replaceChildren(el('div', {className: 'ancho'}, el('a', {href: '#palabra', className: 'volver', textContent: '← Palabra por palabra'}),
      el('div', {className: 'cab'}, el('h1', {textContent: nombre(l.id)}), original(l.original)),
      el('ul', {className: 'caps'}, ...l.caps.map((t, i) => el('li', {}, el('a', {href: `#palabra-${l.id}-${i + 1}`, textContent: /^Salmo \d/.test(t) ? t : `${i + 1}. ${t}`}))))));
  }

  const pal = ([o, p, t]) => el('span', {className: 'pal'}, el('span', {className: 'pr', textContent: p}), original(o), el('span', {className: 'li', textContent: t}));
  async function verCap(l, n, vers) {
    const mio = turno, he = hebreo(l.id), aqui = `palabra-${l.id}-${n}`, titulo = `${nombre(l.id)} ${n}`.replace('Salmos', 'Salmo');
    document.title = titulo + ', palabra por palabra';
    const v = JSON.parse(await leer(`palabra/${l.id}-${n}`));
    if (mio !== turno) return;
    vista.className = 'palabra leyendo';
    const ir = (k, t) => l.caps[k - 1] ? el('a', {href: `#palabra-${l.id}-${k}`, textContent: t}) : el('span');
    const pasos = () => el('nav', {className: 'pasos ui'}, ir(n - 1, `← ${n - 1}`), el('a', {href: '#palabra-' + l.id, textContent: 'Capítulos'}), ir(n + 1, `${n + 1} →`));
    const estudio = libros().find(x => x.id === l.id)?.caps.find(c => c[0] === n);
    vista.replaceChildren(pasos(), el('div', {className: 'cab'}, el('h1', {textContent: titulo}), el('p', {textContent: l.caps[n - 1].replace(/^Salmo \d+\. /, '')})), capas(),
      ...v.map(x => x[0] === 's' ? el('h2', {className: 'secc', textContent: x[1]}) :
        el('section', {className: 'ver', id: 'pp' + x[0]}, el('p', {}, el('b', {}, el('a', {href: `#${aqui}-${x[0]}`, textContent: x[0]})), el('span', {textContent: x[1]})),
          x[2].length ? el('div', {className: 'pals' + (he ? ' he' : '')}, ...x[2].map(pal)) : el('p', {className: 'falta', textContent: `Este versículo no está en el texto ${he ? 'hebreo' : 'griego'} que se usa aquí.`}))),
      pasos(), estudio ? el('p', {}, el('a', {className: 'boton', href: `#${l.id}-${n}`, textContent: 'Leer el estudio de ' + titulo})) : '', creditos(he));
    if (vers) document.getElementById('pp' + vers)?.scrollIntoView();
  }

  async function ver(sub) {
    const mio = turno, [, id, n, vers] = /^([a-z0-9_]+)(?:-(\d+))?(?:-(\d+))?$/.exec(sub || '') || [];
    vista.className = 'palabra';
    vista.replaceChildren(el('p', {className: 'espera', textContent: 'Abriendo…'}));
    try {
      await traerLista();
      if (mio !== turno) return;
      const l = lista.find(x => x.id === id);
      if (!l) verIndice(); else if (l.caps[n - 1]) await verCap(l, +n, vers); else verLibro(l);
    } catch (e) {
      if (mio !== turno) return;
      console.error(e);
      vista.replaceChildren(el('div', {className: 'ancho'}, el('p', {textContent: navigator.onLine ? 'No se pudo abrir. Revisa la conexión y recarga la página.' : 'No hay internet y esto no está guardado en el dispositivo.'}),
        el('button', {type: 'button', textContent: 'Reintentar', onclick: () => ver(sub)})));
    }
  }
  return {ver};
})();
