// Fichas de personajes. Todo el contenido está en datos/; aquí solo está la forma de mostrarlo.
const ERAS = [['origenes', 'Orígenes'], ['patriarcas', 'Patriarcas'], ['exodo', 'Éxodo y conquista'], ['jueces', 'Jueces'], ['reino', 'El reino'],
  ['profetas', 'Reyes y profetas'], ['destierro', 'Destierro y vuelta'], ['jesus', 'Tiempo de Jesús'], ['iglesia', 'Primeros cristianos']];
const SEGURO = { f: 'Firme', p: 'Probable', d: 'Discutido' };
const ARRIBA = /^(padre|madre|abuel|bisabuel|creado|t[ií][oa]\b|antepasad|suegr)/i;
const ABAJO = /^(hij|niet|bisniet|sobrin|nuera|como un hijo)/i;
const PAREJA = /^pareja/i, HERMANOS = /^herman/i;
const estado = { era: '', busca: '', alto: 0 }; // se conserva al abrir una ficha y volver

const limpio = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function h(tipo, clase, ...hijos) {
  const e = document.createElement(tipo);
  if (clase) e.className = clase.trim().split(/\s+/).map(c => 'per-' + c).join(' '); // prefijo propio: la página tiene clases con los mismos nombres
  for (const x of hijos) if (x != null && x !== '') e.append(x);
  return e;
}
function a(href, clase, ...hijos) { const e = h('a', clase, ...hijos); e.href = href; return e; }

export async function montar(raiz, ctx) {
  let vivo = true;
  const ojo = new IntersectionObserver(es => {
    for (const e of es) if (e.isIntersecting) { ojo.unobserve(e.target); poner(e.target); }
  }, { root: raiz, rootMargin: '500px' });
  async function poner(img) {
    try { const u = await ctx.imagen(img.dataset.f); if (vivo) { img.onload = () => img.classList.add('per-lista'); img.src = u; } } catch { img.remove(); }
  }
  function dibujo(f, alt, ya) {
    const i = h('img'); i.alt = alt; i.dataset.f = f; i.decoding = 'async';
    ya ? poner(i) : ojo.observe(i);
    return i;
  }
  const figura = (x, ya) => h('div', 'dib' + (x[4] ? '' : ' letra'), x[4] ? dibujo(x[4], '', ya) : x[1][0]);

  const indice = await ctx.leerJSON('indice.json');
  if (!vivo) return () => {};
  const NOM = indice.nombres, L = indice.fichas, POS = new Map(L.map((x, i) => [x[0], i]));
  const quitar = [];
  const fin = () => { vivo = false; ojo.disconnect(); for (const f of quitar) f(); };

  if (POS.has(ctx.sub)) {
    const todo = await ctx.leerJSON('fichas.json');
    if (vivo) ficha(todo, POS.get(ctx.sub));
  } else lista();
  return fin;

  // ---------- portada con todas las fichas
  function lista() {
    const caja = h('div', 'todo');
    const cab = h('header', 'cab', h('h1', '', 'Personajes'), h('p', 'guia', `${L.length} vidas con su familia, sus capítulos y lo que se sabe de cada una fuera de la Biblia.`));
    const busca = h('input', 'busca');
    busca.type = 'search'; busca.placeholder = 'Buscar un nombre'; busca.value = estado.busca; busca.setAttribute('aria-label', 'Buscar un personaje');
    const chips = h('div', 'chips'); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Época');
    for (const [id, n] of [['', 'Todas las épocas'], ...ERAS]) {
      const b = h('button', '', n); b.type = 'button'; b.dataset.e = id;
      b.onclick = () => { estado.era = id; pintar(); };
      chips.append(b);
    }
    const res = h('div', 'res'); const nada = h('p', 'nada', 'No hay ninguna ficha con ese nombre.'); nada.setAttribute('role', 'status');
    const grupos = ERAS.map(([id, n]) => {
      const reja = h('div', 'reja');
      const g = h('section', 'grupo', h('h2', '', n), reja);
      for (const x of L) if (x[3] === id) {
        const t = a('#personajes-' + x[0], 'carta', figura(x), h('strong', '', x[1]), h('span', '', x[2]));
        t.dataset.b = limpio(x[1] + ' ' + x[2]); reja.append(t);
      }
      res.append(g); return [id, g];
    });
    function pintar() {
      const q = limpio(estado.busca.trim()); let hay = 0;
      for (const [id, g] of grupos) {
        let n = 0;
        for (const t of g.lastChild.children) { const si = (!estado.era || estado.era === id) && (!q || t.dataset.b.includes(q)); t.hidden = !si; n += si; }
        g.hidden = !n; hay += n;
      }
      nada.hidden = hay > 0;
      for (const b of chips.children) b.setAttribute('aria-pressed', b.dataset.e === estado.era);
    }
    busca.oninput = () => { estado.busca = busca.value; pintar(); };
    caja.append(cab, busca, chips, res, nada); raiz.replaceChildren(caja); pintar();
    raiz.scrollTop = estado.alto;
    const s = () => { estado.alto = raiz.scrollTop; };
    raiz.addEventListener('scroll', s, { passive: true }); quitar.push(() => raiz.removeEventListener('scroll', s));
  }

  // ---------- una ficha
  function ficha(D, pos) {
    const x = L[pos], F = D.fichas[x[0]];
    const sello = c => h('span', 'sello s-' + c, SEGURO[c]);
    const cap = (b, c) => `${NOM[b] || b} ${c}`;
    const enlazar = (b, c, texto, clase) => { const u = ctx.enlace(b, c); return u ? a(u, clase, texto) : h('span', clase, texto); };
    function citas(cs) {
      if (!cs.length) return null;
      const p = h('span', 'citas');
      for (const [b, c, v, z] of cs) p.append(enlazar(b, c, cap(b, c) + (v ? ':' + v + (z > v ? '-' + z : '') : ''), 'cita'));
      return p;
    }
    function fuentes(fs) {
      if (!fs || !fs.length) return null;
      const p = h('span', 'fuentes');
      for (const f of fs) {
        if (f.b) { p.append(enlazar(f.b, f.c, 'Estudio de ' + cap(f.b, f.c), 'cita')); continue; }
        const [t, s, u] = D.fuentes[f]; const e = a(u, 'cita', `${s}: ${t}`); e.target = '_blank'; e.rel = 'noopener noreferrer'; p.append(e);
      }
      return p;
    }
    const sec = (t, clase, ...c) => h('section', 'sec ' + clase, h('h2', '', t), ...c);
    const art = h('article', 'ficha');

    const volver = a('#personajes', 'volver', '‹ Todos los personajes');
    const fecha = h('p', 'fecha', x[5], sello(x[6]));
    const cab = h('header', 'heroe', figura(x, true), h('div', 'dicho', h('h1', '', x[1]), h('p', 'epi', x[2]), fecha,
      F.aviso ? h('p', 'aviso', F.aviso) : null,
      F.sig ? h('p', 'nombre', h('b', '', 'Su nombre. '), F.sig.t, ' ', F.sig.c !== 'f' ? sello(F.sig.c) : null, citas(F.sig.r)) : null));
    art.append(volver, cab, sec('En un minuto', 'minuto', h('p', '', F.r)));

    const vida = h('ol', 'vida');
    for (const [t, s, cs] of F.v) vida.append(h('li', '', h('h3', '', t), h('p', '', s), citas(cs)));
    art.append(sec('Su vida', '', vida));
    if (F.f.length) art.append(sec('Su familia y su gente', '', familia(x, F.f, citas)));

    const leer = h('ul', 'leer'); const vistos = new Set();
    for (const v of F.v) for (const [b, c] of v[2]) {
      const k = b + '-' + c; if (vistos.has(k)) continue; vistos.add(k);
      const dentro = [h('strong', '', cap(b, c)), D.subs[k] ? h('span', '', D.subs[k]) : null]; const u = ctx.enlace(b, c);
      leer.append(h('li', '', u ? a(u, '', ...dentro) : h('div', '', ...dentro)));
    }
    const todos = h('div', 'libros');
    for (const [b, cs] of F.caps) {
      const r = h('div', 'caps'); for (const c of cs) r.append(enlazar(b, c, String(c), 'num'));
      for (const n of r.children) n.setAttribute('aria-label', cap(b, n.textContent));
      todos.append(h('h3', '', NOM[b] || b), r);
    }
    const det = h('details', 'mas', h('summary', '', F.nc === 1 ? 'El capítulo donde aparece' : `Los ${F.nc} capítulos donde se lo nombra`), todos);
    const cs = sec('Para leer su historia', '', leer, det);
    if (leer.children.length > 6) {
      leer.classList.add('per-corta');
      const b = h('button', 'boton', `Ver los ${leer.children.length} capítulos`); b.type = 'button';
      b.onclick = () => { leer.classList.remove('per-corta'); b.remove(); }; leer.after(b);
    }
    art.append(cs);

    if (F.q || F.o) {
      const s = sec('Fuera de la Biblia', '');
      for (const [t, c, fs] of F.q || []) s.append(h('div', 'dato', h('p', '', t), h('div', 'pie', sello(c), fuentes(fs))));
      if (F.o) {
        const [t, d, autor, lic, ul, pag, w, al] = D.fotos[F.o]; const i = dibujo(F.o, t); i.width = w; i.height = al;
        const cr = h('small', '', 'Foto: '); const e1 = a(pag, '', autor || 'Wikimedia Commons'); cr.append(e1, '. ');
        const e2 = ul ? a(ul, '', lic) : h('span', '', lic); cr.append(e2); for (const e of [e1, e2]) if (e.href) { e.target = '_blank'; e.rel = 'noopener noreferrer'; }
        s.append(h('figure', 'foto', i, h('figcaption', '', h('strong', '', t), h('span', '', d), cr)));
      }
      art.append(s);
    }
    if (F.d) { const s = sec('Lo que no es seguro', ''); for (const [t, c] of F.d) s.append(h('div', 'dato', h('p', '', t), citas(c))); art.append(s); }
    if (F.x) {
      const s = sec('Se dice, pero no está en el texto', '');
      for (const [m, t, c, fs] of F.x) s.append(h('div', 'dato', h('p', 'mito', m), h('p', '', t), citas(c), fuentes(fs)));
      art.append(s);
    }
    if (F.lin.length && ctx.hay && ctx.hay('linea')) {
      const s = h('div', 'saltos'); for (const [id, t] of F.lin) s.append(a('#linea-' + id, 'boton', t));
      art.append(sec('En la línea del tiempo', '', s));
    }
    const pie = h('nav', 'vecinos'); pie.setAttribute('aria-label', 'Otras fichas');
    for (const [d, n, r] of [[-1, 'Anterior', 'ant'], [1, 'Siguiente', 'sig']]) { const y = L[pos + d]; pie.append(y ? a('#personajes-' + y[0], r, h('small', '', n), y[1]) : h('span')); }
    art.append(pie, h('p', 'nota', 'Los dibujos son recreaciones hechas con inteligencia artificial, no retratos. «Firme», «Probable» y «Discutido» dicen cuánto acuerdo hay sobre cada dato. Textos bíblicos: Reina-Valera 1909.'));
    raiz.replaceChildren(h('div', 'todo', art)); raiz.scrollTop = 0;
  }

  // ---------- árbol en tres alturas
  function familia(x, fs, citas) {
    const pisos = { arriba: [], lado: [], abajo: [], otros: [] };
    for (const f of fs) (ARRIBA.test(f[0]) ? pisos.arriba : ABAJO.test(f[0]) ? pisos.abajo : PAREJA.test(f[0]) || HERMANOS.test(f[0]) ? pisos.lado : pisos.otros).push(f);
    function nodo([rel, n, id, cs]) {
      const y = id && L[POS.get(id)];
      const quien = y ? a('#personajes-' + id, 'quien', h('span', 'cara' + (y[4] ? '' : ' letra'), y[4] ? dibujo(y[4], '') : y[1][0]), h('span', '', h('small', '', rel), h('strong', '', n)))
        : h('div', 'quien', h('span', '', h('small', '', rel), h('strong', '', n)));
      return h('li', '', quien, citas(cs));
    }
    const fila = (c, fs_, extra) => fs_.length || extra ? h('ul', 'piso ' + c, extra || null, ...fs_.map(nodo)) : null;
    const yo = h('li', 'yo', h('strong', '', x[1]));
    const t = h('div', 'arbol', fila('arriba', pisos.arriba), fila('lado', pisos.lado, yo), fila('abajo', pisos.abajo));
    return h('div', '', t, pisos.otros.length ? h('h3', 'cerca', 'También cerca') : null, fila('otros', pisos.otros));
  }
}
