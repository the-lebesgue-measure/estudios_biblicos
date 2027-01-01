// Mapas de viajes. Sin dependencias. Todo el contenido está en datos/.
const TAU = Math.PI * 2;
const mx = (lon, lat) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];
// Recuadros de los tres relieves, en unidades de Mercator (0 a 1). `desde` es la escala a partir de la que se usa cada uno.
const RELIEVE = {
  amplio: { x0: 0.46875, y0: 0.28125, x1: 0.7265625, y1: 0.5, desde: 0 },
  mundo: { x0: 0.5234375, y0: 0.359375, x1: 0.640625, y1: 0.4296875, desde: 13000 },
  levante: { x0: 0.583984375, y0: 0.3984375, x1: 0.60546875, y1: 0.421875, desde: 24000 },
};
const CERT = {
  firme: 'Lugar localizado', probable: 'Lugar probable', discutida: 'Lugar discutido', sin: 'Sin localizar',
};
const ETIQ_FECHA = { firme: 'Fecha firme', probable: 'Fecha aproximada', discutida: 'Se discute' };
const ETIQ = { firme: 'Firme', probable: 'Probable', discutida: 'Discutida' };

const el = (tag, at = {}, ...hijos) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(at)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter(h => h != null && h !== false));
  return e;
};
const svg = (caja, dentro) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="${caja}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${dentro}</svg>`; return t.content.firstChild; };
const miles = n => String(n).replace(/\B(?=(\d{3})+$)/g, n > 9999 ? '\u202f' : '');

// Curva suave que pasa por todos los puntos.
function curva(p) {
  if (p.length < 3) return p;
  const o = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c;
    for (let k = 1; k <= 12; k++) {
      const t = k / 12, t2 = t * t, t3 = t2 * t;
      o.push([0, 1].map(j => b[j] + ((c[j] - a[j]) * t * .5) + ((a[j] * 2 - b[j] * 5 + c[j] * 4 - d[j]) * .5) * t2 + ((b[j] * 3 - a[j] - c[j] * 3 + d[j]) * .5) * t3));
    }
  }
  return o;
}
function decodifica(grupos) {
  return grupos.map(g => {
    const p = new Float64Array(g.length); let x = 0, y = 0, x0 = 9, y0 = 9, x1 = 0, y1 = 0;
    for (let i = 0; i < g.length; i += 2) {
      x += g[i]; y += g[i + 1]; p[i] = x / 2e6; p[i + 1] = y / 2e6;
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
    }
    return { p, x0, y0, x1, y1 };
  });
}
function prepara(ruta) {
  let ant = null;
  for (const p of ruta.pasos) {
    p.m = mx(...p.p);
    p.alts = (p.alt || []).map(a => ({ n: a[0], m: mx(a[1], a[2]), votos: a[3], trad: a[4] }));
    if (p.s) ant = p.d ? { m: mx(...p.d) } : null;
    if (ant) p.linea = curva([ant.m, ...(p.via || []).map(v => mx(...v)), p.m]);
    ant = p;
  }
  for (const v of ruta.variantes || []) {
    v.linea = curva(v.pts.map(q => mx(...q)));
    v.m = v.marcas.map(q => ({ m: mx(q[0], q[1]), n: q[2] }));
  }
}

function colores(tema) {
  return tema === 'oscuro'
    ? { fondo: '#000', tinta: '#fff', rojo: '#ff5a5f', costa: 'rgba(255,255,255,.34)', rio: 'rgba(255,255,255,.3)', agua: 'rgba(255,255,255,.5)', region: 'rgba(255,255,255,.55)', gris: 'rgba(255,255,255,.62)', futuro: 'rgba(255,255,255,.42)' }
    : { fondo: '#fff', tinta: '#111', rojo: '#a3151f', costa: 'rgba(0,0,0,.36)', rio: 'rgba(0,0,0,.26)', agua: 'rgba(0,0,0,.5)', region: 'rgba(0,0,0,.5)', gris: 'rgba(0,0,0,.62)', futuro: 'rgba(0,0,0,.4)' };
}

function pintaBase(g, v, W, H, C, im, lineas) {
  const X = x => (x - v.x) * v.s + W / 2, Y = y => (y - v.y) * v.s + H / 2;
  g.fillStyle = C.fondo; g.fillRect(0, 0, W, H);
  g.imageSmoothingQuality = 'high';
  for (const n of ['amplio', 'mundo', 'levante']) {
    const r = RELIEVE[n]; if (!im[n] || v.s < r.desde) continue;
    // El relieve más fino tapa al anterior: se borra antes su recuadro.
    if (n !== 'amplio') { g.fillStyle = C.fondo; g.fillRect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * v.s, (r.y1 - r.y0) * v.s); }
    g.drawImage(im[n], X(r.x0), Y(r.y0), (r.x1 - r.x0) * v.s, (r.y1 - r.y0) * v.s);
  }
  const vx0 = v.x - W / 2 / v.s, vx1 = v.x + W / 2 / v.s, vy0 = v.y - H / 2 / v.s, vy1 = v.y + H / 2 / v.s;
  const traza = gs => {
    g.beginPath();
    for (const q of gs) {
      if (q.x1 < vx0 || q.x0 > vx1 || q.y1 < vy0 || q.y0 > vy1 || (q.x1 - q.x0 + q.y1 - q.y0) * v.s < 2) continue;
      const p = q.p; let ux = X(p[0]), uy = Y(p[1]); g.moveTo(ux, uy);
      for (let i = 2; i < p.length; i += 2) {
        const x = X(p[i]), y = Y(p[i + 1]);
        if (Math.abs(x - ux) + Math.abs(y - uy) < 1.2 && i < p.length - 2) continue;
        g.lineTo(x, y); ux = x; uy = y;
      }
    }
    g.stroke();
  };
  if (lineas) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    g.lineWidth = .8; g.strokeStyle = C.costa; traza(lineas.costa);
    g.lineWidth = 1; g.strokeStyle = C.rio; traza(lineas.rios);
  }
}
function pintaLinea(g, pts, X, Y, hasta = 1) {
  g.beginPath(); g.moveTo(X(pts[0][0]), Y(pts[0][1]));
  if (hasta >= 1) { for (let i = 1; i < pts.length; i++) g.lineTo(X(pts[i][0]), Y(pts[i][1])); g.stroke(); return; }
  let total = 0; const d = [0];
  for (let i = 1; i < pts.length; i++) d.push(total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const meta = total * hasta;
  for (let i = 1; i < pts.length; i++) {
    if (d[i] <= meta) { g.lineTo(X(pts[i][0]), Y(pts[i][1])); continue; }
    const t = (meta - d[i - 1]) / (d[i] - d[i - 1] || 1);
    g.lineTo(X(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t), Y(pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t)); break;
  }
  g.stroke();
}
function encuadre(pts, W, H, m, smax) {
  let x0 = 9, y0 = 9, x1 = 0, y1 = 0;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const s = Math.min(smax, (W - m.l - m.r) / Math.max(x1 - x0, 1e-7), (H - m.t - m.b) / Math.max(y1 - y0, 1e-7));
  return { x: (x0 + x1) / 2 - (m.l - m.r) / 2 / s, y: (y0 + y1) / 2 - (m.t - m.b) / 2 / s, s };
}

export async function montar(raiz, ctx) {
  let vivo = true; const limpiar = [];
  const fin = () => { vivo = false; for (const f of limpiar.splice(0)) f(); };
  let datos;
  try { datos = await ctx.leerJSON('viajes.json'); } catch (e) {
    raiz.append(el('p', { class: 'vj-error' }, 'No se han podido cargar los mapas. Revisa la conexión y vuelve a entrar.'));
    return fin;
  }
  if (!vivo) return fin;
  datos.rutas.forEach(prepara);
  const base = { im: {}, lineas: null, tema: null, pidiendo: {} };
  const avisar = new Set(); const redibuja = () => { if (vivo) avisar.forEach(f => f()); };
  const pide = async n => {
    const tema = ctx.tema === 'oscuro' ? 'oscuro' : 'claro', clave = n + tema;
    if (base.pidiendo[clave]) return; base.pidiendo[clave] = 1;
    try {
      const i = new Image(); i.src = await ctx.imagen(`relieve-${n}-${tema}.webp`); await i.decode();
      if (vivo && (ctx.tema === 'oscuro' ? 'oscuro' : 'claro') === tema) { base.im[n] = i; redibuja(); }
    } catch (e) { /* sin relieve quedan las costas */ }
    base.pidiendo[clave] = 0;
  };
  pide('amplio');
  ctx.leerJSON('lineas.json').then(l => { base.lineas = { costa: decodifica(l.costa), rios: decodifica(l.rios) }; redibuja(); }).catch(() => {});
  const quitaTema = ctx.alCambiarTema?.(() => { base.im = {}; pide('amplio'); redibuja(); });
  if (typeof quitaTema === 'function') limpiar.push(quitaTema);

  const [idr, idp] = (ctx.sub || '').split('-');
  const ruta = datos.rutas.find(r => r.id === idr);
  if (ruta) viaje(raiz, ctx, ruta, idp, datos, base, avisar, pide, limpiar);
  else portada(raiz, ctx, datos, base, avisar, limpiar);
  return fin;
}

function portada(raiz, ctx, datos, base, avisar, limpiar) {
  const minis = new Map();
  const tarjeta = r => {
    const c = el('canvas', { class: 'vj-mini', 'aria-hidden': 'true' }); minis.set(c, { r, ve: false });
    return el('li', {}, el('a', { class: 'vj-tarjeta', href: '#viajes-' + r.id }, c, el('h3', {}, r.titulo), el('p', { class: 'vj-datos' }, `${r.cuando} · ${r.pasos.length} paradas`), el('p', {}, r.resumen)));
  };
  const suave = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  const secciones = datos.grupos.map(([id, n]) => [n, el('section', { class: 'vj-grupo', 'aria-label': n }, el('h2', {}, n), el('ul', { class: 'vj-rejilla' }, datos.rutas.filter(r => r.grupo === id).map(tarjeta)))]);
  raiz.append(el('div', { class: 'vj-lista' },
    el('h1', {}, 'Mapas de viajes'),
    el('p', { class: 'vj-entrada' }, `${datos.rutas.length} viajes para seguir parada a parada. En cada uno verás qué pasó, dónde está hoy, si el lugar es seguro o se discute, y qué ocurría a la vez en otros pueblos.`),
    el('nav', { class: 'vj-saltos', 'aria-label': 'Épocas' }, secciones.map(([n, s]) => el('button', { type: 'button', class: 'vj-boton', onclick: () => s.scrollIntoView({ behavior: suave, block: 'start' }) }, n))),
    secciones.map(x => x[1]),
    creditos(false)));
  const pinta = c => {
    const m = minis.get(c), r = m.r, W = c.clientWidth, H = c.clientHeight; if (!W || !m.ve) return;
    const C = colores(ctx.tema), dpr = Math.min(devicePixelRatio || 1, 2);
    c.width = W * dpr; c.height = H * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
    const v = encuadre(r.pasos.flatMap(p => p.linea || [p.m]), W, H, { l: 26, r: 26, t: 24, b: 24 }, 30000);
    pintaBase(g, v, W, H, C, { amplio: base.im.amplio }, base.lineas);
    const X = x => (x - v.x) * v.s + W / 2, Y = y => (y - v.y) * v.s + H / 2;
    g.strokeStyle = C.rojo; g.lineWidth = 2; g.lineJoin = g.lineCap = 'round';
    for (const p of r.pasos) if (p.linea) pintaLinea(g, p.linea, X, Y);
    g.fillStyle = C.rojo;
    for (const p of r.pasos) { g.beginPath(); g.arc(X(p.m[0]), Y(p.m[1]), 2.6, 0, TAU); g.fill(); }
  };
  const todas = () => { for (const c of minis.keys()) pinta(c); };
  avisar.add(todas);
  // Solo se dibujan las tarjetas que están cerca de la pantalla.
  const io = new IntersectionObserver(es => { for (const e of es) { const m = minis.get(e.target); if (e.isIntersecting && !m.ve) { m.ve = true; pinta(e.target); } else if (!e.isIntersecting && m.ve) { m.ve = false; e.target.width = e.target.height = 0; } } }, { rootMargin: '300px' });
  for (const c of minis.keys()) io.observe(c);
  let ancho = 0; const ro = new ResizeObserver(() => { if (raiz.clientWidth !== ancho) { ancho = raiz.clientWidth; todas(); } }); ro.observe(raiz);
  limpiar.push(() => { ro.disconnect(); io.disconnect(); });
}

function creditos(titulo = true) {
  return el('div', { class: 'vj-bloque' },
    titulo ? el('h2', {}, 'El mapa') : null,
    el('p', { class: 'vj-nota' }, 'Costas y ríos: Natural Earth, dominio público. Relieve: SRTM, GMTED2010 y ETOPO1 (USGS, NASA y NOAA), a través de Terrain Tiles. Posición de los lugares: OpenBible.info, CC BY 4.0. Se muestran las costas de hoy. Los dibujos están hechos con inteligencia artificial.'));
}

function viaje(raiz, ctx, ruta, idp, datos, base, avisar, pide, limpiar) {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  const N = ruta.pasos.length;
  let paso = ruta.pasos.findIndex(p => p.id === idp) + 1; // 0 es la introducción
  let verVar = false, varSel = null, avance = 1, anim = 0, v = null, W = 0, H = 0, sucio = 0, tocado = false;
  const on = (o, e, f, op) => { o.addEventListener(e, f, op); limpiar.push(() => o.removeEventListener(e, f, op)); };

  const lienzo = el('canvas', { class: 'vj-lienzo', role: 'img', 'aria-label': `Mapa: ${ruta.titulo}. Las paradas se leen en el texto.` });
  const g = lienzo.getContext('2d');
  const btnVar = ruta.variantes ? el('button', { class: 'vj-boton', type: 'button', 'aria-pressed': 'false', onclick: () => { verVar = !verVar; varSel = null; panel(); if (verVar) texto.scrollTop = texto.querySelector('.vj-variantes').offsetTop - texto.offsetTop; encaja(true); } }, 'Rutas propuestas') : null;
  const mapa = el('div', { class: 'vj-mapa' }, lienzo,
    el('div', { class: 'vj-arriba' }, el('a', { class: 'vj-boton', href: '#viajes', 'aria-label': 'Volver a todos los viajes' }, '‹ Viajes'), btnVar),
    el('div', { class: 'vj-zoom' },
      el('button', { class: 'vj-boton', type: 'button', 'aria-label': 'Encuadrar esta parada', onclick: () => encaja(true) }, svg('0 0 24 24', '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>')),
      el('button', { class: 'vj-boton', type: 'button', 'aria-label': 'Acercar', onclick: () => zoom(1.7) }, '+'),
      el('button', { class: 'vj-boton', type: 'button', 'aria-label': 'Alejar', onclick: () => zoom(1 / 1.7) }, '−')));
  const texto = el('div', { class: 'vj-texto' }), titulillo = el('p', { class: 'vj-titulillo', 'aria-live': 'polite' });
  let grande = false;
  const btnGrande = el('button', { class: 'vj-boton vj-ampliar', type: 'button', 'aria-pressed': 'false', onclick: () => amplia(!grande) }, 'Ampliar mapa');
  mapa.querySelector('.vj-arriba').append(btnGrande);
  const ant = el('button', { class: 'vj-boton', type: 'button', onclick: () => ir(paso - 1) }, 'Anterior');
  const sig = el('button', { class: 'vj-boton vj-sig', type: 'button', onclick: () => ir(paso < N ? paso + 1 : 0) });
  const caja = el('div', { class: 'vj-viaje' }, mapa, el('section', { class: 'vj-panel', 'aria-label': 'Parada' }, texto, titulillo, el('div', { class: 'vj-nav' }, ant, sig)));
  raiz.append(caja);
  function amplia(si) {
    if (si === grande) return; grande = si;
    caja.classList.toggle('vj-grande', si); btnGrande.setAttribute('aria-pressed', String(si)); btnGrande.textContent = si ? 'Ver el texto' : 'Ampliar mapa';
    tocado = false;
    try { if (si) caja.requestFullscreen?.()?.catch(() => {}); else if (document.fullscreenElement === caja) document.exitFullscreen().catch(() => {}); } catch (_) { /* sin pantalla completa basta con esconder el texto */ }
  }
  on(document, 'fullscreenchange', () => { if (!document.fullscreenElement) amplia(false); });
  limpiar.push(() => { if (document.fullscreenElement === caja) document.exitFullscreen().catch(() => {}); });

  // ---------- texto ----------
  const muestra = (trazo, punto) => svg('0 0 38 16', trazo + punto);
  const leyenda = () => el('div', { class: 'vj-leyenda' },
    [['<path d="M2 8h34" stroke="var(--vino)" stroke-width="3"/>', 'Camino probable'],
      ['<path d="M2 8h34" stroke="var(--vino)" stroke-width="3" stroke-dasharray="5 6"/>', 'Camino que no se conoce bien'],
      ['<circle cx="19" cy="8" r="5" fill="var(--vino)" stroke="var(--vino)"/>', 'Lugar localizado o probable'],
      ['<circle cx="19" cy="8" r="5" stroke="var(--vino)" stroke-width="2.5"/>', 'Lugar discutido o sin localizar'],
      ['<path d="M19 2l6 6-6 6-6-6z"/>', 'Otra propuesta para el mismo lugar']].map(([s, t]) => el('div', {}, muestra(s, ''), t)));
  const dibujo = (d, alt) => { if (!d) return null; const i = el('img', { alt, width: 96, height: 96, hidden: true }); ctx.imagen(`d-${d}.webp`).then(u => { i.src = u; i.hidden = false; }).catch(() => {}); return i; };

  function panel(foco) {
    btnVar?.setAttribute('aria-pressed', String(verVar));
    ant.disabled = paso === 0;
    sig.textContent = paso === 0 ? 'Empezar' : paso < N ? 'Siguiente' : 'Volver al principio';
    texto.replaceChildren(...(paso === 0 ? intro() : parada(ruta.pasos[paso - 1])).filter(Boolean));
    texto.scrollTop = 0;
    titulillo.textContent = paso === 0 ? ruta.titulo : `${paso}. ${ruta.pasos[paso - 1].n}`;
    if (foco) texto.querySelector('h1').focus({ preventScroll: true });
  }
  function bloqueVariantes() {
    return el('div', { class: 'vj-bloque vj-variantes' }, el('h2', {}, 'Otras rutas propuestas'), el('p', { class: 'vj-nota' }, 'Toca una para verla en el mapa. Las líneas son aproximadas.'),
      ruta.variantes.map(x => el('button', { class: 'vj-variante', type: 'button', 'aria-pressed': String(varSel === x), onclick: () => { const y = texto.scrollTop; varSel = varSel === x ? null : x; verVar = true; panel(); texto.scrollTop = y; encaja(true); } }, el('b', {}, x.n), x.t)));
  }
  const M = ruta.mt;
  const aLaVez = lista => el('ul', { class: 'vj-vez' }, lista.map(([donde, c, cuando, t, f]) => el('li', {},
    el('p', { class: 'vj-donde' }, el('b', {}, donde), ' · ' + cuando), el('p', {}, t),
    el('p', { class: 'vj-nota vj-pie' }, el('span', { class: 'vj-chip ' + c }, ETIQ_FECHA[c]), el('a', { href: M.fu[f][1], target: '_blank', rel: 'noopener noreferrer' }, M.fu[f][0])))));
  const enlacesVez = () => {
    const a = [ctx.hay?.('pueblos') && el('a', { href: '#pueblos-' + M.ep[0] }, `Mapa de pueblos: ${M.ep[1]}`), ...(ctx.hay?.('linea') ? M.lin.slice(0, 2).map(([id, t]) => el('a', { href: '#linea-' + id }, `Línea del tiempo: ${t}`)) : [])].filter(Boolean);
    return a.length ? el('div', { class: 'vj-refs' }, a) : null;
  };
  function intro() {
    const fuentes = el('ol', { class: 'vj-fuentes' }, [...ruta.fuentes, ...M.fu].map(([t, u]) => el('li', {}, u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer' }, t) : t)));
    return [
      el('div', { class: 'vj-cabeza' }, el('div', {}, el('p', { class: 'vj-num' }, `${ruta.sub} · ${ruta.cuando}`), el('h1', { tabindex: '-1' }, ruta.titulo), el('p', { class: 'vj-hoy' }, `${N} paradas · al menos unos ${miles(ruta.km)}\u00a0km`)), dibujo(ruta.dib, '')),
      el('p', { class: 'vj-cuerpo' }, ruta.resumen),
      verVar && bloqueVariantes(),
      el('div', { class: 'vj-bloque' }, el('h2', {}, 'Antes de empezar'),
        ruta.antes.map(([t, e, x]) => el('div', { style: 'margin-top:14px' }, el('span', { class: 'vj-chip ' + e }, ETIQ[e]), el('h3', {}, t), el('p', {}, x)))),
      ruta.variantes && !verVar && bloqueVariantes(),
      el('div', { class: 'vj-bloque' }, el('h2', {}, 'Mientras tanto, en otros pueblos'), M.nota ? el('p', { class: 'vj-nota' }, M.nota) : null, aLaVez(M.i), enlacesVez()),
      el('div', { class: 'vj-bloque' }, el('h2', {}, 'Cómo leer el mapa'), leyenda()),
      el('div', { class: 'vj-bloque' }, el('h2', {}, 'Todas las paradas'),
        el('ol', { class: 'vj-paradas' }, ruta.pasos.map((p, i) => el('li', {}, el('button', { type: 'button', onclick: () => ir(i + 1) }, el('span', {}, String(i + 1)), p.n))))),
      ruta.ficha && ctx.hay?.('personajes') ? el('div', { class: 'vj-refs' }, el('a', { href: '#personajes-' + ruta.ficha }, 'Ver la ficha del personaje')) : null,
      el('div', { class: 'vj-bloque' }, el('h2', {}, 'Fuentes'), fuentes),
      creditos(),
    ];
  }
  function parada(p) {
    const filas = p.votos ? [{ n: p.hoy.replace(/[¿?]/g, ''), votos: p.votos, trad: p.trad }, ...p.alts] : p.alts;
    const cuenta = a => a.votos ? `${a.votos} ${a.votos === 1 ? 'obra' : 'obras'}` : a.trad ? 'tradición' : '';
    const hayVotos = filas.some(a => a.votos), vez = M.i.filter(x => x[5] === p.id);
    return [
      el('div', { class: 'vj-cabeza' }, el('div', {},
        el('p', { class: 'vj-num' }, `Parada ${paso} de ${N}`),
        el('h1', { tabindex: '-1' }, p.n), el('p', { class: 'vj-hoy' }, p.hoy)), dibujo(p.dib, '')),
      el('p', { class: 'vj-cuerpo' }, p.t),
      el('div', { class: 'vj-refs' }, p.refs.map(([b, c, t]) => { const u = ctx.enlace(b, c); return u ? el('a', { href: u }, t) : el('span', {}, t); })),
      el('div', { class: 'vj-bloque' }, el('span', { class: 'vj-chip ' + p.c }, CERT[p.c]),
        p.l ? el('p', {}, p.l) : null,
        p.km ? el('p', { class: 'vj-nota' }, `Desde la parada anterior: unos ${miles(p.km)} km${p.mar ? ', por mar' : ''}, medidos sobre la línea del mapa.`) : null,
        p.alts.length ? [el('h3', { style: 'margin-top:14px' }, 'Lugares propuestos'),
          el('ul', { class: 'vj-tabla' }, filas.filter(a => a.n).map(a => el('li', {}, el('span', {}, a.n), el('span', {}, cuenta(a))))),
          hayVotos ? el('p', { class: 'vj-nota', style: 'margin-top:8px' }, 'Número de atlas, diccionarios y comentarios que lo apoyan o lo ven posible, según OpenBible.info. Una misma obra puede contar en varios. No es una votación sobre la verdad.') : null] : null),
      vez.length ? el('div', { class: 'vj-bloque' }, el('h2', {}, 'Mientras tanto'), aLaVez(vez)) : null,
      verVar && bloqueVariantes(),
    ];
  }

  // ---------- cámara ----------
  const margen = () => ({ l: 44, r: 62, t: 72, b: 34 });
  function meta() {
    let pts, tope = 400000;
    if (varSel) pts = varSel.linea;
    else if (verVar) pts = ruta.variantes.flatMap(x => x.linea).concat(ruta.pasos.map(p => p.m));
    else if (paso === 0) pts = ruta.pasos.flatMap(p => p.linea || [p.m]);
    else { const p = ruta.pasos[paso - 1]; pts = [...(p.linea || [p.m]), ...p.alts.map(a => a.m)]; if (!p.linea && !p.alts.length) tope = 20000; else if (!p.linea) tope = 120000; }
    const r = RELIEVE.levante, dentro = pts.every(([x, y]) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1);
    return encuadre(pts, W, H, margen(), dentro ? tope : Math.min(tope, 48000));
  }
  function acota(q) {
    const r = RELIEVE.amplio, smin = Math.max(W / (r.x1 - r.x0), H / (r.y1 - r.y0));
    q.s = Math.min(Math.max(q.s, smin), 1500000);
    const mw = W / 2 / q.s, mh = H / 2 / q.s;
    q.x = Math.min(Math.max(q.x, r.x0 + mw), r.x1 - mw); q.y = Math.min(Math.max(q.y, r.y0 + mh), r.y1 - mh);
    return q;
  }
  function encaja(animado, traza) {
    if (!W) return; cancelAnimationFrame(anim); tocado = false;
    const b = acota(meta()), a = v;
    if (!animado || !a || quieto.matches) { v = b; avance = 1; pinta(); return; }
    const t0 = performance.now(), dv = 750, dt = traza ? 1100 : 0, lA = Math.log(a.s), lB = Math.log(b.s);
    // Se aleja un poco a mitad de camino cuando el salto es grande.
    const salto = Math.hypot(a.x - b.x, a.y - b.y) * Math.min(a.s, b.s) / Math.max(W, H), hueco = Math.min(Math.max(salto - .6, 0) * .6, 1.1);
    avance = traza ? 0 : 1;
    const f = t => {
      const k = Math.min((t - t0) / dv, 1), e = k < .5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      v = acota({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, s: Math.exp(lA + (lB - lA) * e - Math.sin(Math.PI * e) * hueco) });
      if (dt) { const q = Math.min(Math.max((t - t0 - 250) / dt, 0), 1); avance = 1 - (1 - q) ** 2; }
      pintaYa();
      if (k < 1 || (dt && avance < 1)) anim = requestAnimationFrame(f);
    };
    anim = requestAnimationFrame(f);
  }
  function ir(n) {
    if (n < 0 || n > N) return;
    const alante = n === paso + 1; paso = n; varSel = null; verVar = false;
    ctx.ponerSub(ruta.id + (paso ? '-' + ruta.pasos[paso - 1].id : ''));
    panel(true); encaja(true, alante && paso > 1);
  }
  const zoom = (k, px = W / 2, py = H / 2) => {
    if (!v) return; cancelAnimationFrame(anim); avance = 1; tocado = true;
    const wx = (px - W / 2) / v.s + v.x, wy = (py - H / 2) / v.s + v.y, q = acota({ ...v, s: v.s * k });
    q.x = wx - (px - W / 2) / q.s; q.y = wy - (py - H / 2) / q.s; v = acota(q); pinta();
  };

  // ---------- pintura ----------
  let puntos = [];
  const pinta = () => { if (!sucio) sucio = requestAnimationFrame(pintaYa); };
  function pintaYa() {
    cancelAnimationFrame(sucio); sucio = 0; if (!W || !v) return;
    const C = colores(ctx.tema), dpr = Math.min(devicePixelRatio || 1, 2);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const [n, k] of [['mundo', 19000], ['levante', 42000]]) {
      const r = RELIEVE[n];
      if (!base.im[n] && v.s >= r.desde && v.s * dpr > k && v.x + W / 2 / v.s > r.x0 && v.x - W / 2 / v.s < r.x1 && v.y - H / 2 / v.s < r.y1 && v.y + H / 2 / v.s > r.y0) pide(n);
    }
    pintaBase(g, v, W, H, C, base.im, base.lineas);
    const X = x => (x - v.x) * v.s + W / 2, Y = y => (y - v.y) * v.s + H / 2;
    g.lineJoin = g.lineCap = 'round';

    // otras rutas
    if (verVar) for (const x of ruta.variantes) {
      const s = varSel === x; if (varSel && !s) continue;
      g.setLineDash(s ? [] : [2, 7]); g.strokeStyle = s ? C.tinta : C.gris; g.lineWidth = s ? 3 : 2.4; pintaLinea(g, x.linea, X, Y);
    }
    // ruta
    const todo = paso === 0;
    for (let pasada = 0; pasada < 2; pasada++) ruta.pasos.forEach((p, i) => {
      if (!p.linea) return;
      const hecho = todo || i < paso, actual = !todo && i === paso - 1;
      if ((pasada === 0) === hecho) return;
      g.setLineDash(p.duda ? [4, 7] : []);
      if (!hecho) { g.strokeStyle = C.futuro; g.lineWidth = 1.5; pintaLinea(g, p.linea, X, Y); return; }
      if (actual) { g.setLineDash([]); g.strokeStyle = C.fondo; g.lineWidth = 7; g.globalAlpha = .75; pintaLinea(g, p.linea, X, Y, avance); g.globalAlpha = 1; g.setLineDash(p.duda ? [5, 8] : []); }
      g.globalAlpha = actual || todo ? 1 : .55; g.strokeStyle = C.rojo; g.lineWidth = actual ? 3.6 : 2.2; pintaLinea(g, p.linea, X, Y, actual ? avance : 1); g.globalAlpha = 1;
    });
    g.setLineDash([]);

    const cajas = [[0, 0, mapa.querySelector('.vj-arriba').lastChild.offsetLeft + mapa.querySelector('.vj-arriba').lastChild.offsetWidth + 16, 62], [W - 62, H - 166, W, H]], choca = c => cajas.some(d => c[0] < d[2] && c[2] > d[0] && c[1] < d[3] && c[3] > d[1]);
    const rotulo = (t, x, y, sep, { peso = 500, tam = 13, color = C.tinta, forzar = false } = {}) => {
      g.font = `${peso} ${tam}px Inter, system-ui, sans-serif`; const w = g.measureText(t).width, h = tam;
      const op = [[sep, h * .36], [-sep - w, h * .36], [-w / 2, -sep - 2], [-w / 2, sep + h], [-w, sep + h], [0, sep + h], [-w, -sep - 2], [0, -sep - 2]];
      for (let i = 0; i < op.length + (forzar ? 1 : 0); i++) {
        let [dx, dy] = op[i] || op[3]; let tx = x + dx; const ty = y + dy;
        if (i === op.length) tx = Math.min(Math.max(tx, 6), W - w - 6);
        const c = [tx - 3, ty - h, tx + w + 3, ty + 4];
        if (i < op.length && (c[0] < 2 || c[2] > W - 2 || c[1] < 2 || c[3] > H - 2 || choca(c))) continue;
        cajas.push(c); g.lineWidth = 4; g.strokeStyle = C.fondo; g.lineJoin = 'round'; g.strokeText(t, tx, ty); g.fillStyle = color; g.fillText(t, tx, ty); return true;
      }
      return false;
    };
    // paradas
    puntos = []; const vistos = new Map();
    ruta.pasos.forEach((p, i) => { const k = p.m.map(n => n.toFixed(6)).join(); const o = vistos.get(k); if (!o) vistos.set(k, { p, is: [i] }); else o.is.push(i); });
    const act = todo ? null : ruta.pasos[paso - 1], lista = [...vistos.values()];
    for (const o of lista) {
      const { p } = o, x = X(p.m[0]), y = Y(p.m[1]), es = act && o.is.includes(paso - 1); o.x = x; o.y = y; o.es = es;
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) { o.fuera = true; continue; }
      const hecho = todo || o.is.some(i => i < paso), R = es ? 8 : 4.6, lleno = p.c === 'firme' || p.c === 'probable';
      puntos.push({ x, y, is: o.is }); cajas.push([x - R - 1, y - R - 1, x + R + 1, y + R + 1]);
      if (es && avance < .97) { g.globalAlpha = .5; }
      if (es) { g.beginPath(); g.arc(x, y, R + 4, 0, TAU); g.fillStyle = C.fondo; g.fill(); }
      g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = lleno ? (hecho ? C.rojo : C.gris) : C.fondo; g.fill();
      g.strokeStyle = lleno ? C.fondo : hecho ? C.rojo : C.gris; g.lineWidth = es ? 3 : lleno ? 1.2 : 2;
      if (p.c === 'sin') g.setLineDash([2, 4]); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
    }
    const rombos = act && !verVar ? act.alts.map(a => ({ n: a.n.replace(/ \(.*| en .*| junto .*|, .*$/, ''), m: a.m })) : [];
    if (verVar) for (const x of ruta.variantes) if (!varSel || varSel === x) rombos.push(...x.m);
    for (const a of rombos) {
      const x = a.x = X(a.m[0]), y = a.y = Y(a.m[1]), R = 6.5; cajas.push([x - R, y - R, x + R, y + R]);
      g.beginPath(); g.moveTo(x, y - R); g.lineTo(x + R, y); g.lineTo(x, y + R); g.lineTo(x - R, y); g.closePath();
      g.fillStyle = C.fondo; g.fill(); g.strokeStyle = C.tinta; g.lineWidth = 2; g.stroke();
    }
    const nombre = o => o.es && act ? act.n : o.p.n;
    const limpio = t => t.replace(/[¿?]/g, '').replace(/^(De vuelta a|De vuelta en|Vuelta a|Vuelta por las|Otra vez en|Salida de|Entrada en) /, '').replace(/, .*| \(.*|: .*| otra vez$/, '').replace(/^./, c => c.toUpperCase());
    for (const o of lista) if (o.es && !o.fuera) rotulo(limpio(nombre(o)), o.x, o.y, 15, { peso: 700, tam: 15, forzar: true });
    for (const a of rombos) if (a.x > -5 && a.x < W + 5 && a.y > 0 && a.y < H) rotulo(a.n, a.x, a.y, 11, { tam: 13 });
    const cerca = lista.filter(o => !o.es && !o.fuera).sort((a, b) => Math.min(...a.is.map(i => Math.abs(i - paso + 1))) - Math.min(...b.is.map(i => Math.abs(i - paso + 1))));
    for (const o of cerca) rotulo(limpio(o.p.n), o.x, o.y, 9, { color: todo || o.is.some(i => i < paso) ? C.tinta : C.gris });
    // mares, regiones y ríos
    const z = Math.log2(v.s / 8192);
    for (const [tipo, t, lon, lat, zm] of datos.rotulos) {
      if (z < zm - .4 || (tipo === 'r' && z > zm + 3.2)) continue; const [a, b] = mx(lon, lat), x = X(a), y = Y(b);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      g.font = `${tipo === 'r' ? '500 13px Inter, system-ui, sans-serif' : 'italic 400 14px Newsreader, Georgia, serif'}`;
      if ('letterSpacing' in g) g.letterSpacing = tipo === 'r' ? '1.5px' : '0px';
      const w = g.measureText(t).width, c = [x - w / 2 - 4, y - 12, x + w / 2 + 4, y + 5];
      if (c[0] > 2 && c[2] < W - 2 && !choca(c)) { cajas.push(c); g.lineWidth = 3; g.strokeStyle = C.fondo; g.globalAlpha = .7; g.strokeText(t, x - w / 2, y); g.globalAlpha = 1; g.fillStyle = tipo === 'r' ? C.region : C.agua; g.fillText(t, x - w / 2, y); }
      if ('letterSpacing' in g) g.letterSpacing = '0px';
    }
  }

  // ---------- gestos ----------
  const dedos = new Map(); let inicio = null, movido = false, ultimo = 0;
  const pos = e => { const r = lienzo.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  on(lienzo, 'pointerdown', e => { if (e.button) return; try { lienzo.setPointerCapture(e.pointerId); } catch (_) {} dedos.set(e.pointerId, pos(e)); if (dedos.size === 1) { inicio = pos(e); movido = false; } else movido = true; });
  on(lienzo, 'pointermove', e => {
    const a = dedos.get(e.pointerId); if (!a || !v) return; const b = pos(e);
    if (dedos.size === 1) {
      if (!movido && Math.hypot(b[0] - inicio[0], b[1] - inicio[1]) < 7) return;
      movido = tocado = true; cancelAnimationFrame(anim); avance = 1;
      v = acota({ ...v, x: v.x - (b[0] - a[0]) / v.s, y: v.y - (b[1] - a[1]) / v.s }); dedos.set(e.pointerId, b); pinta();
    } else if (dedos.size === 2) {
      const o = [...dedos].find(([k]) => k !== e.pointerId)[1];
      const d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(b[0] - o[0], b[1] - o[1]);
      const m0 = [(a[0] + o[0]) / 2, (a[1] + o[1]) / 2], m1 = [(b[0] + o[0]) / 2, (b[1] + o[1]) / 2];
      dedos.set(e.pointerId, b); v = acota({ ...v, x: v.x - (m1[0] - m0[0]) / v.s, y: v.y - (m1[1] - m0[1]) / v.s }); zoom(d1 / Math.max(d0, 1), m1[0], m1[1]);
    }
  });
  const suelta = e => {
    if (!dedos.delete(e.pointerId) || dedos.size || movido || e.type === 'pointercancel') return;
    const [x, y] = pos(e); let mejor = null, md = 24;
    for (const q of puntos) { const d = Math.hypot(q.x - x, q.y - y); if (d < md) { md = d; mejor = q; } }
    if (mejor) { const s = mejor.is.find(i => i + 1 > paso) ?? mejor.is[0]; if (s + 1 !== paso) ir(s + 1); return; }
    if (e.timeStamp - ultimo < 320) zoom(1.9, x, y); ultimo = e.timeStamp;
  };
  on(lienzo, 'pointerup', suelta); on(lienzo, 'pointercancel', suelta);
  on(lienzo, 'wheel', e => { e.preventDefault(); const [x, y] = pos(e); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .01 : .0016)), x, y); }, { passive: false });
  on(document, 'keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' && paso < N) { e.preventDefault(); ir(paso + 1); } else if (e.key === 'ArrowLeft' && paso) { e.preventDefault(); ir(paso - 1); }
  });

  const ro = new ResizeObserver(() => {
    const w = mapa.clientWidth, h = mapa.clientHeight; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, 2); lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr);
    if (tocado && v) { v = acota(v); pintaYa(); } else encaja(false);
  });
  ro.observe(mapa); avisar.add(pinta);
  limpiar.push(() => { ro.disconnect(); cancelAnimationFrame(anim); cancelAnimationFrame(sucio); });
  panel();
}
