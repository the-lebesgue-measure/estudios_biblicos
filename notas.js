'use strict';
// Subrayados, notas, versículos guardados, favoritos y capítulos leídos. Se guardan solo en este dispositivo.
// Cada marca recuerda su texto y el que va justo antes, para encontrar su sitio aunque el estudio cambie.
const Notas = (() => {
  const CLAVE = 'notas', COLORES = [['a', 'amarillo'], ['v', 'verde'], ['z', 'azul'], ['r', 'rosa']];
  const vacio = () => ({marcas: [], favoritos: {}, leidos: {}});
  const leer = () => { try { return {...vacio(), ...JSON.parse(localStorage.getItem(CLAVE))}; } catch { return vacio(); } };
  function cambiar(f) {
    const d = leer();
    f(d);
    try { localStorage.setItem(CLAVE, JSON.stringify(d)); navigator.storage?.persist?.(); return true; }
    catch (e) { console.error(e); avisar('No se pudo guardar. Revisa que el navegador permita guardar datos.'); return false; }
  }
  let art = null, aqui = '', titulo = '', pendiente = null, barra = null, irA = null;

  function avisar(t) {
    const a = el('div', {className: 'aviso-breve', textContent: t});
    a.setAttribute('role', 'status');
    document.body.append(a);
    setTimeout(() => a.remove(), 3200);
  }

  // ---------- Texto del capítulo y posiciones ----------
  const trozos = () => {
    const w = document.createTreeWalker(art, NodeFilter.SHOW_TEXT, {acceptNode: n => n.parentElement.closest('button,.sin') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
    const r = [];
    for (let p = 0, n; n = w.nextNode(); p += n.length) r.push([n, p]);
    return r;
  };
  const texto = () => trozos().map(x => x[0].data).join('');
  function posicion(r) {
    let s = -1, e = -1;
    for (const [n, p] of trozos()) {
      if (!r.intersectsNode(n)) continue;
      const a = n === r.startContainer ? r.startOffset : 0, b = n === r.endContainer ? r.endOffset : n.length;
      if (a >= b) continue;
      if (s < 0) s = p + a;
      e = p + b;
    }
    if (s < 0) return null;
    const t = texto();
    while (s < e && /\s/.test(t[s])) s++;
    while (e > s && /\s/.test(t[e - 1])) e--;
    return s < e ? [s, e] : null;
  }
  function pintar(s, e, clase, id) {
    for (const [n, p] of trozos()) {
      const a = Math.max(0, s - p), b = Math.min(n.length, e - p);
      if (a >= b || !n.data.slice(a, b).trim()) continue;
      let t = a ? n.splitText(a) : n;
      if (b - a < t.length) t.splitText(b - a);
      const m = el('mark', {className: clase});
      if (id) m.dataset.i = id;
      t.replaceWith(m);
      m.append(t);
    }
  }
  function despintar(q) {
    art?.querySelectorAll(q).forEach(m => { const p = m.parentNode; m.replaceWith(...m.childNodes); p.normalize(); });
  }
  function situar(m, t) {
    let mejor = -1, peor = Infinity;
    for (let i = t.indexOf(m.t); i >= 0; i = t.indexOf(m.t, i + 1)) {
      const d = Math.abs(i - m.p) + (t.slice(Math.max(0, i - m.a.length), i) === m.a ? 0 : 1e6);
      if (d < peor) { peor = d; mejor = i; }
    }
    return mejor;
  }
  const clase = m => 'm-' + m.k + (m.n ? ' con-nota' : '');

  function referencia(s) {
    // Dentro del texto bíblico, el número de versículo que va antes.
    for (const [n, p] of trozos()) {
      if (s < p || s >= p + n.length) continue;
      const rv = n.parentElement.closest('.rv');
      if (!rv) break;
      const antes = [...rv.querySelectorAll('sup')].filter(x => x.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING).pop();
      return antes ? `${titulo}:${antes.textContent.trim()}` : titulo;
    }
    return titulo;
  }

  // ---------- Barra de herramientas ----------
  function cerrar() {
    despintar('.m-p');
    barra?.remove();
    barra = pendiente = null;
  }
  function guardar(k, n) {
    const {s, e, id} = pendiente, t = texto(), m = id ? leer().marcas.find(x => x.i === id) : null;
    const nueva = m ? {...m, k: k || m.k, n: n ?? m.n}
      : {i: crypto.randomUUID(), c: aqui, t: t.slice(s, e), a: t.slice(Math.max(0, s - 30), s), p: s, k: k || 'a', n: n || '', r: pendiente.ref, d: Date.now()};
    cerrar();
    getSelection().removeAllRanges();
    if (!cambiar(d => { d.marcas = d.marcas.filter(x => x.i !== nueva.i && !(x.c === nueva.c && x.p === nueva.p && x.t === nueva.t)).concat(nueva); })) return;
    repintar();
    if (!m) avisar(nueva.k === 'g' ? 'Versículo guardado en Mis notas.' : nueva.n ? 'Nota guardada en Mis notas.' : 'Subrayado guardado en Mis notas.');
  }
  function borrar(id) {
    cambiar(d => { d.marcas = d.marcas.filter(x => x.i !== id); });
    despintar(`mark[data-i="${id}"]`);
  }
  function escribir() {
    const p = pendiente, m = p.id && leer().marcas.find(x => x.i === p.id);
    const caja = el('textarea', {id: 'nota', rows: 5, value: m?.n || ''});
    const d = el('dialog', {className: 'dialogo'}, el('form', {method: 'dialog'}, el('label', {htmlFor: 'nota', textContent: 'Nota sobre ' + p.ref}),
      el('blockquote', {textContent: p.texto.length > 160 ? p.texto.slice(0, 160) + '…' : p.texto}), caja,
      el('div', {className: 'util'}, el('button', {value: 'si', className: 'fuerte', textContent: 'Guardar'}), el('button', {value: 'no', textContent: 'Cancelar'}))));
    d.onclose = () => { d.remove(); if (d.returnValue === 'si') { pendiente = p; guardar(null, caja.value.trim()); } else cerrar(); };
    document.body.append(d);
    d.showModal();
    caja.focus();
  }
  function mostrar() {
    barra?.remove();
    const m = pendiente.id && leer().marcas.find(x => x.i === pendiente.id);
    const b = (t, f, mas = {}) => el('button', {type: 'button', textContent: t, onclick: f, ...mas});
    const colores = COLORES.map(([k, n]) => {
      const x = b('', () => guardar(k), {className: 'color m-' + k, title: 'Subrayar en ' + n, ariaLabel: 'Subrayar en ' + n});
      if (m?.k === k) x.setAttribute('aria-pressed', 'true');
      return x;
    });
    barra = el('div', {className: 'barra-notas'}, el('div', {className: 'que'}, el('b', {textContent: pendiente.ref}), m?.n ? el('p', {textContent: m.n}) : '', b('×', () => { getSelection().removeAllRanges(); cerrar(); }, {className: 'x', ariaLabel: 'Cerrar'})),
      el('div', {className: 'util'}, ...colores,
        !m && pendiente.verso ? b('Guardar', () => guardar('g')) : '',
        b(m?.n ? 'Editar nota' : 'Nota', escribir),
        b('Copiar', async () => { const t = `${pendiente.texto} (${pendiente.ref})`; try { await navigator.clipboard.writeText(t); avisar('Copiado.'); } catch { avisar('No se pudo copiar.'); } }),
        m ? b('Borrar', () => { const id = pendiente.id; cerrar(); borrar(id); }) : ''));
    barra.setAttribute('role', 'toolbar');
    barra.setAttribute('aria-label', 'Subrayar y anotar');
    // Al tocar la barra no se pierde la selección.
    barra.onpointerdown = e => { if (e.target.closest('button')) e.preventDefault(); };
    document.body.append(barra);
  }

  let espera = 0;
  document.addEventListener('selectionchange', () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      if (!art?.isConnected || document.querySelector('dialog[open]')) return;
      const s = getSelection(), r = s.rangeCount && !s.isCollapsed ? s.getRangeAt(0) : null;
      if (!r || !art.contains(r.commonAncestorContainer)) { if (pendiente?.seleccion) cerrar(); return; }
      const p = posicion(r);
      if (!p || (pendiente?.seleccion && pendiente.s === p[0] && pendiente.e === p[1])) return;
      despintar('.m-p');
      const ref = referencia(p[0]);
      pendiente = {s: p[0], e: p[1], texto: texto().slice(...p), ref, verso: ref !== titulo, seleccion: true};
      mostrar();
    }, 220);
  });

  function rango(sup) {
    const rv = sup.closest('.rv'), todos = [...rv.querySelectorAll('sup')], sig = todos[todos.indexOf(sup) + 1], r = document.createRange();
    r.setStartAfter(sup);
    sig ? r.setEndBefore(sig) : r.setEndAfter(rv.lastChild);
    return posicion(r);
  }
  const verso = n => { const sup = n && [...art.querySelectorAll('.rv sup')].find(x => x.textContent.trim() === n); return sup ? rango(sup) : null; };

  function tocar(ev) {
    if (!getSelection().isCollapsed) return;
    const sup = ev.target.closest('.rv sup'), marca = ev.target.closest('mark[data-i]');
    if (sup) {
      cerrar();
      const p = rango(sup);
      if (!p) return;
      const ref = `${titulo}:${sup.textContent.trim()}`, ya = leer().marcas.find(m => m.c === aqui && m.r === ref && m.t === texto().slice(...p));
      pendiente = {s: p[0], e: p[1], texto: texto().slice(...p), ref, verso: true, id: ya?.i};
      if (!ya) pintar(...p, 'm-p');
      mostrar();
    } else if (marca && !ev.target.closest('a')) {
      const m = leer().marcas.find(x => x.i === marca.dataset.i);
      cerrar();
      if (!m) return;
      pendiente = {id: m.i, texto: m.t, ref: m.r};
      mostrar();
    } else if (pendiente && !pendiente.seleccion) cerrar();
  }

  function repintar() {
    despintar('mark[data-i]');
    const t = texto();
    for (const m of leer().marcas.filter(x => x.c === aqui)) {
      const i = situar(m, t);
      // Si el texto cambió, un versículo se encuentra por su número.
      const p = i >= 0 ? [i, i + m.t.length] : verso(/:(\d+)$/.exec(m.r)?.[1]);
      if (p) pintar(...p, clase(m), m.i);
    }
  }
  function montar(a, donde, t) {
    art = a; aqui = donde; titulo = t;
    a.addEventListener('click', tocar);
    a.querySelectorAll('.rv sup').forEach(s => { s.tabIndex = 0; s.setAttribute('role', 'button'); s.setAttribute('aria-label', `Versículo ${s.textContent.trim()}: guardar, subrayar o anotar`); s.onkeydown = e => { if (e.key === 'Enter') s.click(); }; });
    repintar();
    if (irA) {
      const m = a.querySelector(`mark[data-i="${irA}"]`);
      irA = null;
      const d = m?.closest('details');
      if (d) d.open = true;
      if (m) setTimeout(() => m.scrollIntoView({block: 'center'}), 60); else avisar('Ese texto ha cambiado en el estudio. Tu nota sigue en Mis notas.');
    }
  }

  // ---------- Favorito y leído ----------
  function interruptor(campo, donde, si, no, nombre) {
    const b = el('button', {type: 'button', className: nombre});
    const poner = () => { const x = !!leer()[campo][donde]; b.textContent = x ? si : no; b.setAttribute('aria-pressed', x); };
    b.onclick = () => { cambiar(d => { if (d[campo][donde]) delete d[campo][donde]; else d[campo][donde] = Date.now(); }); poner(); };
    poner();
    return b;
  }
  const favorito = d => interruptor('favoritos', d, '★ Favorito', '☆ Favorito', 'favorito');
  const leido = d => el('div', {className: 'fin'}, interruptor('leidos', d, '✓ Leído', 'Marcar como leído', 'leido'));

  // ---------- Mis notas ----------
  function exportar() {
    const a = el('a', {href: URL.createObjectURL(new Blob([JSON.stringify(leer())], {type: 'application/json'})), download: `mis-notas-${new Date().toLocaleDateString('sv')}.json`});
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  async function importar(f) {
    try {
      const x = JSON.parse(await f.text()), txt = v => typeof v === 'string', obj = o => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => /^[a-z0-9_]+-\d+$/.test(k) && +v));
      if (!Array.isArray(x.marcas)) throw new Error('formato');
      const buenas = x.marcas.filter(m => m && /^[\w-]+$/.test(m.i) && /^[a-z0-9_]+-\d+$/.test(m.c) && /^[avzrg]$/.test(m.k) && txt(m.t) && m.t && txt(m.a) && txt(m.n) && txt(m.r) && Number.isFinite(m.p) && Number.isFinite(m.d));
      if (cambiar(d => {
        const ids = new Set(d.marcas.map(m => m.i));
        d.marcas.push(...buenas.filter(m => !ids.has(m.i)));
        d.favoritos = {...obj(x.favoritos), ...d.favoritos}; d.leidos = {...obj(x.leidos), ...d.leidos};
      })) avisar('Notas añadidas.');
      ver();
    } catch (e) { console.error(e); avisar('Ese archivo no es una copia de Mis notas.'); }
  }
  let filtro = '';
  function ver() {
    document.title = 'Mis notas';
    vista.className = 'mias';
    const d = leer(), orden = new Map(libros().flatMap(l => l.caps.map(c => [`${l.id}-${c[0]}`, c[2]])).map(([k, t], i) => [k, [i, t]]));
    const total = orden.size, leidos = Object.keys(d.leidos).filter(k => orden.has(k)).length;
    const lista = el('div');
    const cada = {
      '': ['Todo', () => true], g: ['Versículos', m => m.k === 'g'], n: ['Notas', m => m.n], s: ['Subrayados', m => m.k !== 'g'],
    };
    const pintarLista = () => {
      const ms = d.marcas.filter(cada[filtro]?.[1] || (() => false)).sort((a, b) => (orden.get(a.c)?.[0] ?? 1e9) - (orden.get(b.c)?.[0] ?? 1e9) || a.p - b.p);
      const fav = Object.keys(d.favoritos).filter(k => orden.has(k)).sort((a, b) => orden.get(a)[0] - orden.get(b)[0]);
      const partes = [];
      if ((filtro === '' || filtro === 'f') && fav.length) partes.push(el('h2', {textContent: 'Capítulos favoritos'}), el('ul', {className: 'caps'}, ...fav.map(k => el('li', {}, el('a', {href: '#' + k, textContent: orden.get(k)[1]})))));
      if (ms.length) partes.push(el('h2', {textContent: filtro ? cada[filtro][0] : 'Versículos, notas y subrayados'}), ...ms.map(m => {
        const caja = el('article', {className: 'mia'}, el('a', {className: 'ref', href: '#' + m.c, textContent: m.r, onclick: () => { irA = m.i; }}), el('p', {}, el('mark', {className: 'm-' + m.k, textContent: m.t})),
          m.n ? el('p', {className: 'nota', textContent: m.n}) : '',
          el('button', {type: 'button', textContent: 'Borrar', ariaLabel: 'Borrar la marca de ' + m.r, onclick: () => {
            borrar(m.i); d.marcas = d.marcas.filter(x => x.i !== m.i);
            caja.replaceChildren(el('p', {textContent: 'Borrado.'}), el('button', {type: 'button', textContent: 'Deshacer', onclick: () => { cambiar(x => { x.marcas.push(m); }); d.marcas.push(m); pintarLista(); }}));
          }}));
        return caja;
      }));
      if (!partes.length) partes.push(el('div', {className: 'vacio'}, el('p', {textContent: filtro || d.marcas.length + fav.length ? 'Todavía no hay nada aquí.' : 'Todavía no has guardado nada.'}), el('ul', {},
        el('li', {textContent: 'Toca el número de un versículo para guardarlo, subrayarlo o ponerle una nota.'}),
        el('li', {textContent: 'En el resto del estudio, mantén pulsado el texto y elige un color.'}),
        el('li', {textContent: 'Con la estrella de cada capítulo lo añades a favoritos.'}))));
      lista.replaceChildren(...partes);
    };
    const chips = el('div', {className: 'chips'}, ...[...Object.entries(cada).map(([k, [t]]) => [k, t]), ['f', 'Favoritos']].map(([k, t]) => {
      const b = el('button', {type: 'button', textContent: t, onclick: () => { filtro = k; chips.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); pintarLista(); }});
      b.setAttribute('aria-pressed', filtro === k);
      return b;
    }));
    const archivo = el('input', {type: 'file', accept: '.json,application/json', hidden: true, onchange: () => archivo.files[0] && importar(archivo.files[0])});
    pintarLista();
    vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'Mis notas'}),
      el('p', {className: 'entrada', textContent: leidos ? `Has leído ${leidos} de ${numerar(total)} capítulos.` : 'Aquí se juntan tus versículos, notas, subrayados y favoritos.'}),
      leidos ? el('progress', {max: total, value: leidos, ariaLabel: 'Capítulos leídos'}) : '', chips, lista,
      el('section', {className: 'copia'}, el('h2', {textContent: 'Copia de seguridad'}),
        el('p', {textContent: 'Tus notas se guardan solo en este dispositivo y se pierden si borras los datos del navegador. Descarga una copia para no perderlas o para llevarlas a otro.'}),
        el('div', {className: 'util'}, el('button', {type: 'button', textContent: 'Descargar copia', onclick: exportar}), el('button', {type: 'button', textContent: 'Añadir desde una copia', onclick: () => archivo.click()}), archivo))));
  }
  return {leer, montar, favorito, leido, ver, cerrar, avisar};
})();
