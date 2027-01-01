// Mapas de pueblos por época. Sin dependencias. Todo el contenido está en datos/.
const TAU = Math.PI * 2;
const mx = (lon, lat) => [(lon + 180) / 360, (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2];
const RELIEVE = {
  mundo: { x0: 0.46875, y0: 0.28125, x1: 0.7265625, y1: 0.5 },
  levante: { x0: 0.59375, y0: 0.39453125, x1: 0.60546875, y1: 0.416015625 },
};
// Las siluetas se guardan en unidades locales: (mercator - ORIGEN) * K
const K = 1e5, OX = 0.59, OY = 0.405;
const CERT = {
  buena: ['Territorio bien conocido', 'Lo apoyan textos o hallazgos de la época. El borde sigue siendo aproximado.'],
  aprox: ['Territorio aproximado', 'Se sabe dónde vivía este pueblo, pero no dónde terminaba su tierra.'],
  disc: ['Discutido', 'Los estudiosos no están de acuerdo en el lugar, en el tamaño o en la época.'],
};
const CERTP = { buena: ['Lugar conocido', ''], aprox: ['Lugar aproximado', ''], disc: ['Lugar discutido', 'Los estudiosos no están de acuerdo.'] };
const TINTE = {
  israel: ['#d8262c', '#ff5a5f'], canaan: ['#00a083', '#00b898'], jordan: ['#6a4ce2', '#9887ef'], aram: ['#d99300', '#dca02a'],
  meso: ['#008a17', '#22b53a'], egipto: ['#f0692a', '#ef7433'], mar: ['#257de0', '#4a9bf2'], iran: ['#dd5c94', '#e8649b'],
  jafet: ['#257de0', '#338ced'], cam: ['#f0692a', '#e76624'], sem: ['#00a083', '#00a888'],
  lea: ['#257de0', '#338ced'], raquel: ['#f0692a', '#e76624'], bilha: ['#00a083', '#00a888'], zilpa: ['#6a4ce2', '#9887ef'], otros: ['#8a8a8a', '#8f8f8f'],
};
const VISTAS = { canaan: [[33.7, 29.3], [37.2, 34.3]], israel: [[34.1, 30.7], [36.7, 33.5]], todo: [[19, 23.5], [53, 42.5]], roma: [[11, 23.5], [52, 42.5]], noe: [[21, 14.5], [51, 42.5]] };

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
const llano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function lineas(grupos) {
  return grupos.map(g => {
    const p = new Float64Array(g.length); let x = 0, y = 0, x0 = 9, y0 = 9, x1 = 0, y1 = 0;
    for (let i = 0; i < g.length; i += 2) {
      x += g[i]; y += g[i + 1]; p[i] = x / 2e6; p[i + 1] = y / 2e6;
      x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]);
    }
    return { p, x0, y0, x1, y1 };
  });
}
function prepara(ep) {
  if (ep.lista) return; ep.lista = true;
  for (const c of ep.ciudades) c.m = mx(c[1], c[2]);
  for (const p of ep.pueblos) {
    p.lm = mx(...p.l); p.m = p.p ? mx(...p.p) : null;
    if (!p.g) { p.caja = [p.m[0], p.m[1], p.m[0], p.m[1]]; continue; }
    const s = lineas(p.g); delete p.g; p.camino = new Path2D(); p.caja = [9, 9, 0, 0];
    for (const q of s) {
      p.caja = [Math.min(p.caja[0], q.x0), Math.min(p.caja[1], q.y0), Math.max(p.caja[2], q.x1), Math.max(p.caja[3], q.y1)];
      for (let i = 0; i < q.p.length; i += 2) p.camino[i ? 'lineTo' : 'moveTo']((q.p[i] - OX) * K, (q.p[i + 1] - OY) * K);
      p.camino.closePath();
    }
  }
  // De mayor a menor, para que lo pequeño quede encima.
  ep.orden = ep.pueblos.filter(p => p.camino).sort((a, b) => b.a - a.a);
}
const oscuro = ctx => ctx.tema === 'oscuro';
const colores = o => o
  ? { fondo: '#000', tinta: '#fff', costa: 'rgba(255,255,255,.38)', rio: 'rgba(255,255,255,.3)', agua: 'rgba(255,255,255,.55)', gris: 'rgba(255,255,255,.72)' }
  : { fondo: '#fff', tinta: '#111', costa: 'rgba(0,0,0,.4)', rio: 'rgba(0,0,0,.28)', agua: 'rgba(0,0,0,.55)', gris: 'rgba(0,0,0,.68)' };

function pintaBase(g, v, W, H, C, im) {
  const X = x => (x - v.x) * v.s + W / 2, Y = y => (y - v.y) * v.s + H / 2;
  g.fillStyle = C.fondo; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high';
  for (const n of ['mundo', 'levante']) {
    const r = RELIEVE[n]; if (!im[n] || (n === 'levante' && v.s < 22000)) continue;
    if (n === 'levante') { g.fillStyle = C.fondo; g.fillRect(X(r.x0), Y(r.y0), (r.x1 - r.x0) * v.s, (r.y1 - r.y0) * v.s); }
    g.drawImage(im[n], X(r.x0), Y(r.y0), (r.x1 - r.x0) * v.s, (r.y1 - r.y0) * v.s);
  }
}
function pintaLineas(g, v, W, H, C, lin) {
  if (!lin) return;
  const X = x => (x - v.x) * v.s + W / 2, Y = y => (y - v.y) * v.s + H / 2;
  const a0 = v.x - W / 2 / v.s, a1 = v.x + W / 2 / v.s, b0 = v.y - H / 2 / v.s, b1 = v.y + H / 2 / v.s;
  g.lineJoin = g.lineCap = 'round';
  for (const [gs, c, w] of [[lin.rios, C.rio, 1], [lin.costa, C.costa, .8]]) {
    g.strokeStyle = c; g.lineWidth = w; g.beginPath();
    for (const q of gs) {
      if (q.x1 < a0 || q.x0 > a1 || q.y1 < b0 || q.y0 > b1 || (q.x1 - q.x0 + q.y1 - q.y0) * v.s < 2) continue;
      const p = q.p; let ux = X(p[0]), uy = Y(p[1]); g.moveTo(ux, uy);
      for (let i = 2; i < p.length; i += 2) {
        const x = X(p[i]), y = Y(p[i + 1]); if (Math.abs(x - ux) + Math.abs(y - uy) < 1.2 && i < p.length - 2) continue;
        g.lineTo(x, y); ux = x; uy = y;
      }
    }
    g.stroke();
  }
}
const mundo = (g, v, W, H, dpr) => { const e = v.s / K * dpr; g.setTransform(e, 0, 0, e, ((OX - v.x) * v.s + W / 2) * dpr, ((OY - v.y) * v.s + H / 2) * dpr); };
const visible = (p, v, W, H) => (p.caja[2] - v.x) * v.s > -W / 2 - 20 && (p.caja[0] - v.x) * v.s < W / 2 + 20 && (p.caja[3] - v.y) * v.s > -H / 2 - 20 && (p.caja[1] - v.y) * v.s < H / 2 + 20;

// Territorios de una época. «a» es la opacidad del conjunto; «sel», el pueblo elegido.
function pintaTierras(g, v, W, H, dpr, o, ep, a, sel, mini) {
  const t = o ? 1 : 0, px = K / v.s;
  for (const p of ep.orden) {
    if (!visible(p, v, W, H)) continue;
    const c = TINTE[p.f][t], es = sel === p, tenue = sel && !es;
    mundo(g, v, W, H, dpr); g.lineJoin = 'round';
    if (!p.linea) {
      g.globalAlpha = a * (es ? .62 : tenue ? .2 : p.c === 'disc' ? .26 : .4); g.fillStyle = c; g.fill(p.camino, 'evenodd');
      if (p.c === 'disc' && !mini) {
        g.save(); g.clip(p.camino, 'evenodd'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalAlpha = a * (tenue ? .18 : .5); g.strokeStyle = c; g.lineWidth = 1.2; g.beginPath();
        const ox = ((OX - v.x) * v.s + (OY - v.y) * v.s) % 9;
        for (let x = ox; x < W + H; x += 9) { g.moveTo(x, 0); g.lineTo(x - H, H); }
        g.stroke(); g.restore(); mundo(g, v, W, H, dpr); g.lineJoin = 'round';
      }
    }
    if (es) { g.globalAlpha = a; g.strokeStyle = o ? '#000' : '#fff'; g.lineWidth = 6 * px; g.stroke(p.camino); }
    g.globalAlpha = a * (tenue ? .4 : 1); g.strokeStyle = es ? (o ? '#fff' : '#111') : c; g.lineWidth = (es ? 2.4 : mini ? .8 : 1.4) * px;
    g.setLineDash(p.linea ? [1.5 * px, 5 * px] : p.c === 'buena' || mini ? [] : [5 * px, 4 * px]); if (p.linea) { g.lineCap = 'round'; g.lineWidth = 2.6 * px; }
    g.stroke(p.camino); g.setLineDash([]); g.lineCap = 'butt';
  }
  g.globalAlpha = 1; g.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function encuadre(pts, W, H, m, smax) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const s = Math.min(smax, (W - m.l - m.r) / Math.max(x1 - x0, 1e-7), (H - m.t - m.b) / Math.max(y1 - y0, 1e-7));
  return { x: (x0 + x1) / 2 - (m.l - m.r) / 2 / s, y: (y0 + y1) / 2 - (m.t - m.b) / 2 / s, s };
}
function acota(q, W, H) {
  const r = RELIEVE.mundo; q.s = Math.min(Math.max(q.s, Math.min(W / (r.x1 - r.x0), H / (r.y1 - r.y0))), 260000);
  // Si la base no llena el cuadro en un sentido, se queda centrada.
  const eje = (c, m, i, f) => f - i < 2 * m ? (i + f) / 2 : Math.min(Math.max(c, i + m), f - m);
  q.x = eje(q.x, W / 2 / q.s, r.x0, r.x1); q.y = eje(q.y, H / 2 / q.s, r.y0, r.y1); return q;
}
const cajaVista = n => VISTAS[n].map(p => mx(...p));
const lejos = ep => ep.modo === 'noe' ? 'noe' : ep.id === 'iglesia' ? 'roma' : 'todo';
const amplia = ep => ep.amplia.map(p => mx(...p));
const encuadreDe = (ep, n) => n === 'completo' ? amplia(ep) : cajaVista(n === 'todo' ? lejos(ep) : n);
const muestra = (f, c, ctx) => el('span', { class: 'pb-color' + (c === 'disc' ? ' disc' : ''), 'data-f': f, style: `--c:${TINTE[f][oscuro(ctx) ? 1 : 0]}` });

export async function montar(raiz, ctx) {
  let vivo = true; const limpiar = [];
  const fin = () => { vivo = false; for (const f of limpiar.splice(0)) f(); };
  let D;
  try { D = await ctx.leerJSON('pueblos.json'); } catch (e) {
    raiz.append(el('p', { class: 'pb-error' }, 'No se han podido cargar los mapas. Revisa la conexión y vuelve a entrar.')); return fin;
  }
  if (!vivo) return fin;
  const base = { im: {}, lin: null, pidiendo: {} }, avisar = new Set(), redibuja = () => { if (vivo) avisar.forEach(f => f()); };
  const pide = async n => {
    const t = oscuro(ctx) ? 'oscuro' : 'claro', k = n + t; if (base.pidiendo[k]) return; base.pidiendo[k] = 1;
    try { const i = new Image(); i.src = await ctx.imagen(`relieve-${n}-${t}.webp`); await i.decode(); if (vivo && (oscuro(ctx) ? 'oscuro' : 'claro') === t) { base.im[n] = i; redibuja(); } } catch (e) { /* quedan las costas */ }
    base.pidiendo[k] = 0;
  };
  pide('mundo');
  ctx.leerJSON('lineas.json').then(l => { base.lin = { costa: lineas(l.costa), rios: lineas(l.rios) }; redibuja(); }).catch(() => {});
  const q = ctx.alCambiarTema?.(() => { base.im = {}; pide('mundo'); redibuja(); }); if (typeof q === 'function') limpiar.push(q);
  // En qué épocas aparece cada pueblo
  D.donde = {}; for (const e of D.epocas) for (const p of e.pueblos) (D.donde[p.id] ||= []).push(e);
  const [ide, idp] = (ctx.sub || '').split('-'), i = D.epocas.findIndex(e => e.id === ide);
  if (i >= 0) mapa(raiz, ctx, D, i, idp, base, avisar, pide, limpiar); else portada(raiz, ctx, D, base, avisar, limpiar);
  return fin;
}

function portada(raiz, ctx, D, base, avisar, limpiar) {
  const minis = [];
  const lista = el('ul', { class: 'pb-indice' }), nada = el('p', { class: 'pb-nota', hidden: true }, 'No hay ningún pueblo con ese nombre en estos mapas.');
  const filas = Object.entries(D.nombres).sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([id, n]) => {
    const es = D.donde[id], li = el('li', {}, el('h3', {}, n), el('div', { class: 'pb-chips' }, es.map(e => el('a', { class: 'pb-chip', href: `#pueblos-${e.id}-${id}` }, e.n))));
    // También se encuentra por el nombre que lleva en cada época
    li.busca = llano([n, ...es.map(e => e.pueblos.find(p => p.id === id).n)].join(' ')); return li;
  });
  lista.append(...filas);
  const busca = el('input', { type: 'search', id: 'pb-busca', placeholder: 'Moab, filisteos, Siria…', autocomplete: 'off', oninput: () => { const t = llano(busca.value.trim()); let k = 0; for (const f of filas) { f.hidden = !f.busca.includes(t); k += !f.hidden; } nada.hidden = k > 0; } });
  raiz.append(el('div', { class: 'pb-portada' },
    el('h1', {}, 'Mapas de pueblos'),
    el('p', { class: 'pb-entrada' }, 'Quién vivía en cada lugar y cómo cambió el mapa, desde Génesis 10 hasta los apóstoles. Elige una época y toca un pueblo.'),
    el('ul', { class: 'pb-rejilla' }, D.epocas.map(e => {
      const c = el('canvas', { class: 'pb-mini', 'aria-hidden': 'true' }); minis.push([c, e]);
      return el('li', {}, el('a', { class: 'pb-tarjeta', href: '#pueblos-' + e.id }, c, el('h2', {}, e.n), el('p', { class: 'pb-datos' }, `${e.fecha} · ${e.pueblos.length} pueblos y grupos`)));
    })),
    el('section', { class: 'pb-busqueda' }, el('h2', {}, 'Sigue a un pueblo'), el('label', { for: 'pb-busca' }, 'Busca un pueblo y mira en qué épocas aparece'), busca, nada, lista),
    creditos()));
  const pinta = () => {
    const o = oscuro(ctx), C = colores(o), dpr = Math.min(devicePixelRatio || 1, 2);
    for (const [c, e] of minis) {
      const W = c.clientWidth, H = c.clientHeight; if (!W) continue; prepara(e);
      c.width = W * dpr; c.height = H * dpr; const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const v = acota(encuadre(encuadreDe(e, e.vista), W, H, { l: 4, r: 4, t: 4, b: 4 }, 60000), W, H);
      pintaBase(g, v, W, H, C, { mundo: base.im.mundo }); pintaTierras(g, v, W, H, dpr, o, e, 1, null, true); pintaLineas(g, v, W, H, C, base.lin);
      for (const p of e.pueblos) if (p.m) { g.beginPath(); g.arc((p.m[0] - v.x) * v.s + W / 2, (p.m[1] - v.y) * v.s + H / 2, 3.2, 0, TAU); g.fillStyle = TINTE[p.f][o ? 1 : 0]; g.fill(); }
    }
  };
  avisar.add(pinta); const ro = new ResizeObserver(pinta); ro.observe(raiz.firstChild); limpiar.push(() => ro.disconnect());
}
function creditos() {
  return el('div', { class: 'pb-bloque' }, el('h2', {}, 'El mapa'),
    el('p', { class: 'pb-nota' }, 'Grandes Estados: ', el('a', { href: 'https://github.com/Seshat-Global-History-Databank/cliopatria', target: '_blank', rel: 'noopener noreferrer' }, 'Cliopatria, de Seshat'), ' (CC BY 4.0), con las siluetas recortadas a la costa. Los territorios pequeños son dibujo propio, a partir de las ciudades y los ríos que nombran los textos. Costas y ríos: Natural Earth, dominio público. Relieve: SRTM, GMTED2010 y ETOPO1 (USGS, NASA y NOAA), a través de Terrain Tiles. Se muestran las costas de hoy.'),
    el('p', { class: 'pb-nota' }, 'En la Antigüedad casi nunca hubo fronteras como las de ahora. Todos los bordes son aproximados.'));
}

function mapa(raiz, ctx, D, ie, idp, base, avisar, pide, limpiar) {
  const quieto = matchMedia('(prefers-reduced-motion: reduce)');
  let ep = D.epocas[ie], sel = null, ant = null, k = 1, vista = null, v = null, W = 0, H = 0, sucio = 0, anim = 0, tocado = false, aviso = '';
  const on = (o, e, f, op) => { o.addEventListener(e, f, op); limpiar.push(() => o.removeEventListener(e, f, op)); };
  prepara(ep); sel = ep.pueblos.find(p => p.id === idp) || null;

  const lienzo = el('canvas', { class: 'pb-lienzo', role: 'img' }), g = lienzo.getContext('2d');
  const bCerca = el('button', { class: 'pb-boton', type: 'button', onclick: () => cambiaVista('cerca') }, 'Canaán');
  const bTodo = el('button', { class: 'pb-boton', type: 'button', onclick: () => cambiaVista('todo') }, 'Región');
  const bCompleto = el('button', { class: 'pb-boton', type: 'button', onclick: () => cambiaVista('completo') }, 'Completo');
  const vistas = el('div', { class: 'pb-vistas', role: 'group', 'aria-label': 'Zona del mapa' }, bCerca, bTodo, bCompleto);
  const punta = el('div', { class: 'pb-punta', hidden: true });
  const caja = el('div', { class: 'pb-mapa' }, lienzo, punta,
    el('div', { class: 'pb-arriba' }, el('a', { class: 'pb-boton', href: '#pueblos', 'aria-label': 'Volver a todas las épocas' }, '‹ Épocas'), vistas),
    el('div', { class: 'pb-zoom' },
      el('button', { class: 'pb-boton', type: 'button', 'aria-label': 'Acercar', onclick: () => zoom(1.7) }, '+'),
      el('button', { class: 'pb-boton', type: 'button', 'aria-label': 'Alejar', onclick: () => zoom(1 / 1.7) }, '−')));
  const flecha = (d, t) => el('button', { class: 'pb-boton pb-flecha', type: 'button', 'aria-label': t, onclick: () => ir(ie + d) }, svg('0 0 24 24', d < 0 ? '<path d="M15 5l-7 7 7 7"/>' : '<path d="M9 5l7 7-7 7"/>'));
  const fAnt = flecha(-1, 'Época anterior'), fSig = flecha(1, 'Época siguiente');
  const chips = D.epocas.map((e, i) => el('button', { class: 'pb-epoca', type: 'button', onclick: () => ir(i) }, e.n));
  const tira = el('div', { class: 'pb-tira' }, chips), texto = el('div', { class: 'pb-texto' });
  raiz.append(el('div', { class: 'pb-vista' }, caja, el('section', { class: 'pb-panel', 'aria-label': 'Época y pueblo' }, el('div', { class: 'pb-tiempo' }, fAnt, tira, fSig), texto)));

  // ---------- texto ----------
  const fam = f => D.modos[ep.modo]?.find(x => x[0] === f)?.[1] || D.fam.find(x => x[0] === f)?.[1];
  const fuentes = ks => el('ul', { class: 'pb-fuentes' }, ks.map(f => el('li', {}, el('a', { href: D.fuentes[f][1], target: '_blank', rel: 'noopener noreferrer' }, D.fuentes[f][0]))));
  const cita = ([b, c, t]) => { const u = ctx.enlace(b, c); return u ? el('a', { href: u }, t) : el('span', {}, t); };
  function panel(foco) {
    chips.forEach((c, i) => i === ie ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current'));
    const c = chips[ie]; tira.scrollTo({ left: c.offsetLeft - tira.offsetLeft - (tira.clientWidth - c.offsetWidth) / 2, behavior: quieto.matches || !foco ? 'auto' : 'smooth' });
    fAnt.disabled = ie === 0; fSig.disabled = ie === D.epocas.length - 1;
    lienzo.setAttribute('aria-label', `Mapa: ${ep.n}, ${ep.fecha}. Los pueblos están en la lista del texto.`);
    texto.replaceChildren(...(sel ? ficha(sel) : epoca()).filter(Boolean)); texto.scrollTop = 0;
    if (foco) texto.querySelector('h1').focus({ preventScroll: true });
  }
  function epoca() {
    const modo = ep.modo === 'fam' ? D.fam : D.modos[ep.modo];
    return [
      aviso ? el('p', { class: 'pb-aviso', role: 'status' }, aviso) : null,
      el('p', { class: 'pb-num' }, ep.fecha), el('h1', { tabindex: '-1' }, ep.n),
      el('p', { class: 'pb-cuerpo' }, ep.t),
      el('div', { class: 'pb-bloque' }, el('h2', {}, ep.id === 'naciones' ? 'Qué llama la atención' : ep.id === 'tribus' ? 'Cómo se reparte' : 'Qué ha cambiado'), el('p', {}, ep.cambio)),
      el('div', { class: 'pb-bloque' }, el('h2', {}, 'Pueblos de este mapa'),
        modo.map(([f, n]) => { const ps = ep.pueblos.filter(p => p.f === f); return ps.length ? el('div', { class: 'pb-familia' }, el('h3', {}, muestra(f, '', ctx), n), el('ul', {}, ps.map(p => el('li', {}, el('button', { type: 'button', onclick: () => elige(p, true) }, p.n))))) : null; })),
      el('div', { class: 'pb-bloque' }, el('h2', {}, 'Qué se discute'), el('p', {}, ep.duda)),
      el('div', { class: 'pb-bloque' }, el('h2', {}, 'Cómo leer el mapa'), el('div', { class: 'pb-leyenda' },
        [['<rect x="2" y="2" width="34" height="14" fill="currentColor" fill-opacity=".25"/>', 'Territorio bien conocido'],
          ['<rect x="2" y="2" width="34" height="14" fill="currentColor" fill-opacity=".25" stroke-dasharray="5 4"/>', 'Territorio aproximado'],
          ['<rect x="2" y="2" width="34" height="14" stroke-dasharray="5 4"/><path d="M4 16L16 2M13 16L25 2M22 16L34 2" stroke-width="1.3"/>', 'Territorio discutido'],
          ['<circle cx="19" cy="9" r="6" fill="currentColor"/>', 'Pueblo situado en un punto, sin límites conocidos'],
          ['<circle cx="19" cy="9" r="6"/>', 'Punto discutido'],
          ['<circle cx="19" cy="9" r="2" fill="currentColor"/>', 'Ciudad']].map(([s, t]) => el('div', {}, svg('0 0 38 18', s), t)))),
      el('div', { class: 'pb-bloque' }, el('h2', {}, 'Fuentes'), fuentes(ep.f), el('p', { class: 'pb-nota' }, 'Los artículos se han consultado sobre todo por sus resúmenes, no enteros.')),
      creditos()];
  }
  function ficha(p) {
    const [c, ct] = (p.m ? CERTP : CERT)[p.c], otras = D.donde[p.id].filter(e => e !== ep), r0 = p.r[0], texto0 = r0?.[3];
    const distinta = p.r.filter(r => r[4]);
    return [
      el('button', { class: 'pb-volver', type: 'button', onclick: () => elige(null, true) }, `‹ ${ep.n}, ${ep.fecha}`),
      el('h1', { tabindex: '-1' }, p.n), el('p', { class: 'pb-fam' }, muestra(p.f, '', ctx), fam(p.f)),
      el('p', { class: 'pb-cuerpo' }, p.t),
      texto0 ? el('blockquote', {}, el('p', {}, texto0), el('footer', {}, cita(r0), ' · Reina-Valera 1909')) : null,
      (texto0 ? p.r.slice(1) : p.r).length ? el('div', { class: 'pb-refs' }, (texto0 ? p.r.slice(1) : p.r).map(cita)) : null,
      distinta.length ? el('p', { class: 'pb-nota' }, distinta.map(r => `${r[2]} es ${r[4]} en otras Biblias.`).join(' ')) : null,
      el('div', { class: 'pb-bloque' }, el('h2', {}, c), ct ? el('p', {}, ct) : null),
      otras.length ? el('div', { class: 'pb-bloque' }, el('h2', {}, 'En otras épocas'), el('div', { class: 'pb-chips' }, otras.map(e => el('button', { class: 'pb-chip', type: 'button', onclick: () => ir(D.epocas.indexOf(e), p.id) }, e.n)))) : null,
      p.fu.length ? el('div', { class: 'pb-bloque' }, el('h2', {}, 'Fuentes'), fuentes(p.fu)) : null];
  }

  // ---------- cámara ----------
  const margen = () => ({ l: 14, r: 14, t: 62, b: 16 });
  const cerca = () => ep.vista === 'israel' ? 'israel' : 'canaan';
  function meta() {
    if (sel) {
      const [a, b, c, d] = sel.caja, q = encuadre([[a, b], [c, d]], W, H, { l: 46, r: 62, t: 78, b: 40 }, sel.m ? 30000 : 42000);
      // Un pueblo pequeño dentro de la vista actual no necesita otro encuadre
      if (sel.m && vista !== 'cerca') q.s = Math.min(q.s, 9000);
      if (ep.modo === 'noe') q.s = Math.min(q.s, 5000);
      return q;
    }
    return encuadre(encuadreDe(ep, vista === 'cerca' ? cerca() : vista), W, H, margen(), 60000);
  }
  const botones = () => { vistas.hidden = !!ep.solo; bCompleto.hidden = !ep.amplia; for (const [b, n] of [[bCerca, 'cerca'], [bTodo, 'todo'], [bCompleto, 'completo']]) b.setAttribute('aria-pressed', String(vista === n)); };
  const pon = () => { ctx.ponerSub(ep.id + (sel ? '-' + sel.id : '')); };
  function vuela(camara, mezcla) {
    if (!W) return; cancelAnimationFrame(anim); const a = v, b = camara ? acota(meta(), W, H) : v;
    if (!a || quieto.matches) { v = b || acota(meta(), W, H); k = 1; ant = null; pinta(); return; }
    const t0 = performance.now(), la = Math.log(a.s), lb = Math.log(b.s); k = mezcla ? 0 : 1;
    const f = t => {
      const q = Math.min(Math.max((t - t0) / 650, 0), 1), e = q < .5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2;
      if (camara) { const s = Math.exp(la + (lb - la) * e), z = Math.abs(b.s - a.s) < 1 ? e : (1 / a.s - 1 / s) / (1 / a.s - 1 / b.s); v = acota({ x: a.x + (b.x - a.x) * z, y: a.y + (b.y - a.y) * z, s }, W, H); }
      if (mezcla) k = e; if (q >= 1) { k = 1; ant = null; }
      pintaYa(); if (q < 1) anim = requestAnimationFrame(f);
    };
    anim = requestAnimationFrame(f);
  }
  function cambiaVista(n) { vista = n; botones(); if (sel) { sel = null; pon(); panel(); } tocado = false; vuela(true); }
  function elige(p, foco) {
    sel = p; aviso = ''; pon(); panel(foco); if (!p) { vuela(false); pinta(); return; }
    const [a, b, c, d] = p.caja, x = ((a + c) / 2 - v.x) * v.s, y = ((b + d) / 2 - v.y) * v.s, t = Math.max(c - a, d - b) * v.s;
    const dentro = Math.abs(x) < W / 2 - 40 && y > -H / 2 + 66 && y < H / 2 - 30, bien = p.m ? v.s > (ep.modo === 'noe' ? 1500 : 8000) || vista !== 'cerca' : t > 46 && t < Math.max(W, H) * 1.3;
    if (dentro && bien) pinta(); else { tocado = true; vuela(true); }
  }
  function ir(i, id) {
    if (i < 0 || i >= D.epocas.length || (i === ie && !id)) return;
    const antes = sel, busco = id || sel?.id; ant = ep; ie = i; ep = D.epocas[i]; prepara(ep); aviso = '';
    sel = ep.pueblos.find(p => p.id === busco) || null;
    if (antes && !sel) aviso = `${antes.n} no aparece en este mapa.`;
    // La cámara no se mueve al pasar de época, para poder comparar.
    const mueve = (sel && id) || (ep.solo && ep.solo !== vista) || ep.modo === 'noe' || ant.modo === 'noe';
    const previa = vista;
    if (ep.solo) vista = ep.solo; else if (ant.modo === 'noe') vista = ep.vista === 'todo' ? 'todo' : 'cerca';
    // Salvo si el imperio nuevo no cabe en la zona que se está viendo.
    else if (vista === 'todo' && ep.vista === 'completo') vista = 'completo'; else if (vista === 'completo' && !ep.amplia) vista = 'todo';
    const cambia = vista !== previa || (vista === 'completo' && !tocado && !sel);
    botones(); pon(); panel(true); vuela(mueve || cambia, true);
  }
  const zoom = (f, px = W / 2, py = H / 2) => {
    if (!v) return; cancelAnimationFrame(anim); k = 1; ant = null; tocado = true;
    const wx = (px - W / 2) / v.s + v.x, wy = (py - H / 2) / v.s + v.y, q = acota({ ...v, s: v.s * f }, W, H);
    q.x = wx - (px - W / 2) / q.s; q.y = wy - (py - H / 2) / q.s; v = acota(q, W, H); pinta();
  };

  // ---------- pintura ----------
  const pinta = () => { if (!sucio) sucio = requestAnimationFrame(pintaYa); };
  function pintaYa() {
    cancelAnimationFrame(sucio); sucio = 0; if (!W || !v) return;
    const o = oscuro(ctx), C = colores(o), t = o ? 1 : 0, dpr = Math.min(devicePixelRatio || 1, 2), r = RELIEVE.levante;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const X = x => (x - v.x) * v.s + W / 2, Y = y => (y - v.y) * v.s + H / 2;
    if (!base.im.levante && v.s * dpr > 36000 && X(r.x1) > 0 && X(r.x0) < W && Y(r.y1) > 0 && Y(r.y0) < H) pide('levante');
    pintaBase(g, v, W, H, C, base.im);
    if (ant && k < 1) pintaTierras(g, v, W, H, dpr, o, ant, 1 - k, null);
    pintaTierras(g, v, W, H, dpr, o, ep, k, sel); pintaLineas(g, v, W, H, C, base.lin);

    const cajas = [[0, 0, 108, 60], [W - vistas.offsetWidth - 14, 0, W, 60], [W - 60, H - 112, W, H]], choca = c => cajas.some(d => c[0] < d[2] && c[2] > d[0] && c[1] < d[3] && c[3] > d[1]);
    // Un rótulo no puede quedar más cerca de otro punto que del suyo.
    const hasta = (c, q) => Math.hypot(Math.max(c[0] - q.x, 0, q.x - c[2]), Math.max(c[1] - q.y, 0, q.y - c[3]));
    const ajeno = (c, de) => puntos.some(q => q !== de && hasta(c, q) < hasta(c, de) + 5);
    const letra = (s, x, y, { peso = 600, tam = 13, color = C.tinta, fam = 'Inter, system-ui, sans-serif', op = null, forzar = false, esp = 0, de = null } = {}) => {
      g.font = `${peso} ${tam}px ${fam}`; if ('letterSpacing' in g) g.letterSpacing = esp + 'px';
      const w = g.measureText(s).width; let ok = false;
      for (const [dx, dy] of op ? op(w, tam) : [[-w / 2, tam * .36]]) {
        let tx = x + dx, ty = y + dy; if (forzar) { tx = Math.min(Math.max(tx, 6), W - w - 6); ty = Math.min(Math.max(ty, 76), H - 8); }
        const c = [tx - 3, ty - tam, tx + w + 3, ty + 4];
        if (!forzar && (c[0] < 2 || c[2] > W - 2 || c[1] < 2 || c[3] > H - 2 || choca(c) || (de && ajeno(c, de)))) continue;
        cajas.push(c); g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = C.fondo; g.globalAlpha = .85 * k; g.strokeText(s, tx, ty); g.globalAlpha = k; g.fillStyle = color; g.fillText(s, tx, ty); g.globalAlpha = 1; ok = true; break;
      }
      if ('letterSpacing' in g) g.letterSpacing = '0px'; return ok;
    };
    const lado = R => (w, h) => [[R, h * .36], [-R - w, h * .36], [-w / 2, -R - 2], [-w / 2, R + h], [2, R + h], [-w - 2, R + h]];
    // pueblos situados en un punto
    const puntos = ep.pueblos.filter(p => p.m).map(p => ({ p, x: X(p.m[0]), y: Y(p.m[1]) })).filter(q => q.x > -10 && q.x < W + 10 && q.y > -10 && q.y < H + 10);
    const cerca1 = v.s > 9000 || ep.modo === 'noe';
    for (const q of puntos) {
      const { p, x, y } = q, es = p === sel, R = es ? 8 : cerca1 ? 6 : 4.5, c = TINTE[p.f][t];
      g.globalAlpha = k * (sel && !es ? .55 : 1); g.beginPath(); g.arc(x, y, R + 2, 0, TAU); g.fillStyle = C.fondo; g.fill();
      g.beginPath(); g.arc(x, y, R, 0, TAU); g.fillStyle = p.c === 'disc' ? C.fondo : c; g.fill(); g.strokeStyle = es ? C.tinta : c; g.lineWidth = 2.2; g.stroke(); g.globalAlpha = 1;
      cajas.push([x - R, y - R, x + R, y + R]);
    }
    const nom = p => p.k || p.n;
    if (sel) { const q = puntos.find(q => q.p === sel); if (q) letra(nom(sel), q.x, q.y, { peso: 700, tam: 16, op: lado(13) }) || letra(nom(sel), q.x, q.y - 22, { peso: 700, tam: 16, forzar: true }); }
    // territorios
    const ar = ep.orden.filter(p => visible(p, v, W, H)).map(p => ({ p, w: (p.caja[2] - p.caja[0]) * v.s, h: (p.caja[3] - p.caja[1]) * v.s })).sort((a, b) => (b.p === sel) - (a.p === sel) || b.p.a - a.p.a);
    for (const { p, w, h } of ar) {
      const es = p === sel; if (!es && (Math.max(w, h) < 22)) continue;
      let x = X(p.lm[0]), y = Y(p.lm[1]);
      if (x < 30 || x > W - 30 || y < 66 || y > H - 14) { const q = dentroDe(p); if (!q) continue; [x, y] = q; }
      const tam = es ? 17 : w > 220 && h > 120 ? 16 : w > 90 ? 14 : 13;
      letra(nom(p), x, y, { peso: es ? 700 : 600, tam, color: sel && !es ? C.gris : C.tinta, forzar: es, op: es ? null : (a, b) => [[-a / 2, b * .36], [-a / 2, b * 1.5], [-a / 2, -b * .7], [-a * .2, b * .36], [-a * .8, b * .36]] });
    }
    for (const q of puntos) if (q.p !== sel && (cerca1 || q.p.f !== 'canaan')) letra(nom(q.p), q.x, q.y, { peso: 600, tam: 13, color: sel ? C.gris : C.tinta, op: lado(10), de: q });
    // ciudades
    for (const c of ep.ciudades) {
      const x = X(c.m[0]), y = Y(c.m[1]); if (x < 0 || y < 0 || x > W || y > H || puntos.some(q => Math.hypot(q.x - x, q.y - y) < 9)) continue;
      const libre = !choca([x - 3, y - 3, x + 3, y + 3]); if (!libre) continue;
      if (letra(c[0], x, y, { peso: 400, tam: 13, color: C.gris, op: lado(6) })) { g.globalAlpha = k; g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fillStyle = C.tinta; g.fill(); g.strokeStyle = C.fondo; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1; cajas.push([x - 3, y - 3, x + 3, y + 3]); }
    }
    const z = Math.log2(v.s / 4000);
    for (const [tipo, s, lon, lat, zm] of D.rotulos) { if (z < zm - .5) continue; const [a, b] = mx(lon, lat); letra(s, X(a), Y(b), { peso: 'italic 400', tam: 14, color: C.agua, fam: 'Newsreader, Georgia, serif' }); }
  }
  // Un punto visible dentro del territorio, lo más centrado posible, para rotular imperios que se salen del cuadro.
  function dentroDe(p) {
    let m = null, md = 1e9; const dpr = Math.min(devicePixelRatio || 1, 2); g.save(); mundo(g, v, W, H, dpr);
    for (let i = 0; i <= 14; i++) for (let j = 0; j <= 12; j++) {
      const x = 36 + (W - 72) * i / 14, y = 76 + (H - 98) * j / 12, d = Math.hypot(x - X0(p), y - Y0(p)); if (d >= md) continue;
      if (g.isPointInPath(p.camino, x * dpr, y * dpr, 'evenodd') && !ep.orden.some(q => q !== p && !q.linea && q.a < p.a && g.isPointInPath(q.camino, x * dpr, y * dpr, 'evenodd'))) { md = d; m = [x, y]; }
    }
    g.restore(); return m;
  }
  const X0 = p => Math.min(Math.max((p.lm[0] - v.x) * v.s + W / 2, 50), W - 50), Y0 = p => Math.min(Math.max((p.lm[1] - v.y) * v.s + H / 2, 74), H - 22);

  // ---------- gestos ----------
  function pueblosEn(x, y, rad) {
    let m = null, md = rad;
    for (const p of ep.pueblos) if (p.m) { const d = Math.hypot((p.m[0] - v.x) * v.s + W / 2 - x, (p.m[1] - v.y) * v.s + H / 2 - y); if (d < md) { md = d; m = p; } }
    if (m) return m;
    const dpr = Math.min(devicePixelRatio || 1, 2); g.save(); mundo(g, v, W, H, dpr);
    // «orden» va de mayor a menor: gana el último, el más pequeño.
    for (const p of ep.orden) if (!p.linea && g.isPointInPath(p.camino, x * dpr, y * dpr, 'evenodd')) m = p;
    if (!m) for (const p of ep.orden) if (p.linea) { g.lineWidth = 16 * K / v.s; if (g.isPointInStroke(p.camino, x * dpr, y * dpr) || g.isPointInPath(p.camino, x * dpr, y * dpr)) m = p; }
    g.restore(); return m;
  }
  const dedos = new Map(); let inicio = null, movido = false;
  const pos = e => { const r = lienzo.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  on(lienzo, 'pointerdown', e => { if (e.button) return; punta.hidden = true; try { lienzo.setPointerCapture(e.pointerId); } catch (_) {} dedos.set(e.pointerId, pos(e)); if (dedos.size === 1) { inicio = pos(e); movido = false; } else movido = true; });
  on(lienzo, 'pointermove', e => {
    const a = dedos.get(e.pointerId), b = pos(e); if (!v) return;
    if (!a) {
      if (e.pointerType !== 'mouse') return; const p = pueblosEn(...b, 14); lienzo.style.cursor = p ? 'pointer' : ''; punta.hidden = !p;
      if (p) { punta.textContent = p.n; punta.style.transform = `translate(${Math.min(b[0] + 14, W - punta.offsetWidth - 8)}px,${Math.max(b[1] - 40, 4)}px)`; } return;
    }
    if (dedos.size === 1) {
      if (!movido && Math.hypot(b[0] - inicio[0], b[1] - inicio[1]) < 7) return;
      movido = tocado = true; cancelAnimationFrame(anim); k = 1; ant = null;
      v = acota({ ...v, x: v.x - (b[0] - a[0]) / v.s, y: v.y - (b[1] - a[1]) / v.s }, W, H); dedos.set(e.pointerId, b); pinta();
    } else if (dedos.size === 2) {
      const o = [...dedos].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(b[0] - o[0], b[1] - o[1]);
      const m0 = [(a[0] + o[0]) / 2, (a[1] + o[1]) / 2], m1 = [(b[0] + o[0]) / 2, (b[1] + o[1]) / 2];
      dedos.set(e.pointerId, b); v = acota({ ...v, x: v.x - (m1[0] - m0[0]) / v.s, y: v.y - (m1[1] - m0[1]) / v.s }, W, H); zoom(d1 / Math.max(d0, 1), m1[0], m1[1]);
    }
  });
  const suelta = e => { if (!dedos.delete(e.pointerId) || dedos.size || movido || e.type === 'pointercancel') return; const p = pueblosEn(...pos(e), 22); if (p !== sel) elige(p); };
  on(lienzo, 'pointerup', suelta); on(lienzo, 'pointercancel', suelta); on(lienzo, 'pointerleave', () => { punta.hidden = true; });
  on(lienzo, 'wheel', e => { e.preventDefault(); const [x, y] = pos(e); zoom(Math.exp(-e.deltaY * (e.deltaMode ? .05 : e.ctrlKey ? .01 : .0016)), x, y); }, { passive: false });
  on(document, 'keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); ir(ie + 1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); ir(ie - 1); } else if (e.key === 'Escape' && sel) elige(null, true);
  });
  vista = ep.vista === 'todo' || ep.vista === 'completo' ? ep.vista : 'cerca';
  // Si la dirección trae un pueblo lejano, se parte del mapa entero.
  if (sel && vista === 'cerca') { const a = cajaVista(cerca()); if (sel.lm[0] < a[0][0] || sel.lm[0] > a[1][0] || sel.lm[1] > a[0][1] || sel.lm[1] < a[1][1]) vista = ep.amplia ? 'completo' : 'todo'; }
  const ro = new ResizeObserver(() => {
    const w = caja.clientWidth, h = caja.clientHeight; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; const dpr = Math.min(devicePixelRatio || 1, 2); lienzo.width = Math.round(W * dpr); lienzo.height = Math.round(H * dpr);
    v = tocado && v ? acota(v, W, H) : acota(meta(), W, H); pintaYa();
  });
  const alTema = () => { pinta(); raiz.querySelectorAll('.pb-color').forEach(s => { s.style.setProperty('--c', TINTE[s.dataset.f]?.[oscuro(ctx) ? 1 : 0] || s.style.getPropertyValue('--c')); }); };
  ro.observe(caja); avisar.add(alTema); limpiar.push(() => { ro.disconnect(); cancelAnimationFrame(anim); cancelAnimationFrame(sucio); });
  botones(); panel();
}
