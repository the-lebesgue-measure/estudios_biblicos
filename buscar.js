'use strict';
// Buscar dentro de los textos: palabras en los estudios, versículos de los 66 libros y personajes. Dirección: #buscar=palabra
// El índice (datos/buscar/) lo hace buscador.py. Los versículos son los del mapa de referencias.
const Buscar = (() => {
  const TANDA = 15, FUERA = /^(Contenido|Cómo leer este estudio|Qué texto es cada cosa|Fuentes|Apéndice|Red de referencias)/;
  const memoria = new Map();
  // Cada dato se baja una vez. Si falla, se vuelve a intentar en la siguiente búsqueda.
  const una = (k, f) => { if (!memoria.has(k)) memoria.set(k, f().catch(e => { memoria.delete(k); throw e; })); return memoria.get(k); };
  const json = ruta => una(ruta, async () => JSON.parse(await leer(ruta)));
  // Sin tildes ni mayúsculas, con el mismo largo, para poder marcar en el texto original.
  const llano = s => s.replace(/[\u00c0-\u024f]/g, c => c.normalize('NFD')[0]).toLowerCase();
  const patron = ps => new RegExp(`(?<![a-z0-9])(?:${ps.join('|')})[a-z0-9]*`, 'g');
  let turno = 0, pendiente = null, soloVersos = false;

  const todos = () => una('todos', async () => libros().flatMap(l => l.caps.map(c => [l, c])));
  const versos = () => una('versos', async () => {
    const [t, {libros: ls}] = await Promise.all([json('mapa/versiculos.json'), json('mapa/libros.json')]), donde = [];
    for (const [id, nombre, , caps] of ls) caps.forEach((n, c) => { for (let v = 1; v <= n; v++) donde.push([id, nombre, c + 1, v]); });
    return {t, donde, llanos: t.map(llano)};
  });

  // ---------- Estudios
  async function estudios(ps) {
    const {trozos, vacias} = await json('buscar/trozos'), caps = await todos(), no = new Set(vacias);
    const utiles = ps.filter(p => p.length > 1 && !no.has(p) && !(/^\d+$/.test(p) && p.length < 3));
    if (!utiles.length) return [];
    let suma = null;
    for (const [i, p] of utiles.entries()) {
      const t = trozos.includes(p.slice(0, 2)) ? await json('buscar/' + p.slice(0, 2)) : {};
      const exactas = [p, p + 's', p + 'es'].filter(w => Object.hasOwn(t, w)), esta = new Map();
      const otras = p.length > 2 && (!exactas.length || i === utiles.length - 1) ? Object.keys(t).filter(w => w.startsWith(p) && !exactas.includes(w)) : [];
      for (const w of [...exactas, ...otras]) {
        const l = t[w], rareza = Math.log(1 + caps.length / (l.length / 2)), peso = exactas.includes(w) ? 1 : .25;
        for (let j = 0, n = 0; j < l.length; j += 2) { n += l[j]; esta.set(n, Math.max(esta.get(n) || 0, peso * (1 + Math.log(l[j + 1])) * rareza)); }
      }
      suma = suma ? new Map([...esta].filter(([n]) => suma.has(n)).map(([n, x]) => [n, x + suma.get(n)])) : esta;
    }
    const re = utiles.map(p => patron([p]));
    return [...suma].map(([n, x]) => {
      const titulo = llano(caps[n][1][2] + ' ' + caps[n][1][3]);
      return [caps[n], x + re.reduce((s, r) => s + (titulo.search(r) >= 0 ? 5 : 0), 0)];
    }).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  }

  // ---------- Trozos de texto
  function marcado(texto, re, largo = 0) {
    const ll = llano(texto), sale = [];
    let a = 0, fin = texto.length;
    if (largo && texto.length > largo) {
      const p = Math.max(0, ll.search(re));
      a = p < largo * .6 ? 0 : texto.indexOf(' ', p - largo * .4) + 1;
      fin = Math.min(texto.length, a + largo);
      if (fin < texto.length) fin = Math.max(a + 1, texto.lastIndexOf(' ', fin));
    }
    if (a) sale.push('…');
    let u = a;
    for (const m of ll.slice(0, fin).matchAll(re)) if (m.index >= a) { sale.push(texto.slice(u, m.index), el('mark', {textContent: m[0].length ? texto.slice(m.index, m.index + m[0].length) : ''})); u = m.index + m[0].length; }
    sale.push(texto.slice(u, fin));
    if (fin < texto.length) sale.push('…');
    return sale;
  }
  // El párrafo del capítulo que tiene más palabras de las buscadas.
  function mejor(raiz, ps) {
    const res = ps.map(p => patron([p]));
    let salta = false, top = null, puntos = 0;
    for (const n of raiz.querySelectorAll('h2,p,li,td,.rv')) {
      if (n.tagName === 'H2') { salta = FUERA.test(n.textContent); continue; }
      if (salta || n.closest('.indice,.rot,.portada,.preg') || n.querySelector('p,li,td')) continue;
      const t = llano(n.textContent), x = res.reduce((s, r) => s + (t.search(r) >= 0 ? 1 : 0), 0) + (n.tagName === 'TD' ? -.5 : 0);
      if (x > puntos) { puntos = x; top = n; if (x === ps.length) break; }
    }
    return top;
  }
  const ojo = new IntersectionObserver(es => es.forEach(async e => {
    if (!e.isIntersecting) return;
    ojo.unobserve(e.target);
    const {c, ps} = e.target.busca;
    try {
      const html = await una('cap-' + c[1], () => leer(c[1].slice(0, -3)));
      const n = mejor(new DOMParser().parseFromString(html, 'text/html'), ps);
      n?.querySelectorAll('.k').forEach(x => x.remove());
      if (n) e.target.replaceChildren(...marcado(n.textContent.replace(/\s+/g, ' ').trim(), patron(ps), 210));
    } catch (x) { console.error(x); }
  }), {rootMargin: '200px'});

  // ---------- Referencias: «Juan 3:16», «1 Co 13», «Rut»
  const pegado = s => llano(s).replace(/[^a-z0-9]/g, '');
  async function referencia(q) {
    const m = /^\s*((?:[123]\s*)?[^\d]+?)\.?\s*(?:(\d+)(?:\s*[:.,]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?)?\s*$/.exec(q);
    if (!m) return null;
    const n = pegado(m[1]);
    if (n.length < 2) return null;
    const ls = libros(), cortos = m[2] ? (await json('mapa/libros.json')).libros : [];
    const l = ls.find(x => pegado(x.nombre) === n) || ls.find(x => x.id === (cortos.find(y => pegado(y[2]) === n) || [])[0]) || (/^cantardeloscantares$/.test(n) ? ls.find(x => x.id === 'cantares') : null)
      || (m[2] && n.replace(/^\d/, '').length > 2 ? ls.find(x => pegado(x.nombre).startsWith(n)) : null);
    if (!l) return null;
    if (!m[2]) return el('a', {className: 'directo', href: '#' + l.id}, el('b', {textContent: l.nombre}), el('span', {textContent: l.caps.length === 1 ? '1 capítulo' : `${l.caps.length} capítulos`}));
    const c = l.caps.find(x => x[0] === +m[2]);
    if (!c) return null;
    const a = el('a', {className: 'directo', href: enlaceCap(l, c)}, el('b', {textContent: c[2] + (m[3] ? `:${m[3]}${m[4] ? '-' + m[4] : ''}` : '')}));
    if (m[3] && cortos.some(y => y[0] === l.id)) {
      const {t, donde} = await versos(), i = donde.findIndex(d => d[0] === l.id && d[2] === c[0] && d[3] === +m[3]), k = Math.min(+(m[4] || m[3]) - m[3], 9);
      if (i >= 0) a.append(el('q', {textContent: t.slice(i, i + Math.max(0, k) + 1).filter((_, j) => donde[i + j][0] === l.id && donde[i + j][2] === c[0]).join(' ')}));
    }
    a.append(el('span', {textContent: 'Leer el estudio' + (c[3] ? ': ' + c[3] : '')}));
    return a;
  }

  async function personajes(ps) {
    if (!modulos.some(m => m.id === 'personajes')) return [];
    const {fichas} = await json('personajes/indice.json');
    return fichas.filter(f => ps.every(p => llano(f[1]).split(/[^a-z0-9]+/).some(w => w.startsWith(p)))).slice(0, 8);
  }

  // ---------- Resultados
  function lista(hay, fila, clase) {
    const ul = el('ul', {className: clase}), caja = el('div', {}, ul);
    let n = 0;
    const mas = el('button', {type: 'button', className: 'mas', textContent: 'Ver más', onclick: () => poner()});
    const poner = () => { ul.append(...hay.slice(n, n += TANDA).map(fila)); n < hay.length ? caja.append(mas) : mas.remove(); };
    poner();
    return caja;
  }
  const cuantos = (n, uno, varios) => n === 1 ? '1 ' + uno : `${numerar(n)} ${varios}`;

  async function pintar(q, res) {
    const mio = ++turno, ps = [...new Set(llano(q).split(/[^a-z0-9]+/).filter(Boolean))];
    if (!ps.length) { res.replaceChildren(); return; }
    try {
      const [dir, gente, caps] = await Promise.all([referencia(q), personajes(ps), estudios(ps)]);
      if (mio !== turno) return;
      // Con una referencia como «Juan 3:16» basta el enlace: buscar «Juan» en los textos solo estorba.
      if (dir && /\d\s*$/.test(q)) { res.replaceChildren(dir); return; }
      const cuerpo = el('div', {}), {vacias} = await json('buscar/trozos'), utiles = ps.filter(p => !vacias.includes(p)), claves = utiles.length ? utiles : ps;
      const fila = ([l, c]) => {
        const t = el('span', {textContent: c[4]});
        t.busca = {c, ps: claves};
        ojo.observe(t);
        return el('li', {}, el('a', {href: enlaceCap(l, c), onclick: () => { pendiente = {aqui: `${l.id}-${c[0]}`, ps: claves}; }}, c[2] + (c[3] && !c[2].includes(c[3]) ? '. ' + c[3] : ''), t));
      };
      const verEstudios = () => cuerpo.replaceChildren(el('p', {className: 'ui', role: 'status', textContent: caps.length ? cuantos(caps.length, 'capítulo', 'capítulos') : 'Ningún estudio tiene esas palabras. Prueba con menos, o con otra.'}), lista(caps, fila, 'caps'));
      const verVersos = async () => {
        cuerpo.replaceChildren(el('p', {className: 'ui', textContent: 'Buscando en la Biblia…'}));
        try {
          const {t, donde, llanos} = await versos();
          if (mio !== turno || !soloVersos) return;
          const res = ps.map(p => patron([p])), frase = ps.length > 1 ? llano(q).trim() : '', hay = [], van = [];
          llanos.forEach((x, i) => { if (res.every(r => x.search(r) >= 0)) (frase && x.includes(frase) ? van : hay).push(i); });
          const hallados = [...van, ...hay], re = patron(claves);
          cuerpo.replaceChildren(el('p', {className: 'ui', role: 'status', textContent: hallados.length ? cuantos(hallados.length, 'versículo', 'versículos') + ' de los 66 libros, en la Reina-Valera 1909' : 'Ningún versículo de los 66 libros tiene esas palabras. La Reina-Valera 1909 usa a veces palabras antiguas.'}),
            lista(hallados, i => {
              const [id, nombre, c, v] = donde[i];
              return el('li', {}, el('a', {href: `#${id}-${c}`}, `${nombre.replace(/^Salmos$/, 'Salmo')} ${c}:${v}`, el('span', {}, ...marcado(t[i], re))));
            }, 'caps versos'));
        } catch (e) { fallo(e, cuerpo); }
      };
      const fichas = [['Estudios', false], ['Versículos', true]].map(([t, v]) => el('button', {type: 'button', textContent: t, onclick: () => { soloVersos = v; elegir(); }}));
      const elegir = () => { fichas.forEach((b, i) => b.setAttribute('aria-pressed', !!i === soloVersos)); soloVersos ? verVersos() : verEstudios(); };
      const chips = el('div', {className: 'chips'}, ...fichas);
      chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Dónde buscar');
      res.replaceChildren(dir || '', gente.length ? el('div', {className: 'gente-hallada'}, ...gente.map(f => el('a', {href: '#personajes-' + f[0]}, el('b', {textContent: f[1]}), el('span', {textContent: f[2]})))) : '', chips, cuerpo);
      elegir();
    } catch (e) { if (mio === turno) fallo(e, res); }
  }
  function fallo(e, donde) {
    console.error(e);
    donde.replaceChildren(el('p', {className: 'ui', role: 'status', textContent: 'No se pudo buscar. Revisa la conexión e inténtalo de nuevo.'}));
  }

  function montar(caja, res, alCambiar = () => {}) {
    let espera = 0;
    caja.oninput = () => {
      const q = caja.value.trim();
      alCambiar(!!q);
      // La búsqueda queda en la dirección: se puede compartir, y «atrás» vuelve a ella.
      history.replaceState(null, '', q ? '#buscar=' + encodeURIComponent(q) : location.pathname);
      clearTimeout(espera);
      if (!q) turno++;
      espera = setTimeout(() => { if (caja.isConnected) pintar(q, res); }, q ? 220 : 0);
    };
  }

  function ver() {
    let q = '';
    try { q = decodeURIComponent(location.hash.slice(8)); } catch {}
    document.title = q ? `Buscar: ${q}` : 'Buscar';
    vista.className = 'busca';
    const caja = el('input', {type: 'search', id: 'buscar', placeholder: 'Juan 3:16, esperanza, David…', autocomplete: 'off', value: q}), res = el('div', {className: 'hallado'});
    montar(caja, res);
    vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'Buscar'}), el('label', {htmlFor: 'buscar', textContent: 'Una palabra, un versículo o un personaje'}), caja, res));
    q ? pintar(q, res) : caja.focus();
  }

  // Al abrir un capítulo desde un resultado, lo lleva al párrafo y marca las palabras.
  function alAbrir(art, aqui) {
    const p = pendiente;
    pendiente = null;
    if (!p || p.aqui !== aqui) return;
    const n = mejor(art, p.ps);
    if (!n) return;
    const re = patron(p.ps), nodos = [], paseo = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
    while (paseo.nextNode()) nodos.push(paseo.currentNode);
    for (const t of nodos) if (llano(t.data).search(re) >= 0) t.replaceWith(...marcado(t.data, re));
    n.scrollIntoView({block: 'center'});
  }
  return {montar, ver, alAbrir};
})();
