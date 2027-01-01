// Línea del tiempo ilustrada. Interfaz solamente: los textos y los dibujos llegan de datos/.
const NS = 'http://www.w3.org/2000/svg';
const lim = (v, a, b) => Math.max(a, Math.min(b, v));
const CERT = { f: ['Fecha firme', 'La confirman fuentes de fuera de la Biblia o de la propia época, con pocos años de margen.'],
  p: ['Fecha probable', 'Hay buenos indicios, pero puede variar.'],
  d: ['Fecha discutida', 'Los especialistas no coinciden. Lee la nota de cada suceso.'],
  s: ['Sin fecha', 'El texto no permite dar un año. Se coloca por el orden del relato.'] };

function crear(tag, clase, texto, padre) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto != null) e.textContent = texto;
  if (padre) padre.append(e);
  return e;
}
const anio = y => { const n = Math.round(Math.abs(y)); return y < 0 ? n + ' a. C.' : (n || 1) + ' d. C.'; };

export async function montar(raiz, ctx) {
  const LETRA = getComputedStyle(raiz).fontFamily || 'system-ui,sans-serif';
  const [D, S, F, I, Q] = await Promise.all([ctx.leerJSON('linea.json'), ctx.leerJSON('dibujos.json'), ctx.leerJSON('fotos.json').catch(() => []), ctx.leerJSON('ilus.json').catch(() => ({})), ctx.leerJSON('seres.json').catch(() => ({ g: {}, l: [] }))]);
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nombres = new Map(ctx.libros.map(l => [l.id, l.nombre]));

  // --- escala: año -> unidades, por tramos
  const E = D.escala, U = E[E.length - 1][1];
  const ux = y => { if (y <= E[0][0]) return 0; for (let i = 1; i < E.length; i++) if (y <= E[i][0]) { const [a, b] = [E[i - 1], E[i]]; return b[1] - (b[0] - y) / (b[0] - a[0]) * (b[1] - a[1]); } return U; };
  D.eras.forEach(e => { e.a = ux(e.y0); e.b = ux(e.y1); });
  D.eras[0].a = -1e5; D.eras[D.eras.length - 1].b = 1e5;
  const eraPor = new Map(D.eras.map(e => [e.id, e]));
  const carriles = D.grupos.flatMap(g => g.c);
  carriles.forEach(c => c.s.forEach((s, i) => { s.a = ux(s.y0); s.b = ux(s.y1); s.c = c; s.i = i; }));

  // --- estructura
  raiz.replaceChildren();
  const marco = crear('div', 'marco', null, raiz);
  const barra = crear('div', 'eras', null, marco);
  barra.setAttribute('role', 'group'); barra.setAttribute('aria-label', 'Épocas');
  const lienzo = crear('div', 'lienzo', null, marco);
  lienzo.tabIndex = 0; lienzo.setAttribute('role', 'group'); lienzo.setAttribute('aria-label', 'Línea del tiempo. Arrastra para moverte y pellizca o usa la rueda para acercar.');
  const canvas = crear('canvas', null, null, lienzo); canvas.setAttribute('aria-hidden', 'true');
  const g2 = canvas.getContext('2d');
  const capa = crear('div', 'capa', null, lienzo), capa2 = crear('div', 'capa mundo', null, lienzo);
  const canvas2 = crear('canvas', 'arcos', null, lienzo); canvas2.setAttribute('aria-hidden', 'true');
  const g3 = canvas2.getContext('2d');
  const ayuda = crear('div', 'ayuda', matchMedia('(pointer:coarse)').matches ? 'Pellizca para acercar y toca un personaje' : 'Usa la rueda para acercar y haz clic en un personaje', lienzo);
  const ctrl = crear('div', 'controles', null, marco), ctrl2 = crear('div', 'controles izq', null, marco);
  const boton = (t, a, f, p = ctrl) => { const b = crear('button', null, t, p); b.type = 'button'; b.setAttribute('aria-label', a); b.addEventListener('click', f); return b; };
  boton('+', 'Acercar', () => zoomBoton(2)); boton('−', 'Alejar', () => zoomBoton(.5));
  const bTodo = boton('Todo', 'Ver toda la línea', () => { cerrar(); volar(U / 2, k0, 0); }); bTodo.className = 'txt';
  boton('?', 'Cómo leer la línea', () => abrirInfo());
  const bViaje = boton('▶', 'Recorrer la historia de principio a fin', () => iniciarViaje(), ctrl2); bViaje.className = 'txt'; crear('span', null, ' Recorrido', bViaje);
  const bEcos = boton('Ecos', 'Mostrar los arcos que unen unos sucesos con otros', () => ponerEcos(!verEcos), ctrl2); bEcos.className = 'txt'; bEcos.setAttribute('aria-pressed', 'false');
  if (F.length) boton('Fotos', 'Ver las fotos reales de ruinas y hallazgos', () => abrirGaleria(), ctrl2).className = 'txt';
  if (Q.l.length) boton('Seres', 'Ver ángeles, gigantes y bestias como los describe la Biblia', () => abrirSeres(), ctrl2).className = 'txt';
  const ficha = crear('section', 'ficha', null, marco); ficha.hidden = true; ficha.tabIndex = -1;

  const chips = D.eras.map(e => {
    const b = crear('button', 'era', null, barra); b.type = 'button';
    crear('i', null, null, b).style.background = e.col[2]; b.append(e.c);
    b.addEventListener('click', () => irEra(e)); return b;
  });

  const nuevo = (e, i) => {
    const b = crear('button', 'ev'); b.type = 'button'; b.dataset.id = e.id;
    b.setAttribute('aria-label', e.t + ', ' + e.f);
    const d = crear('span', 'dib', null, b); crear('span', 'lin-rot c-' + e.c, e.t, b);
    b.addEventListener('click', () => { if (!movido) abrir(e); });
    b.addEventListener('focus', () => { if (!viaje && b.matches(':focus-visible') && !visibleX(e)) volar(e.u, Math.max(k, e.k)); });
    return Object.assign(e, { i, el: b, d, u: ux(e.y), on: false });
  };
  const evs = D.eventos.map(nuevo), mun = D.mundo.map(nuevo), todos = [...evs, ...mun];
  mun.forEach(e => { e.m = true; });
  const porId = new Map(todos.map(e => [e.id, e]));
  const ecos = D.ecos.map(([a, b, t]) => ({ a: porId.get(a), b: porId.get(b), t })).filter(q => q.a && q.b);
  D.vidas.forEach((v, i) => { v.vida = true; v.i = i; v.a = ux(v.y0); v.b = ux(v.y1); });
  const uFin0 = E[1][1];
  F.forEach(f => { (f.fr || []).forEach(([n, t, y]) => carriles.forEach(c => c.n === n && c.s.forEach(s => { if (s.t === t && (y == null || s.y0 === y)) { (s.fotos || (s.fotos = [])).push(f); (f.seg || (f.seg = [])).push(s); } }))); f.evs = f.ev.map(i => porId.get(i)).filter(Boolean); f.evs.forEach(e => (e.fotos || (e.fotos = [])).push(f)); const e = f.evs[0], q = f.seg && f.seg[0]; f.y = e ? e.y : q ? q.y0 : 0; f.pie = e ? e.t + ' · ' + e.f : q ? q.t + ' · ' + q.c.n : ''; f.era = e ? e.era : (D.eras.find(z => f.y >= z.y0 && f.y < z.y1) || (f.y < 0 ? D.eras[0] : D.eras[D.eras.length - 1])).id; });
  todos.forEach(e => { if (e.fotos) { const m = crear('span', 'cam', null, e.d.parentNode); m.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h4l1.500-2.500h5L16 7h4a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="12.800" r="3.600"/></svg>'; e.el.setAttribute('aria-label', e.el.getAttribute('aria-label') + ', con foto'); } });
  // orden de lectura = orden del tiempo
  todos.forEach(e => { e.el.hidden = true; (e.m ? capa2 : capa).append(e.el); });
  const ilus = new Map();
  const pintarDib = (caja, id) => {
    if (!I[id]) return pintarSvg(caja, id);
    const m = document.createElement('img'); m.alt = ''; m.className = 'ilu'; m.draggable = false; m.decoding = 'async';
    if (!ilus.has(id)) ilus.set(id, ctx.imagen('i-' + id + '.webp'));
    ilus.get(id).then(u => { m.onload = () => m.classList.add('ya'); m.src = u; }, () => { ilus.delete(id); pintarSvg(caja, id); });
    caja.replaceChildren(m);
  };
  const pintarSvg = (caja, id) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 120 120'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = S[id] || ''; caja.replaceChildren(s); };

  // --- medidas
  let W = 0, H = 0, tamM = 66, tam = 80, filaH = 118, filas = 3, escena = 400, ejeH = 44, altoCarr = 0, k0 = 1, kM = 10, k = 0, cx = U / 2, sy = 0, sel = null, dpr = 1;
  const FH = 21, CAP = 13, CAB = 30, FV = 16, YV = 58;
  let altoM = 116;
  function medir() {
    const r = lienzo.getBoundingClientRect(); if (!r.width || !r.height) return;
    const antesTodo = !k || Math.abs(k - k0) < 1e-6;
    W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); canvas2.width = canvas.width; canvas2.height = canvas.height;
    tam = W < 640 ? 82 : 108; filaH = tam + 38; tamM = W < 640 ? 66 : 78; altoM = tamM + 58;
    filas = lim(Math.floor((H * (W < 640 ? .76 : .72) - 12 - ejeH) / filaH), 1, 4);
    escena = 12 + filas * filaH + 4;
    let y = altoM + 6;
    for (const g of D.grupos) { g.y = y; y += CAB; for (const c of g.c) { if (c.n) { c.cy = y; y += CAP; } c.y = y; y += FH; } y += 6; }
    altoCarr = Math.max(y, altoM + YV + D.vidas.length * FV) + 70;
    raiz.style.setProperty('--tam', tam + 'px'); raiz.style.setProperty('--tamm', tamM + 'px'); raiz.style.setProperty('--celda', tam + 14 + 'px');
    k0 = (W - Math.min(W * .22, 130)) / U;
    // zoom mínimo al que cabe cada suceso, por importancia
    kM = k0 * 4; repartir(evs, tam + 14, filas); repartir(mun, tamM + 26, 1);
    k = antesTodo ? k0 : lim(k, k0, kM);
    if (antesTodo) cx = U / 2;
    pedir();
  }
  function repartir(lista, w, n) {
    const puestos = Array.from({ length: n }, () => []);
    const orden = [...lista].sort((a, b) => a.p - b.p || a.u - b.u);
    for (const e of orden) {
      let mejor = null;
      puestos.forEach((fila, r) => {
        let nec = 0, cerca = 1e9;
        for (const f of fila) { const dx = Math.abs(e.u - f.u) || 1e-3, q = w / dx; if (q > f.k) nec = Math.max(nec, q); cerca = Math.min(cerca, dx); }
        const pts = nec <= k0 ? cerca * 1e-6 : -nec;
        if (!mejor || pts > mejor.pts) mejor = { pts, nec, r };
      });
      e.fila = mejor.r; e.k = mejor.nec <= k0 ? 0 : mejor.nec; puestos[mejor.r].push(e); kM = Math.max(kM, e.k * 1.08);
    }
  }
  const syMax = () => Math.max(0, escena + ejeH + altoCarr - H);
  const px = u => (u - cx) * k + W / 2;
  const visibleX = e => { const x = px(e.u); return e.on && x > 0 && x < W; };
  function acotar() {
    k = lim(k, k0, kM); const m = W / 2 / k, borde = (W - U * k0) / 2 / k;
    const extra = sel && W < 640 ? 0 : sel ? 200 / k : 0;
    const a = m - borde, b = U - m + borde + extra; cx = a > b ? U / 2 : lim(cx, a, b);
    sy = lim(sy, 0, syMax());
  }

  // --- pintado
  let pend = 0;
  const pedir = () => { if (!pend) pend = requestAnimationFrame(pintar); };
  let tema = {};
  const leerTema = () => {
    const t = crear('span', null, null, raiz); const c = v => { t.style.color = `var(${v})`; return getComputedStyle(t).color; };
    tema = { fondo: c('--fondo'), tinta: c('--tinta'), suave: c('--suave') }; t.remove();
    const noche = ctx.tema === 'oscuro', n = [18, 20, 34];
    D.eras.forEach(e => { e.v = e.col.map((h, i) => { if (!noche) return h; const v = parseInt(h.slice(1), 16), q = [.66, .56, .5, .44, .3][i]; return `rgb(${[v >> 16, v >> 8 & 255, v & 255].map((a, j) => Math.round(a * (1 - q) + n[j] * q)).join()})`; }); });
    tema.noche = noche;
  };
  leerTema();
  const PAI = {
    estrellas(x0, x1, y) { g2.fillStyle = '#fff'; for (let i = 0, x = Math.max(x0, x0 + 20); x < Math.min(x1, x0 + 4000); x += 46, i++) { const t = 1 + i % 3 * .6; g2.globalAlpha = .35 + i % 4 * .15; g2.fillRect(x + i * 13 % 30, 12 + (i * 37) % Math.max(20, y - 30), t, t); } },
    cada(x0, x1, paso, f) { for (let x = x0 + paso * .55, i = 0; x < x1 - paso * .3; x += paso, i++) if (x > -200 && x < W + 200) f(x, i); },
    tri(x, y, a, h) { g2.beginPath(); g2.moveTo(x - a, y); g2.lineTo(x, y - h); g2.lineTo(x + a, y); g2.fill(); },
    tiendas(x0, x1, y) { this.cada(x0, x1, 170, (x, i) => { this.tri(x, y, 34, 34 + i % 2 * 8); this.tri(x + 38, y, 22, 22); }); },
    piramides(x0, x1, y) { this.cada(x0, x1, 210, (x, i) => { this.tri(x, y, 62, 64); this.tri(x + 58, y, 38, 38); }); },
    cerros(x0, x1, y) { this.cada(x0, x1, 150, (x, i) => { g2.beginPath(); g2.ellipse(x, y + 6, 74, 34 + i % 3 * 9, 0, Math.PI, 0); g2.fill(); }); },
    almena(x, y, a, h) { g2.fillRect(x, y - h, a, h); for (let i = 0; i < a - 4; i += 12) g2.fillRect(x + i, y - h - 6, 7, 7); },
    murallas(x0, x1, y) { this.cada(x0, x1, 190, x => { this.almena(x - 60, y, 118, 30); this.almena(x - 66, y, 31, 52); this.almena(x + 30, y, 31, 46); }); },
    ciudad(x0, x1, y) { this.cada(x0, x1, 170, (x, i) => { [[-60, 34, 26], [-24, 26, 44], [4, 40, 30], [46, 24, 52 - i % 2 * 14]].forEach(q => g2.fillRect(x + q[0], y - q[2], q[1], q[2])); }); },
    zigurat(x0, x1, y) { this.cada(x0, x1, 200, x => [[64, 14], [48, 28], [32, 42], [16, 56]].forEach(q => g2.fillRect(x - q[0], y - q[1], q[0] * 2, 15))); },
    columnas(x0, x1, y) { this.cada(x0, x1, 200, x => { for (let i = -2; i < 3; i++) g2.fillRect(x + i * 22 - 5, y - 42, 10, 42); g2.fillRect(x - 58, y - 48, 116, 7); this.tri(x, y - 48, 62, 20); }); },
    lago(x0, x1, y) { this.cerros(x0, x1, y); },
    mar(x0, x1, y) { this.cada(x0, x1, 220, x => { this.tri(x, y - 12, 20, 46); g2.beginPath(); g2.ellipse(x, y - 12, 34, 14, 0, 0, Math.PI); g2.fill(); }); },
    // detalles pequeños, tono sobre tono, para cada terraza
    palma(x, y, h) { g2.fillRect(x - 1.5, y - h, 3, h); for (const a of [-2.7, -2.1, -1.57, -1.05, -.45]) { g2.beginPath(); g2.ellipse(x + Math.cos(a) * h * .26, y - h + Math.sin(a) * h * .16 + 2, h * .3, h * .075, a + (a < -1.57 ? .5 : -.5), 0, 7); g2.fill(); } },
    cipres(x, y, h) { g2.fillRect(x - 1, y - 5, 2, 5); g2.beginPath(); g2.ellipse(x, y - h * .55, h * .14, h * .47, 0, 0, 7); g2.fill(); },
    olivo(x, y, h) { g2.fillRect(x - 2, y - h * .5, 4, h * .5); for (const q of [[-.26, .55, .26], [.26, .58, .25], [0, .78, .3]]) { g2.beginPath(); g2.arc(x + q[0] * h, y - q[1] * h, q[2] * h, 0, 7); g2.fill(); } },
    hierba(x, y, h) { for (let i = -2; i < 3; i++) { g2.beginPath(); g2.moveTo(x + i * 3 - 1.4, y); g2.lineTo(x + i * 5, y - h * (.55 + (i & 1) * .3)); g2.lineTo(x + i * 3 + 1.4, y); g2.fill(); } },
    espiga(x, y, h) { for (let i = -1; i < 2; i++) { g2.fillRect(x + i * 7 - .7, y - h, 1.4, h); g2.beginPath(); g2.ellipse(x + i * 7, y - h, 2.4, h * .24, 0, 0, 7); g2.fill(); } },
    casa(x, y, h) { g2.fillRect(x - h * .5, y - h * .7, h, h * .7); g2.fillRect(x - h * .58, y - h * .78, h * 1.16, h * .1); g2.fillRect(x + h * .5, y - h * .45, h * .5, h * .45); },
    tienda(x, y, h) { this.tri(x, y, h * .85, h * .8); this.tri(x + h * .9, y, h * .45, h * .45); },
    piedra(x, y, h) { g2.beginPath(); g2.ellipse(x, y, h * .4, h * .26, 0, Math.PI, 0); g2.ellipse(x + h * .45, y, h * .22, h * .15, 0, Math.PI, 0); g2.fill(); },
    vela(x, y, h) { this.tri(x, y - h * .2, h * .3, h * .7); g2.beginPath(); g2.ellipse(x, y - h * .18, h * .5, h * .18, 0, 0, Math.PI); g2.fill(); },
    ruina(x, y, h) { g2.fillRect(x - h * .3, y - h, h * .16, h); g2.fillRect(x + h * .1, y - h * .7, h * .16, h * .7); g2.fillRect(x - h * .36, y - h * 1.06, h * .28, h * .08); },
    antorcha(x, y, h) { g2.fillRect(x - 1.3, y - h * .8, 2.6, h * .8); g2.beginPath(); g2.ellipse(x, y - h * .9, h * .1, h * .17, 0, 0, 7); g2.fill(); },
    // el ojo recorre: qué crece en cada paisaje
    DET: { estrellas: ['olivo', 'hierba', 'piedra'], tiendas: ['tienda', 'palma', 'hierba', 'piedra'], piramides: ['palma', 'espiga', 'piedra', 'palma'], cerros: ['olivo', 'espiga', 'casa', 'hierba'], murallas: ['casa', 'cipres', 'olivo', 'antorcha'], ciudad: ['cipres', 'casa', 'olivo', 'espiga'], zigurat: ['palma', 'casa', 'antorcha', 'piedra'], columnas: ['cipres', 'ruina', 'olivo', 'hierba'], lago: ['vela', 'olivo', 'hierba', 'casa'], mar: ['cipres', 'vela', 'casa', 'ruina'], libros: ['cipres', 'ruina', 'olivo', 'antorcha'] },
    detalle(pai, x0, x1, y, r) { const l = this.DET[pai] || this.DET.cerros; this.cada(x0 + r * 41, x1, (W < 640 ? 160 : 96) + r * 17, (x, i) => { const n = (i * 7 + r * 3) % l.length, h = 22 + (i * 13 + r * 5) % 15; this[l[n]](x + (i * 29) % 34 - 17, y + 2 + (i * 11) % 5, h); if (i % 2) this.hierba(x + 44, y + 4, 9); }); },
    astro(x, y, r) { for (const q of [1, .74, .5]) { g2.beginPath(); g2.arc(x, y, r * q, 0, 7); g2.fill(); } },
    nubes(x0, x1, y, des) { const p = 260, i0 = Math.floor((x0 - des) / p) - 1; for (let i = i0; i * p + des < x1 + 80; i++) { const x = i * p + des + (i * 53 % 90), yy = 18 + ((i * 37 % 60) + 60) % 60 * y / 130, s = .7 + ((i * 17 % 5) + 5) % 5 * .12; g2.beginPath(); g2.roundRect(x - 34 * s, yy, 68 * s, 11 * s, 6 * s); g2.arc(x - 9 * s, yy + 2, 12 * s, 0, 7); g2.arc(x + 10 * s, yy + 3, 9 * s, 0, 7); g2.fill(); } },
    libros(x0, x1, y) { this.cada(x0, x1, 130, (x, i) => [[-40, 14, 46], [-24, 18, 56], [-4, 12, 40], [10, 20, 60 - i % 2 * 12], [32, 14, 48]].forEach(q => g2.fillRect(x + q[0], y - q[2], q[1], q[2]))); },
  };
  const FU = ('600 11.5px ' + LETRA);
  const anchos = new Map();
  const ancho = (t, f) => { const c = f + t; let v = anchos.get(c); if (v == null) { g2.font = f; v = g2.measureText(t).width; anchos.set(c, v); } return v; };
  function pegado(t, f, x0, x1, y, margen = 7) { // texto que sigue visible mientras su franja lo esté
    const w = ancho(t, f), a = Math.max(x0 + margen, margen + 2), b = x1 - margen; if (b - a < w) return false;
    g2.font = f; g2.fillText(t, a, y); return true;
  }
  const curva = (x0, x1, y, r) => { g2.beginPath(); g2.moveTo(x0, y); const o = cx * k; for (let x = x0; ; x += 16) { const q = Math.min(x, x1); g2.lineTo(q, y - 5 + 4 * Math.sin((q + o) / 70 + r * 2.1)); if (x >= x1) break; } };

  function pintar() {
    pend = 0; if (!W) return; acotar();
    g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.textBaseline = 'middle';
    const base = escena - sy, ejeY = Math.max(0, base);
    // escenario
    if (base > 0) {
      g2.save(); g2.beginPath(); g2.rect(0, 0, W, ejeY); g2.clip(); g2.translate(0, -sy);
      for (const e of D.eras) {
        const x0 = Math.max(px(e.a), -20), x1 = Math.min(px(e.b), W + 20); if (x1 <= x0) continue;
        g2.save(); g2.beginPath(); g2.rect(x0, 0, x1 - x0 + .6, escena); g2.clip();
        g2.fillStyle = e.v[0]; g2.fillRect(x0, 0, x1 - x0 + 1, escena);
        const suelo = r => 12 + r * filaH + tam * .975;
        g2.fillStyle = '#fff'; g2.globalAlpha = tema.noche ? .05 : .13;
        const ea = px(Math.max(e.a, 0)), eb = px(Math.min(e.b, U)); PAI.astro(ea + (eb - ea) * .72, suelo(0) * .5, Math.min(filaH * .62, 80));
        if (e.pai !== 'estrellas') { g2.globalAlpha = tema.noche ? .07 : .26; PAI.nubes(x0, x1, suelo(0), -(cx * k * .35) % 1e6); } else PAI.estrellas(Math.max(px(e.a), -4e3), x1, suelo(0));
        g2.globalAlpha = .55; g2.fillStyle = e.v[1];
        PAI[e.pai](Math.max(px(e.a), -4e3), Math.min(px(e.b), W + 4e3), suelo(0)); g2.globalAlpha = 1;
        for (let r = 0; r < filas; r++) { curva(x0, x1, suelo(r), r); g2.lineTo(x1, escena); g2.lineTo(x0, escena); g2.fillStyle = e.v[Math.min(1 + r, 4)]; g2.fill();
          curva(x0, x1, suelo(r), r); g2.lineWidth = 2; g2.strokeStyle = 'rgba(255,255,255,.2)'; g2.stroke();
          g2.fillStyle = e.v[Math.min(2 + r, 4)]; g2.globalAlpha = r > 2 ? 0 : .5; if (r < 3) PAI.detalle(e.pai, Math.max(px(e.a), -4e3), Math.min(px(e.b), W + 4e3), suelo(r), r); g2.globalAlpha = 1; }
        g2.restore();
      }
      // hilos hasta el eje
      g2.lineWidth = 1.5; g2.setLineDash([2, 4]);
      for (const e of evs) if (e.on || e === sel) { const x = px(e.u); if (x < -5 || x > W + 5) continue; g2.strokeStyle = e === sel ? '#fff' : 'rgba(255,255,255,.55)'; g2.beginPath(); g2.moveTo(x, 12 + e.fila * filaH + tam); g2.lineTo(x, escena); g2.stroke(); }
      g2.setLineDash([]); g2.restore();
    }
    // carriles
    guias = calcular();
    const y0 = ejeY + ejeH;
    if (y0 < H) {
      g2.save(); g2.beginPath(); g2.rect(0, y0, W, H - y0); g2.clip();
      g2.fillStyle = tema.fondo; g2.fillRect(0, y0, W, H - y0);
      g2.globalAlpha = .16; for (const e of D.eras) { const a = Math.max(0, px(e.a)), b = Math.min(W, px(e.b)); if (b > a) { g2.fillStyle = e.v[2]; g2.fillRect(a, y0, b - a, H - y0); } } g2.globalAlpha = 1;
      g2.fillStyle = tema.suave; g2.globalAlpha = .28; for (const x of guias) g2.fillRect(Math.round(x), y0, 1, H - y0); g2.globalAlpha = 1;
      const T = base + ejeH, x0b = px(uFin0);
      // banda del resto del mundo
      if (T + altoM > y0) {
        for (const e of D.eras) { const a = Math.max(0, px(e.a)), b = Math.min(W, px(e.b)); if (b <= a) continue; g2.fillStyle = e.v[3]; g2.fillRect(a, T, b - a + .6, altoM); g2.fillStyle = 'rgba(15,18,40,.34)'; g2.fillRect(a, T, b - a + .6, altoM); }
        g2.fillStyle = 'rgba(255,255,255,.13)'; for (const x of guias) g2.fillRect(Math.round(x), T, 1, altoM);
        g2.fillStyle = 'rgba(255,255,255,.1)'; g2.fillRect(0, T + 22 + tamM - 5, W, altoM - 17 - tamM);
        g2.fillStyle = '#fff'; g2.font = ('700 12.5px ' + LETRA); g2.fillText('Mientras tanto, en el resto del mundo', 10, T + 12);
        if (x0b > 330) { g2.fillStyle = 'rgba(255,255,255,.85)'; pegado('Los orígenes no tienen fecha que comparar', ('500 13px ' + LETRA), px(0), x0b, T + 22 + tamM / 2, 10); }
      }
      // las vidas de Génesis 5 y 11
      if (x0b > 170) {
        g2.save(); g2.beginPath(); g2.rect(0, Math.max(y0, T + altoM), Math.min(W, x0b), H); g2.clip();
        g2.fillStyle = tema.tinta; pegado('Las vidas de Génesis, una junto a otra', ('700 13px ' + LETRA), px(0), x0b, T + altoM + 22, 10);
        g2.fillStyle = tema.suave; pegado('Años desde Adán, según el texto hebreo', ('500 11.5px ' + LETRA), px(0), x0b, T + altoM + 40, 10);
        const dil = porId.get('noe'), xd = px(dil.u);
        g2.strokeStyle = tema.noche ? '#7cc4e4' : '#2b7fa8'; g2.lineWidth = 2; g2.setLineDash([5, 4]); g2.beginPath(); g2.moveTo(xd, T + altoM + YV - 6); g2.lineTo(xd, T + altoM + YV + D.vidas.length * FV); g2.stroke(); g2.setLineDash([]);
        g2.fillStyle = g2.strokeStyle; g2.font = FU; g2.fillText('Diluvio', xd + 5, T + altoM + YV + D.vidas.length * FV + 3);
        for (const v of D.vidas) {
          const y = T + altoM + YV + v.i * FV, a = px(v.a), b = px(v.b); if (y > H || b < 0 || a > W) continue;
          g2.fillStyle = v.i < 10 ? '#3d7a8c' : '#a8642f'; g2.beginPath(); g2.roundRect(a, y, Math.max(3, b - a), FV - 3, 4); g2.fill();
          if (v.i % 2) { g2.fillStyle = 'rgba(0,0,0,.15)'; g2.fill(); }
          if (sel === v) { g2.lineWidth = 2.5; g2.strokeStyle = tema.tinta; g2.stroke(); }
          const t = v.t + ' · ' + v.v; g2.fillStyle = '#fff';
          if (!pegado(t, FU, a, b, y + 7)) { const w = ancho(t, FU); g2.fillStyle = tema.tinta; g2.font = FU; g2.fillText(t, b + w + 8 < Math.min(x0b, W) ? b + 5 : a - w - 5, y + 7); }
        }
        g2.restore();
      }
      const xn = Math.max(10, x0b + 8);
      g2.beginPath(); g2.rect(x0b > 170 ? x0b : 0, Math.max(y0, T + altoM), W + 1, H); g2.clip();
      for (const g of D.grupos) {
        if (T + g.y > H) break;
        g2.fillStyle = tema.tinta; g2.font = ('700 13px ' + LETRA); g2.fillText(g.n, xn, T + g.y + 17);
        for (const c of g.c) {
          const y = T + c.y; if (y > H || y + FH < y0) continue;
          if (c.n) { g2.fillStyle = tema.suave; g2.font = ('600 10.5px ' + LETRA); g2.fillText(c.n, xn, T + c.cy + 6); }
          c.s.forEach((s, n) => {
            const a = px(s.a), b = px(s.b); if (b < 0 || a > W) return;
            const w = Math.max(b - a - 1, 1.5);
            g2.fillStyle = c.col; g2.beginPath(); g2.roundRect(a, y, w, FH - 3, Math.min(4, w / 2)); g2.fill();
            if (s.i % 2) { g2.fillStyle = 'rgba(0,0,0,.17)'; g2.fill(); }
            if (sel === s) { g2.lineWidth = 2.5; g2.strokeStyle = tema.tinta; g2.stroke(); }
            g2.fillStyle = '#fff'; const my = y + (FH - 3) / 2 + .5;
            if (!(w > 24 && pegado(s.t, FU, a, b, my))) { const t = ancho(s.t, FU), sig = c.s[n + 1] ? px(c.s[n + 1].a) : 1e9; if (w < t && sig - b > t + 10) { g2.fillStyle = tema.tinta; g2.font = FU; g2.fillText(s.t, b + 5, my); } }
          });
        }
      }
      // el reino se parte en dos
      const [j, i] = [D.grupos[0].c[0], D.grupos[0].c[1]], xs = px(ux(-931)), an = Math.min(26, 60 * k);
      if (xs > -40 && xs < W + 40) { g2.strokeStyle = i.col; g2.lineWidth = 6; g2.lineCap = 'round'; g2.beginPath(); g2.moveTo(xs - an, T + j.y + 9); g2.bezierCurveTo(xs - an * .2, T + j.y + 9, xs - an * .8, T + i.y + 9, xs + 3, T + i.y + 9); g2.stroke(); }
      g2.restore();
    }
    // eje
    for (const e of D.eras) {
      const a = Math.max(0, px(e.a)), b = Math.min(W, px(e.b)); if (b <= a) continue;
      g2.fillStyle = e.v[4]; g2.fillRect(a, ejeY, b - a + .6, ejeH);
      g2.fillStyle = '#fff'; pegado(e.n, ('700 13px ' + LETRA), a, b, ejeY + 14) || pegado(e.c, ('700 11.5px ' + LETRA), a, b, ejeY + 14, 3);
    }
    marcas(ejeY);
    if (sel) {
      const alt = sel.alt || (sel.c && sel.c.s ? [sel.y0, sel.y1] : null);
      if (alt) { const a = px(ux(alt[0])), b = px(ux(alt[1])); g2.fillStyle = '#ffd05c'; g2.fillRect(a, ejeY - 4, Math.max(3, b - a), 5); }
      if (sel.el) { const x = px(sel.u); g2.fillStyle = '#ffd05c'; g2.fillRect(x - 1, ejeY + ejeH, 2, H); }
      if (sel.vida) { const a = px(sel.a), b = px(sel.b); g2.fillStyle = '#ffd05c'; g2.fillRect(a, ejeY - 4, b - a, 5); }
    }
    for (const e of mun) { const x = px(e.u); if (x < -9 || x > W + 9) continue; g2.fillStyle = e === sel ? '#ffd05c' : '#fff'; g2.globalAlpha = e.on || e === sel ? 1 : .5; g2.beginPath(); g2.moveTo(x - 5, ejeY + ejeH); g2.lineTo(x, ejeY + ejeH - 6); g2.lineTo(x + 5, ejeY + ejeH); g2.fill(); }
    for (const e of evs) { const x = px(e.u); if (x < -9 || x > W + 9) continue; g2.fillStyle = e === sel ? '#ffd05c' : '#fff'; g2.globalAlpha = e.on || e === sel ? 1 : .55; g2.beginPath(); g2.arc(x, ejeY, e === sel ? 6 : e.on ? 4 : 2.5, 0, 7); g2.fill(); } g2.globalAlpha = 1;
    // personajes
    const m = tam;
    for (const e of evs) {
      const x = px(e.u), on = (k >= e.k * .999 || e === sel) && x > -m && x < W + m && base > -20;
      if (on !== e.on) { e.on = on; e.el.hidden = !on; if (on && !e.hecho) { pintarDib(e.d, e.id); e.hecho = 1; } }
      if (on) e.el.style.transform = `translate3d(${(x - (tam + 14) / 2).toFixed(1)}px,${(12 + e.fila * filaH - sy).toFixed(1)}px,0)`;
    }
    const yM = ejeH + base + 22;
    for (const e of mun) {
      const x = px(e.u), on = (k >= e.k * .999 || e === sel) && x > -m && x < W + m && yM < H && yM + altoM > ejeY;
      if (on !== e.on) { e.on = on; e.el.hidden = !on; if (on && !e.hecho) { pintarDib(e.d, e.id); e.hecho = 1; } }
      if (on) e.el.style.transform = `translate3d(${(x - tamM / 2 - 13).toFixed(1)}px,${yM.toFixed(1)}px,0)`;
    }
    capa2.style.clipPath = `inset(${Math.min(H, ejeY + ejeH)}px 0 0 0)`;
    arcos(ejeY);
    capa.style.clipPath = `inset(0 0 ${Math.max(0, H - ejeY)}px 0)`;
    let act = 0; D.eras.forEach((e, i) => { if (cx >= e.a) act = i; });
    if (act !== chipOn) { chipOn = act; chips.forEach((c, i) => c.setAttribute('aria-pressed', i === act)); const c = chips[act]; barra.scrollTo({ left: c.offsetLeft - barra.clientWidth / 2 + c.offsetWidth / 2, behavior: quieto ? 'auto' : 'smooth' }); }
  }
  // --- ecos: arcos que unen un suceso con otro que lo recuerda
  let verEcos = false, tArco = 0, sucio = false;
  const TONOS = ['#ffd05c', '#ff9d7a', '#8fe0c8', '#b9c8ff', '#f7b3dc', '#d5f08a'];
  const visEcos = () => verEcos ? ecos : sel && sel.el && !viaje ? ecos.filter(q => q.a === sel || q.b === sel) : [];
  const forma = (q, y) => { const a = px(q.a.u), b = px(q.b.u), rx = Math.max(6, Math.abs(b - a) / 2); return { m: (a + b) / 2, rx, ry: Math.min(y - 14, 26 + rx * Math.max(.8, (y - 40) / W * 2.3)), a, b }; };
  function arcos(ejeY) {
    const l = visEcos(); if (!l.length && !sucio) return;
    g3.setTransform(dpr, 0, 0, dpr, 0, 0); g3.clearRect(0, 0, W, H); sucio = l.length > 0; if (!sucio || ejeY < 40) return;
    const f = quieto ? 1 : lim((performance.now() - tArco) / 900, 0, 1), q1 = 1 - (1 - f) ** 3;
    g3.lineCap = 'round';
    l.forEach(q => {
      const s = forma(q, ejeY); if (Math.max(s.a, s.b) < -20 || Math.min(s.a, s.b) > W + 20 || s.ry < 8) return;
      const suyo = sel && (q.a === sel || q.b === sel), der = (sel === q.b ? s.a > s.b : s.b > s.a);
      const traza = () => { g3.beginPath(); der ? g3.ellipse(s.m, ejeY, s.rx, s.ry, 0, Math.PI, Math.PI + Math.PI * q1) : g3.ellipse(s.m, ejeY, s.rx, s.ry, 0, 0, -Math.PI * q1, true); };
      g3.globalAlpha = sel && sel.el && verEcos && !suyo ? .25 : 1;
      traza(); g3.lineWidth = suyo ? 6 : 4.5; g3.strokeStyle = 'rgba(43,32,35,.55)'; g3.stroke();
      traza(); g3.lineWidth = suyo ? 3.2 : 2.2; g3.strokeStyle = TONOS[ecos.indexOf(q) % TONOS.length]; g3.stroke();
      for (const x of [s.a, s.b]) { g3.beginPath(); g3.arc(x, ejeY, 4.5, 0, 7); g3.fillStyle = g3.strokeStyle; g3.fill(); }
    });
    g3.globalAlpha = 1; if (f < 1) pedir();
  }
  function ponerEcos(v) { verEcos = v; bEcos.setAttribute('aria-pressed', v); marco.classList.toggle('ecos', v); tArco = performance.now(); quitarAyuda(); if (v) { cerrar(); aviso('Cada arco une un suceso con otro que lo recuerda. Toca uno.'); volar(U / 2, k0, 0); } else pedir(); }
  let tAviso = 0;
  function aviso(t) { ayuda.textContent = t; ayuda.classList.remove('lin-fuera'); clearTimeout(tAviso); tAviso = setTimeout(quitarAyuda, 5000); }

  // --- recorrido automático por los sucesos principales
  const RUTA = evs.filter(e => e.p === 1); let viaje = null;
  const barraV = crear('div', 'viaje', null, marco); barraV.hidden = true;
  const avance = crear('i', 'avance', null, crear('div', 'pista', null, barraV));
  boton('‹', 'Anterior', () => { if (viaje) { viaje.n = Math.max(0, viaje.n - 2); parada(); } }, barraV);
  const bPausa = boton('Pausa', 'Pausar el recorrido', () => viaje && (viaje.t ? pausar() : parada()), barraV); bPausa.className = 'txt';
  boton('›', 'Siguiente', () => viaje && parada(), barraV);
  boton('Salir', 'Salir del recorrido', () => { cerrar(); volar(U / 2, k0, 0); }, barraV).className = 'txt';
  function iniciarViaje() { if (verEcos) ponerEcos(false); viaje = { n: 0, t: 0 }; marco.classList.add('cine'); barraV.hidden = false; parada(); bPausa.focus({ preventScroll: true }); }
  function parada() {
    clearTimeout(viaje.t); if (viaje.n >= RUTA.length) { cerrar(); volar(U / 2, k0, 0); return; }
    const e = RUTA[viaje.n++]; bPausa.textContent = 'Pausa'; avance.style.width = viaje.n / RUTA.length * 100 + '%';
    abrir(e, 1500); viaje.t = setTimeout(parada, 3600 + e.txt.length * 48);
  }
  function pausar() { if (!viaje || !viaje.t) return; clearTimeout(viaje.t); viaje.t = 0; bPausa.textContent = 'Seguir'; }
  function finViaje() { if (!viaje) return; clearTimeout(viaje.t); viaje = null; marco.classList.remove('cine'); barraV.hidden = true; }

  let chipOn = -1, guias = [], textos = [];
  const PASOS = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  const FM = ('500 11px ' + LETRA);
  function calcular() { // años redondos que caben; las mismas marcas guían el eje y los carriles
    const xs = []; textos = []; let ult = -1e9;
    for (let i = 1; i < E.length; i++) {
      const [ya, a] = E[i - 1], [yb, b] = E[i], x0 = px(a), x1 = px(b); if (x1 < -60 || x0 > W + 60) continue;
      if (i === 1) { // el relato de los orígenes no da años antes de Cristo, sino vidas: se cuenta desde Adán
        if (x1 - x0 < 330) { ult = Math.max(x0, 0) + 62; continue; }
        const an = (x1 - x0) / 2190, paso = [50, 100, 200, 500].find(p => p * an >= 118) || 1000;
        for (let n = paso; n < 2190; n += paso) { const x = x0 + n * an, t = n + ' desde Adán', w = ancho(t, FM); if (x + w / 2 > x1 - 4 || x < -60 || x > W + 60) continue; xs.push(x); textos.push([t, x, w]); }
        ult = x1; continue;
      }
      const pa = (x1 - x0) / (yb - ya), paso = PASOS.find(p => p * pa >= 74) || 500;
      for (let y = Math.ceil(ya / paso) * paso; y < yb; y += paso) {
        const x = px(ux(y)), t = y === 0 ? '1 d. C.' : anio(y), w = ancho(t, FM);
        if (x - w / 2 < ult + 8) continue; ult = x + w / 2; if (ult < 0 || x - w / 2 > W) continue; xs.push(x); textos.push([t, x, w]);
      }
    }
    return xs;
  }
  function marcas(ejeY) {
    g2.fillStyle = '#fff'; g2.font = FM;
    const a = px(0), b = px(E[1][1]); if (b > 0 && b - a < 330) pegado('Sin fecha', FM, a, b, ejeY + 34);
    for (const [t, x, w] of textos) { g2.fillRect(Math.round(x), ejeY + 21, 1, 6); g2.fillText(t, x - w / 2, ejeY + 35); }
  }

  // --- movimiento
  let anim = 0;
  const parar = () => { cancelAnimationFrame(anim); anim = 0; };
  function volar(c, kk, s = sy, ms = 650) {
    parar(); kk = lim(kk, k0, kM); if (quieto) { cx = c; k = kk; sy = s; return pedir(); }
    const c0 = cx, ka = k, s0 = sy, t0 = performance.now();
    const paso = t => {
      const f = lim((t - t0) / ms, 0, 1), q = f < .5 ? 4 * f ** 3 : 1 - (2 - 2 * f) ** 3 / 2;
      k = ka * (kk / ka) ** q;
      // que el centro avance al ritmo del zoom
      const z = Math.abs(kk - ka) < 1e-6 ? q : (1 / ka - 1 / k) / (1 / ka - 1 / kk);
      cx = c0 + (c - c0) * z; sy = s0 + (s - s0) * q; pintar(); anim = f < 1 ? requestAnimationFrame(paso) : 0;
    };
    anim = requestAnimationFrame(paso);
  }
  function zoomEn(f, x) { const u = cx + (x - W / 2) / k; k = lim(k * f, k0, kM); cx = u - (x - W / 2) / k; pedir(); }
  const zoomBoton = f => volar(sel && sel.el ? sel.u + desvio(k * f) : cx, k * f, sy, 320);
  const desvio = kk => W >= 900 && !ficha.hidden ? 190 / kk : 0;
  function irEra(e) { cerrar(); const a = ux(e.y0), b = ux(e.y1); volar((a + b) / 2, (W - 20) / (b - a), 0); }

  const pun = new Map(); let movido = false, ini = null, vel = [0, 0], tult = 0;
  lienzo.addEventListener('pointerdown', ev => {
    pausar();
    if (ev.button) return; parar(); pun.set(ev.pointerId, [ev.clientX, ev.clientY]); if (pun.size === 1) { movido = false; ini = [ev.clientX, ev.clientY]; vel = [0, 0]; } tult = ev.timeStamp;
  });
  const mover = ev => {
    const p = pun.get(ev.pointerId); if (!p) return;
    const q = [ev.clientX, ev.clientY], izq = lienzo.getBoundingClientRect().left;
    if (!movido) { if (pun.size < 2 && Math.hypot(q[0] - ini[0], q[1] - ini[1]) < 7) return; movido = true; quitarAyuda(); lienzo.classList.add('arr'); pun.forEach((_, id) => { try { lienzo.setPointerCapture(id); } catch { } }); }
    if (pun.size === 1) {
      const dx = q[0] - p[0], dy = q[1] - p[1], dt = Math.max(1, ev.timeStamp - tult);
      cx -= dx / k; sy -= dy; vel = [vel[0] * .6 + dx / dt * .4, vel[1] * .6 + dy / dt * .4]; tult = ev.timeStamp;
    } else {
      const o = [...pun].find(([id]) => id !== ev.pointerId)[1];
      const d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(q[0] - o[0], q[1] - o[1]);
      cx -= (q[0] - p[0]) / 2 / k; if (d0 > 8) zoomEn(d1 / d0, (q[0] + o[0]) / 2 - izq); vel = [0, 0];
    }
    pun.set(ev.pointerId, q); pedir();
  };
  const soltar = ev => {
    if (!pun.delete(ev.pointerId)) return; if (pun.size) { vel = [0, 0]; return; } lienzo.classList.remove('arr');
    if (movido) { setTimeout(() => { movido = false; }, 0); if (!quieto && ev.timeStamp - tult < 60 && Math.hypot(...vel) > .15) { let t0 = performance.now(); const paso = t => { const dt = Math.min(40, t - t0); t0 = t; cx -= vel[0] * dt / k; sy -= vel[1] * dt; const f = .995 ** dt; vel = [vel[0] * f, vel[1] * f]; pintar(); anim = Math.hypot(...vel) > .02 ? requestAnimationFrame(paso) : 0; }; anim = requestAnimationFrame(paso); } }
  };
  lienzo.addEventListener('pointermove', mover); lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar);
  lienzo.addEventListener('wheel', ev => {
    ev.preventDefault(); parar(); quitarAyuda(); pausar();
    const u = ev.deltaMode === 1 ? 18 : 1;
    if (ev.shiftKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) { cx += (ev.deltaX || ev.deltaY) * u / k; pedir(); }
    else zoomEn(Math.exp(-lim(ev.deltaY * u, -120, 120) * (ev.ctrlKey ? .01 : .0022)), ev.clientX - lienzo.getBoundingClientRect().left);
  }, { passive: false });
  lienzo.addEventListener('keydown', ev => {
    const t = { ArrowRight: [60, 0], ArrowLeft: [-60, 0], ArrowDown: [0, 50], ArrowUp: [0, -50] }[ev.key];
    if (t) { cx += t[0] / k; sy += t[1]; pedir(); } else if (ev.key === '+') zoomBoton(1.6); else if (ev.key === '-') zoomBoton(1 / 1.6); else return;
    ev.preventDefault();
  });
  marco.addEventListener('keydown', ev => { if (!visor.hidden) { if (ev.key === 'Escape') cerrarVisor(); else if (ev.key === 'ArrowRight') pasar(1); else if (ev.key === 'ArrowLeft') pasar(-1); else return; ev.preventDefault(); ev.stopPropagation(); return; }
    if (ev.key === 'Escape') { if (!seres.hidden) { if (seres.querySelector('.atras')) seres.querySelector('.atras').click(); else { cerrarSeres(); lienzo.focus({ preventScroll: true }); } } else if (!galeria.hidden) { cerrarGaleria(); lienzo.focus({ preventScroll: true }); } else if (!ficha.hidden) cerrar(); } });
  lienzo.addEventListener('click', ev => {
    if (movido || ev.target.closest('.ev')) return;
    const r = lienzo.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, base = escena - sy;
    if (viaje) return;
    if (verEcos && y < base) { const h = ecos.map(q => { const s = forma(q, Math.max(0, base)); return [Math.abs(Math.hypot((x - s.m) / s.rx, (y - base) / s.ry) - 1) * Math.min(s.rx, s.ry), q]; }).sort((a, b) => a[0] - b[0])[0]; if (h && h[0] < 16) return abrirEco(h[1]); }
    if (y > Math.max(0, base) + ejeH && y < base + ejeH + altoM) return cerrar();
    if (x < px(uFin0) && px(uFin0) > 170) { const v = D.vidas[Math.floor((y - base - ejeH - altoM - YV + 1) / FV)]; if (v && y > ejeH) return abrirVida(v); }
    else if (y > Math.max(0, base) + ejeH) for (const c of carriles) { const cy = base + ejeH + c.y; if (y >= cy - 2 && y < cy + FH) { const s = c.s.filter(s => x >= px(s.a) - 5 && x <= px(s.b) + 5).sort((p, q) => Math.abs((px(p.a) + px(p.b)) / 2 - x) - Math.abs((px(q.a) + px(q.b)) / 2 - x))[0]; if (s) return abrirFranja(s); } }
    cerrar();
  });
  const quitarAyuda = () => ayuda.classList.add('lin-fuera'); const tAyuda = setTimeout(quitarAyuda, 6000);

  // --- fotos reales: se piden solo cuando se van a ver
  const REL = { h: 'Hallazgo', l: 'El lugar', t: 'Según la tradición', d: 'Se discute', e: 'De su época', p: 'Es posterior', r: 'Reconstrucción', i: 'Imaginado después' };
  const pedidas = new Map(); let vivo = true;
  const urlFoto = n => { if (!pedidas.has(n)) { const p = ctx.imagen(n); pedidas.set(n, p); p.catch(() => pedidas.delete(n)); } return pedidas.get(n); };
  const cerca = new IntersectionObserver(l => l.forEach(q => { if (q.isIntersecting) { cerca.unobserve(q.target); cargar(q.target); } }), { rootMargin: '250px' });
  const cargar = i => urlFoto(i.dataset.n).then(u => { if (!vivo) return; i.src = u; i.decode().catch(() => { }).then(() => i.classList.add('ya')); }).catch(() => { i.alt = 'No se pudo cargar la foto'; i.classList.add('ya'); });
  function imagen(f, padre) { const i = crear('img', null, null, padre); i.alt = f.t; i.width = f.w; i.height = f.h; i.dataset.n = f.n; cerca.observe(i); return i; }
  const credito = (f, p) => { const c = crear('div', 'credito', 'Foto: ' + (f.a || 'autor desconocido') + ' · ', p); const li = (t, u) => { if (/^https:\/\//.test(u || '')) { const a = crear('a', null, t, c); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; } else c.append(t); }; li(f.l, f.lu); c.append(' · '); li('Wikimedia Commons', f.p); c.append(' · reducida'); return c; };
  const etiqueta = (f, p) => crear('span', 'rel r-' + f.r, REL[f.r], p);
  function tira(e, p) {
    if (!e.fotos) return; crear('div', 'sub2', e.fotos.some(f => f.r === 'i') ? (e.fotos.length > 1 ? `Imágenes (${e.fotos.length})` : 'Imagen') : e.fotos.length > 1 ? `Fotos reales (${e.fotos.length})` : 'Foto real', p);
    const t = crear('div', 'tira', null, p);
    for (const f of e.fotos) { const b = boton('', 'Ampliar: ' + f.t, () => ampliar(f, e.fotos), t); b.className = 'foto'; const m = crear('span', 'marcof', null, b); imagen(f, m); etiqueta(f, m); crear('b', null, f.t, b); crear('span', 'lin-pie', f.x, b); }
  }
  // visor a pantalla completa
  const visor = crear('section', 'visor', null, marco); visor.hidden = true; visor.tabIndex = -1; visor.setAttribute('role', 'dialog'); let antes = null, lista = [], cual = 0;
  function ampliar(f, l) { antes = antes || document.activeElement; lista = l; cual = l.indexOf(f); verFoto(); }
  function verFoto() {
    const f = lista[cual]; visor.replaceChildren(); visor.hidden = false; visor.setAttribute('aria-label', f.t);
    const g = crear('div', 'grande', null, visor); imagen(f, g);
    const p = crear('div', 'texto', null, visor), h = crear('div', 'titulo', f.t, p); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); etiqueta(f, p); crear('div', 'cuerpo', f.x, p); credito(f, p);
    const b = crear('div', 'botones', null, p);
    if (lista.length > 1) { boton('‹', 'Foto anterior', () => pasar(-1), b); boton('›', 'Foto siguiente', () => pasar(1), b); }
    if (!galeria.hidden) f.evs.slice(0, 2).forEach(e => { const q = boton('Ver «' + e.t + '»', 'Ir en la línea a ' + e.t, () => { cerrarVisor(); cerrarGaleria(); abrir(e); }, b); q.className = 'ir'; });
    if (!galeria.hidden && !f.evs.length) (f.seg || []).slice(0, 2).forEach(s => { const q = boton('Ver «' + s.t + '»', 'Ir en la línea a ' + s.t, () => { cerrarVisor(); cerrarGaleria(); abrirFranja(s); }, b); q.className = 'ir'; });
    boton('×', 'Cerrar la foto', cerrarVisor, visor).className = 'x'; visor.scrollTop = 0; visor.focus({ preventScroll: true });
    const s = lista[(cual + 1) % lista.length]; if (s !== f) urlFoto(s.n).catch(() => { });
  }
  const pasar = d => { cual = (cual + d + lista.length) % lista.length; verFoto(); };
  function cerrarVisor() { visor.hidden = true; if (antes && antes.isConnected) antes.focus({ preventScroll: true }); antes = null; }
  let x0v = null; visor.addEventListener('pointerdown', ev => { x0v = [ev.clientX, ev.clientY]; }); visor.addEventListener('pointerup', ev => { if (x0v && lista.length > 1 && Math.abs(ev.clientX - x0v[0]) > 60 && Math.abs(ev.clientY - x0v[1]) < 60) pasar(ev.clientX < x0v[0] ? 1 : -1); x0v = null; });
  // galería por épocas
  const galeria = crear('section', 'galeria', null, marco); galeria.hidden = true; galeria.tabIndex = -1; galeria.setAttribute('aria-label', 'Ruinas y hallazgos');
  const FIL = [['Todas', 'hltdepri'], ['Hallazgos', 'h'], ['Lugares', 'l'], ['Según la tradición', 't'], ['Se discuten', 'd'], ['De su época', 'e'], ['Posteriores y reconstruidas', 'pri']]; let filtro = 0;
  function abrirGaleria() { cerrar(); galeria.hidden = false; pintarGaleria(); galeria.focus({ preventScroll: true }); ctx.ponerSub('fotos'); }
  function cerrarGaleria() { if (galeria.hidden) return; galeria.hidden = true; ctx.ponerSub(''); }
  function pintarGaleria() {
    galeria.replaceChildren(); galeria.scrollTop = 0; const cab = crear('div', 'cabg', null, galeria), h = crear('div', 'titulo', 'Ruinas y hallazgos', cab); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2');
    boton('×', 'Cerrar las fotos', () => { cerrarGaleria(); lienzo.focus({ preventScroll: true }); }, cab).className = 'x';
    crear('div', 'nota', 'Fotos reales, por orden de época. La etiqueta de cada una dice si es un hallazgo, un lugar señalado por la tradición, algo que se discute o un retrato imaginado siglos después.', galeria);
    const fi = crear('div', 'filtros', null, galeria); FIL.forEach((f, i) => { const n = F.filter(q => f[1].includes(q.r)).length; if (!n) return; const b = boton(`${f[0]} ${n}`, `${f[0]}: ${n} fotos`, () => { filtro = i; pintarGaleria(); const q = galeria.querySelector('.filtros [aria-pressed=true]'); q.scrollIntoView({ block: 'nearest', inline: 'center' }); galeria.scrollTop = 0; q.focus({ preventScroll: true }); }, fi); b.setAttribute('aria-pressed', i === filtro); });
    const l = F.filter(q => FIL[filtro][1].includes(q.r)).sort((a, b) => a.y - b.y);
    for (const e of D.eras) {
      const s = l.filter(q => q.era === e.id); if (!s.length) continue;
      const t = crear('div', 'eraf', null, galeria); crear('i', null, null, t).style.background = e.col[2]; t.append(e.n);
      const r = crear('div', 'reja', null, galeria);
      for (const f of s) { const b = boton('', 'Ampliar: ' + f.t, () => ampliar(f, l), r); b.className = 'foto'; const m = crear('span', 'marcof', null, b); imagen(f, m); etiqueta(f, m); crear('b', null, f.t, b); crear('span', 'lin-pie', f.pie, b); }
    }
  }

  // --- seres: lo que dice el texto y lo que pone el dibujo
  const seres = crear('section', 'galeria seres', null, marco); seres.hidden = true; seres.tabIndex = -1; seres.setAttribute('aria-label', 'Ángeles, gigantes y bestias');
  const dibSer = (q, p) => { const i = crear('img', null, null, p); i.alt = ''; i.width = q.w; i.height = q.h; i.dataset.n = 's-' + q.id + '.webp'; cerca.observe(i); return i; };
  function cerrarSeres() { if (seres.hidden) return; seres.hidden = true; ctx.ponerSub(''); }
  function cabSeres(t, volver) {
    seres.replaceChildren(); seres.scrollTop = 0; const cab = crear('div', 'cabg', null, seres);
    if (volver) boton('‹', 'Volver a todos los seres', volver, cab).className = 'x atras';
    const h = crear('div', 'titulo', t, cab); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2');
    boton('×', 'Cerrar', () => { cerrarSeres(); lienzo.focus({ preventScroll: true }); }, cab).className = 'x';
  }
  function abrirSeres(vuelta) {
    cerrar(); seres.hidden = false; cabSeres('Ángeles, gigantes y bestias'); ctx.ponerSub('seres');
    crear('div', 'nota', 'Dibujados a partir de los versículos, no de la imagen más conocida. Toca uno para ver qué sale del texto y qué es imaginado.', seres);
    for (const g in Q.g) {
      const l = Q.l.filter(q => q.g === g); if (!l.length) continue; crear('div', 'eraf', Q.g[g], seres); const r = crear('div', 'reja', null, seres);
      for (const q of l) { const b = boton('', q.t, () => abrirSer(q), r); b.className = 'foto ser'; b.dataset.s = q.id; dibSer(q, crear('span', 'marcos', null, b)); crear('b', null, q.t, b); crear('span', 'lin-pie', D.nom[q.pas[0][0]] + ' ' + q.pas[0][1].replace(/-/g, '–'), b); }
    }
    const b = vuelta && seres.querySelector(`[data-s="${vuelta}"]`); if (b) { b.scrollIntoView({ block: 'center' }); b.focus({ preventScroll: true }); } else seres.focus({ preventScroll: true });
  }
  function abrirSer(q) {
    cerrar(); seres.hidden = false; cabSeres(q.t, () => abrirSeres(q.id)); ctx.ponerSub('ser-' + q.id);
    const c = crear('div', 'unser', null, seres); dibSer(q, crear('div', 'marcos', null, c)); const p = crear('div', null, null, c);
    crear('div', 'lin-cita', q.q, p);
    const li = (t, l) => { crear('div', 'sub2', t, p); const u = crear('ul', 'rasgos', null, p); l.forEach(x => crear('li', null, x, u)); };
    li('Lo que dice el texto', q.si); li('Lo que no dice, o se discute', q.no); enlaces([], p, q.pas);
    const ev = q.ev.map(i => porId.get(i)).filter(Boolean); if (ev.length) { crear('div', 'sub2', 'En la línea del tiempo', p); const s = crear('div', 'lin-saltos', null, p); ev.forEach(e => { const b = boton('', 'Ver en la línea: ' + e.t, () => { cerrarSeres(); abrir(e); }, s); const d = crear('span', 'mini', null, b); d.style.background = eraPor.get(e.era).col[1]; pintarDib(d, e.id); const x = crear('span', null, null, b); crear('b', null, e.t, x); crear('span', 'mot', e.f, x); }); }
    crear('div', 'nota', 'Dibujo generado con inteligencia artificial (Gemini). Es una recreación. Cita: Reina-Valera 1909 con ortografía actualizada.', p); seres.focus({ preventScroll: true });
  }
  const tiraSeres = (e, p) => { const l = Q.l.filter(q => q.ev.includes(e.id)); if (!l.length) return; crear('div', 'sub2', 'Cómo lo describe el texto', p); const t = crear('div', 'tseres', null, p); for (const q of l) { const b = boton('', q.t, () => abrirSer(q), t); dibSer(q, b); crear('span', null, q.t, b); } };

  // --- ficha
  // «En la Biblia»: cada pasaje, con enlace al capítulo si ese libro tiene estudio
  function enlaces(r, p, b) {
    const vistos = new Set();
    const lista = (t, xs) => { if (!xs.length) return; crear('div', 'sub2', t, p); const caja = crear('div', 'estudios', null, p); for (const [txt, h] of xs) { const a = crear(h ? 'a' : 'span', null, txt, caja); if (h) a.href = h; } };
    const pas = (b || []).map(([l, v]) => { const c = parseInt(v), z = v.match(/-(\d+):/); vistos.add(l + c); if (z) vistos.add(l + z[1]); return [((D.nom && D.nom[l]) || nombres.get(l) || l) + ' ' + v.replace(/-/g, '–'), ctx.enlace(l, c)]; });
    lista('En la Biblia', pas);
    if (pas.some(x => x[1])) crear('div', 'pie2', 'Toca un pasaje para leer el estudio de ese capítulo.', p);
    lista(pas.length ? 'Otros estudios relacionados' : 'Leer el estudio', r.filter(([l, c]) => !vistos.has(l + c) && nombres.get(l) && ctx.enlace(l, c)).map(([l, c]) => [nombres.get(l) + ' ' + c, ctx.enlace(l, c)]));
  }
  // «Más detalles» y los versículos citados tal cual
  function detalle(e) {
    if (e.de) { crear('div', 'sub2', 'Más detalles', ficha); const u = crear('ul', 'rasgos', null, ficha); e.de.forEach(x => { if (!Array.isArray(x)) return crear('li', null, x, u); const i = crear('li', null, x[0] + ' ', u), a = crear('a', 'fdet', x[1], i); a.href = x[2]; a.target = '_blank'; a.rel = 'noopener'; }); }
    if (!e.ci) return; crear('div', 'sub2', 'Lo que dice la Biblia', ficha);
    for (const [l, v, t] of e.ci) { const q = crear('blockquote', 'verso', null, ficha), h = ctx.enlace(l, parseInt(v)); crear('p', null, '«' + t.replace(/[:;,]$/, '') + '»', q); const c = crear(h ? 'a' : 'cite', 'ref', ((D.nom && D.nom[l]) || nombres.get(l) || l) + ' ' + v.replace(/-/g, '–'), q); if (h) c.href = h; }
    crear('div', 'pie2', 'Reina-Valera 1909 con ortografía actualizada.', ficha);
  }
  // «De dónde sale la fecha»: artículo, qué dice, y lo que no se pudo comprobar
  function fuentes(o, p) {
    const fu = (o.fu || []).map(q => D.fuentes && D.fuentes[q]).filter(Boolean); if (!fu.length && !o.nv) return;
    crear('div', 'sub2', 'De dónde sale la fecha', p); const u = crear('ul', 'fuentes', null, p);
    if (o.pas && /^(Se coloca aquí|Solo lo cuenta)/.test(o.nota || '')) crear('li', null, 'El lugar en la línea sale del orden del relato bíblico. Los artículos de abajo hablan de la época, no de este suceso.', u);
    const pon = (q, [n, d, s, r]) => {
      const l = crear('li', null, null, q), st = D.sitios && D.sitios[s], a = crear('a', null, n, l);
      a.href = st ? st[1] + r : 'https://en.wikipedia.org/wiki/' + encodeURIComponent(n.replace(/ /g, '_')); a.target = '_blank'; a.rel = 'noopener noreferrer';
      if (!st) a.lang = 'en'; else crear('span', 'sitio', st[0], l); crear('span', null, d, l);
    };
    const otras = fu.filter(x => x.length > 2), wiki = fu.filter(x => x.length < 3); otras.forEach(x => pon(u, x));
    if (wiki.length) { const w = otras.length ? crear('details', 'wiki', null, p) : p; if (otras.length) crear('summary', null, 'También en Wikipedia (' + wiki.length + ')', w); const q = otras.length ? crear('ul', 'fuentes', null, w) : u; wiki.forEach(x => pon(q, x)); }
    if (o.nv) { const l = crear('li', 'nv', null, u); crear('b', null, 'Sin comprobar', l); crear('span', null, o.nv, l); }
  }
  function cabecera(dib, color, titulo, fecha) {
    ficha.replaceChildren(); const cab = crear('div', 'cab', null, ficha);
    if (dib) { const d = crear('div', 'gran', null, cab); d.style.background = color; pintarDib(d, dib); }
    const t = crear('div', 'tit', null, cab); const h = crear('div', 'titulo', titulo, t); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); if (fecha) crear('div', 'fecha', fecha, t);
    const x = boton('×', 'Cerrar', () => { const s = sel; cerrar(); if (s && s.el) s.el.focus({ preventScroll: true }); }, cab); x.className = 'x'; return t;
  }
  function mostrar() { ficha.hidden = false; ficha.scrollTop = 0; quitarAyuda(); marco.classList.add('con'); tArco = performance.now(); if (!viaje) ficha.focus({ preventScroll: true }); }
  const cosMapa = Math.cos(33 * Math.PI / 180) * 10, REF = ['jer', 'bab', 'rom', 'ate', 'nin', 'egi', 'dam', 'ant', 'ur'];
  function mapa(l) {
    const q = D.lugares[l]; if (!q) return; const [n, lat, lon, dudoso] = q, C = D.costa;
    crear('div', 'sub2', 'Dónde: ' + n + (dudoso ? ' (lugar discutido)' : ''), ficha);
    const s = document.createElementNS(NS, 'svg'), pt = (la, lo) => [(lo - 8) * cosMapa, (46 - la) * 10], [x, y] = pt(lat, lon), w = 150, h = 84;
    const vx = lim(x - w / 2, 0, C.w - w), vy = lim(y - h / 2, 0, C.h - h);
    s.setAttribute('viewBox', `${vx} ${vy} ${w} ${h}`); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Mapa: ' + n); s.setAttribute('class', 'mapa');
    const pon = (tag, at, t, clase) => { const e = document.createElementNS(NS, tag); for (const a in at) e.setAttribute(a, at[a]); if (t) e.textContent = t; if (clase) e.setAttribute('class', clase); s.append(e); return e; };
    pon('path', { d: C.d, 'fill-rule': 'evenodd' }, null, 'tierra');
    const lado = x > vx + w * .62, tx = x + (lado ? -5 : 5), ocup = [[x, y, n.length * 3.6 + 8]];
    for (const r of REF) { const z = D.lugares[r]; if (!z || r === l) continue; const [a, b] = pt(z[1], z[2]); if (a < vx + 3 || a > vx + w - 24 || b < vy + 6 || b > vy + h - 4 || ocup.some(o => Math.abs(b - o[1]) < 8 && Math.abs(a - o[0]) < o[2] + 12)) continue; ocup.push([a, b, z[0].length * 3]); pon('circle', { cx: a, cy: b, r: 1.1 }, null, 'ref'); pon('text', { x: a + 2.6, y: b + 1.8 }, z[0], 'ref'); }
    pon('circle', { cx: x, cy: y, r: 7 }, null, 'onda'); pon('circle', { cx: x, cy: y, r: 2.7 }, null, 'punto'); pon('text', { x: tx, y: y + 2.4, 'text-anchor': lado ? 'end' : 'start' }, n, 'aqui');
    ficha.append(s);
  }
  const salto = (e, t, p) => { const b = boton('', e.t + '. ' + t, () => abrir(e), p); const d = crear('span', 'mini', null, b); d.style.background = eraPor.get(e.era).col[1]; pintarDib(d, e.id); const x = crear('span', null, null, b); crear('b', null, e.t, x); crear('span', 'mot', t, x); };
  function abrirEco(q) { sel = null; todos.forEach(e => e.el.classList.remove('sel')); cabecera(null, null, q.t, 'Un eco entre dos sucesos'); const c = crear('div', 'lin-saltos', null, ficha); salto(q.a, q.a.f, c); salto(q.b, q.b.f, c); enlaces([], ficha, [...(q.a.pas || []).slice(0, 2), ...(q.b.pas || []).slice(0, 2)]); mostrar(); pedir(); }
  function abrirVida(v) {
    todos.forEach(q => q.el.classList.remove('sel')); sel = v;
    cabecera({ 0: 'adan-eva', 6: 'enoc', 7: 'matusalen', 9: 'noe', 19: 'abraham' }[v.i] || 'g-profeta', D.eras[0].col[1], v.t, `Vive ${v.v} años según Génesis ${v.i < 10 ? 5 : 11}`);
    const f = v.n + v.v, co = D.vidas.filter(o => o !== v && o.n < f && o.n + o.v > v.n), lej = [co[0], co[co.length - 1]].filter(Boolean).map(o => o.t);
    crear('div', 'cuerpo', `Con las cuentas del texto, nace en el año ${v.n} desde Adán y muere en el ${f}.` + (co.length > 1 ? ` Su vida coincide con la de ${co.length} de los demás: la lista va de ${lej[0]} a ${lej[1]}.` : ''), ficha);
    if (v.v === 969) crear('div', 'cuerpo', 'Es la vida más larga de la Biblia, y termina el mismo año en que llega el diluvio.', ficha);
    crear('div', 'nota', 'Son los números del texto hebreo. La traducción griega antigua y el Pentateuco samaritano dan otros, y muchos especialistas creen que las cifras tienen un sentido simbólico.', ficha);
    enlaces([['genesis', v.i < 10 ? 5 : 11]], ficha, v.pas); fuentes(v, ficha); mostrar(); const kk = Math.max(k, k0 * 2); volar((v.a + v.b) / 2 + desvio(kk), Math.min(kk, W * .8 / (v.b - v.a)), W < 900 ? lim(escena + ejeH + altoM + YV + v.i * FV - H * .2, 0, syMax()) : sy);
  }
  function abrir(e, ms) {
    sel = e; const era = eraPor.get(e.era);
    const t = cabecera(e.id, era.col[1], e.t, e.f); if (CERT[e.c][0] !== e.f) crear('div', 'cert c-' + e.c, CERT[e.c][0], t);
    crear('div', 'cuerpo', e.txt, ficha); if (viaje) return cierre(e, ms); if (e.donde) crear('div', 'nota', 'Dónde: ' + e.donde, ficha); if (e.nota) crear('div', 'nota', e.nota, ficha); detalle(e); enlaces(e.r, ficha, e.pas); tiraSeres(e, ficha); tira(e, ficha);
    if (e.c === 'f' || e.c === 'p') {
      const v = carriles.filter(c => c.n && c.n !== 'Quién domina la región').map(c => [c, c.s.find(s => e.y >= s.y0 && e.y < s.y1)]).filter(q => q[1]);
      const vecinos = (e.m ? evs : mun).filter(q => q.c !== 's' && Math.abs(q.y - e.y) <= (e.y > -10 ? 12 : 45)).sort((a, b) => Math.abs(a.y - e.y) - Math.abs(b.y - e.y)).slice(0, e.m ? 3 : 2);
      if (vecinos.length) { crear('div', 'sub2', e.m ? 'Por esos años, en la Biblia' : 'Por esos años, en el mundo', ficha); const b = crear('div', 'lin-saltos', null, ficha); vecinos.forEach(q => salto(q, q.f, b)); }
      if (v.length) { crear('div', 'sub2', 'Al mismo tiempo', ficha); const b = crear('div', 'mismo', null, ficha); v.forEach(([c, s]) => { const q = boton('', c.n + ': ' + s.t, () => abrirFranja(s), b); crear('i', null, null, q).style.background = c.col; q.append((c.n === s.t ? '' : c.n.replace(' y los reinos griegos', '') + ': ') + s.t); }); }
    }
    const ec = ecos.filter(q => q.a === e || q.b === e);
    if (ec.length) { crear('div', 'sub2', 'Ecos: sucesos que se responden', ficha); const b = crear('div', 'lin-saltos', null, ficha); ec.forEach(q => salto(q.a === e ? q.b : q.a, q.t, b)); }
    if (e.l) mapa(e.l);
    fuentes(e, ficha);
    const L = e.m ? mun : evs, n = crear('div', 'pasos2', null, ficha), a = L[e.i - 1], b = L[e.i + 1];
    if (a) boton('‹ ' + a.t, 'Anterior: ' + a.t, () => abrir(a), n); else crear('span', null, null, n);
    if (b) boton(b.t + ' ›', 'Siguiente: ' + b.t, () => abrir(b), n);
    cierre(e, ms);
  }
  function cierre(e, ms) {
    mostrar(); if (!viaje) ctx.ponerSub(e.id);
    todos.forEach(q => q.el.classList.toggle('sel', q === e));
    const kk = Math.max(k, e.k * 1.01, k0 * 2.2); volar(e.u + desvio(kk), kk, e.m ? lim(escena + ejeH - (W < 900 ? 70 : H * .5), 0, syMax()) : W < 900 ? lim(12 + e.fila * filaH - (viaje ? 60 : 8), 0, syMax()) : 0, ms);
  }
  function abrirFranja(s) {
    todos.forEach(q => q.el.classList.remove('sel')); sel = s; const n = s.c.n;
    const id = n === 'Israel y Judá' ? (s.y0 >= -1050 && s.y1 <= -580 ? 'g-juda' : null) : n === 'Reino del norte' ? 'g-israel' : n ? 'g-imperio' : D.grupos.find(g => g.n === 'Escritos').c.includes(s.c) ? 'g-escrito' : 'g-profeta';
    const t = cabecera(id, s.c.col, s.t, s.f || (s.y0 < 0 && s.y1 < 0 ? `${Math.round(-s.y0)}-${anio(s.y1)}` : `${s.y0 < 0 ? anio(s.y0) + ' ' : Math.round(s.y0)}-${s.y0 < 0 ? ' ' : ''}${anio(s.y1)}`));
    if (n) crear('div', 'cert', n, t); if (s.txt) crear('div', 'cuerpo', s.txt, ficha); tira(s, ficha); enlaces(s.r, ficha, s.pas); fuentes(s, ficha); mostrar();
    const kk = Math.max(k, Math.min((W * .5) / Math.max(s.b - s.a, .5), k0 * 9)), m = (s.a + s.b) / 2;
    volar(m + desvio(kk), kk, W < 900 ? lim(escena + ejeH + s.c.y - H * .22, 0, syMax()) : sy);
  }
  function abrirInfo() {
    sel = null; cabecera(null, null, 'Cómo leer la línea', null);
    crear('div', 'cuerpo', 'Arriba están los sucesos de la Biblia. Al acercarte aparecen más. Debajo del eje, la banda oscura cuenta lo que pasaba a la vez en el resto del mundo. Más abajo, en paralelo, van los reyes, los pueblos de alrededor, las personas y los escritos: baja con el dedo y toca cualquiera.', ficha);
    crear('div', 'cuerpo', '«Recorrido» te lleva solo por los momentos principales. «Ecos» dibuja un arco entre cada suceso y otro que lo recuerda. En los orígenes verás las vidas de Génesis 5 y 11, una junto a otra.', ficha);
    const l = crear('div', 'leyenda', null, ficha); for (const c of 'fpds') { const q = crear('div', null, null, l); crear('span', 'cert c-' + c, CERT[c][0], q); crear('span', null, CERT[c][1], q); }
    crear('div', 'cuerpo', 'La escala cambia de una época a otra: la vida de Jesús ocupa más sitio que siglos enteros. Mira los años del eje. Los reyes siguen la cronología de Edwin Thiele, y otras propuestas varían unos diez años.', ficha);
    crear('div', 'cuerpo', 'Cada ficha trae sus referencias. «En la Biblia» da los pasajes, y si tocas uno abre su estudio. «De dónde sale la fecha» enlaza cada fuente consultada y resume lo que dice: museos, textos antiguos traducidos y enciclopedias, con Wikipedia aparte. Si dos fuentes dan años distintos, verás los dos. Lo que ninguna fuente consultada confirma lleva la marca «Sin comprobar».', ficha);
    if (F.length) crear('div', 'cuerpo', '«Fotos» reúne imágenes reales de ruinas, lugares y objetos. Los sucesos que tienen foto llevan una cámara pequeña.', ficha);
    if (Q.l.length) crear('div', 'cuerpo', '«Seres» enseña los ángeles, gigantes y bestias tal como los describe cada pasaje, y separa lo que dice el texto de lo que pone el dibujo.', ficha);
    crear('div', 'nota', D.creditos || '', ficha); mostrar(); pedir();
  }
  function cerrar() { finViaje(); if (ficha.hidden && !sel) return; sel = null; ficha.hidden = true; marco.classList.remove('con'); todos.forEach(q => q.el.classList.remove('sel')); ctx.ponerSub(''); pedir(); }

  const ro = new ResizeObserver(medir); ro.observe(lienzo);
  const quitarTema = ctx.alCambiarTema ? ctx.alCambiarTema(t => { if (t === 'claro' || t === 'oscuro') ctx.tema = t; leerTema(); pedir(); }) : null;
  medir(); pintar();
  const ini0 = porId.get(ctx.sub), ini1 = eraPor.get(ctx.sub);
  const serIni = Q.l.find(q => 'ser-' + q.id === ctx.sub);
  if (ctx.sub === 'fotos' && F.length) abrirGaleria(); else if (ctx.sub === 'seres' && Q.l.length) abrirSeres(); else if (serIni) abrirSer(serIni); else if (ini0) abrir(ini0, 1); else if (ini1) irEra(ini1);
  return () => { vivo = false; cerca.disconnect(); ro.disconnect(); if (typeof quitarTema === 'function') quitarTema(); clearTimeout(tAyuda); clearTimeout(tAviso); if (viaje) clearTimeout(viaje.t); parar(); cancelAnimationFrame(pend); };
}
