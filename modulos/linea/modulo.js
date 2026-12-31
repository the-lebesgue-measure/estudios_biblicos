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
  const [D, S] = await Promise.all([ctx.leerJSON('linea.json'), ctx.leerJSON('dibujos.json')]);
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
  const capa = crear('div', 'capa', null, lienzo);
  const ayuda = crear('div', 'ayuda', 'Pellizca para acercar y toca un personaje', lienzo);
  const ctrl = crear('div', 'controles', null, marco);
  const boton = (t, a, f, p = ctrl) => { const b = crear('button', null, t, p); b.type = 'button'; b.setAttribute('aria-label', a); b.addEventListener('click', f); return b; };
  boton('+', 'Acercar', () => zoomBoton(2)); boton('−', 'Alejar', () => zoomBoton(.5));
  const bTodo = boton('Todo', 'Ver toda la línea', () => { cerrar(); volar(U / 2, k0, 0); }); bTodo.className = 'txt';
  boton('?', 'Cómo leer la línea', () => abrirInfo());
  const ficha = crear('section', 'ficha', null, marco); ficha.hidden = true; ficha.tabIndex = -1;

  const chips = D.eras.map(e => {
    const b = crear('button', 'era', null, barra); b.type = 'button';
    crear('i', null, null, b).style.background = e.col[2]; b.append(e.c);
    b.addEventListener('click', () => irEra(e)); return b;
  });

  const evs = D.eventos.map((e, i) => {
    const b = crear('button', 'ev'); b.type = 'button'; b.dataset.id = e.id;
    b.setAttribute('aria-label', e.t + ', ' + e.f);
    const d = crear('span', 'dib', null, b); crear('span', 'rot c-' + e.c, e.t, b);
    b.addEventListener('click', () => { if (!movido) abrir(e); });
    b.addEventListener('focus', () => { if (b.matches(':focus-visible') && !visibleX(e)) volar(e.u, Math.max(k, e.k)); });
    return Object.assign(e, { i, el: b, d, u: ux(e.y), on: false });
  });
  // orden de lectura = orden del tiempo
  evs.forEach(e => { e.el.hidden = true; capa.append(e.el); });
  const pintarDib = (caja, id) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 120 120'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = S[id] || ''; caja.replaceChildren(s); };

  // --- medidas
  let W = 0, H = 0, tam = 80, filaH = 118, filas = 3, escena = 400, ejeH = 44, altoCarr = 0, k0 = 1, kM = 10, k = 0, cx = U / 2, sy = 0, sel = null, dpr = 1;
  const FH = 21, CAP = 13, CAB = 30;
  function medir() {
    const r = lienzo.getBoundingClientRect(); if (!r.width || !r.height) return;
    const antesTodo = !k || Math.abs(k - k0) < 1e-6;
    W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    tam = W < 640 ? 82 : 108; filaH = tam + 38;
    filas = lim(Math.floor((H * (W < 640 ? .76 : .72) - 12 - ejeH) / filaH), 1, 4);
    escena = 12 + filas * filaH + 4;
    let y = 6;
    for (const g of D.grupos) { g.y = y; y += CAB; for (const c of g.c) { if (c.n) { c.cy = y; y += CAP; } c.y = y; y += FH; } y += 6; }
    altoCarr = y + 70;
    raiz.style.setProperty('--tam', tam + 'px'); raiz.style.setProperty('--celda', tam + 14 + 'px');
    k0 = (W - Math.min(W * .22, 130)) / U;
    // zoom mínimo al que cabe cada suceso, por importancia
    const w = tam + 14, puestos = Array.from({ length: filas }, () => []);
    const orden = [...evs].sort((a, b) => a.p - b.p || a.u - b.u);
    kM = k0 * 4;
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
    k = antesTodo ? k0 : lim(k, k0, kM);
    if (antesTodo) cx = U / 2;
    pedir();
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
    libros(x0, x1, y) { this.cada(x0, x1, 130, (x, i) => [[-40, 14, 46], [-24, 18, 56], [-4, 12, 40], [10, 20, 60 - i % 2 * 12], [32, 14, 48]].forEach(q => g2.fillRect(x + q[0], y - q[2], q[1], q[2]))); },
  };
  const FU = "600 11.5px system-ui,sans-serif";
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
        g2.globalAlpha = .55; g2.fillStyle = e.v[1];
        PAI[e.pai](Math.max(px(e.a), -4e3), Math.min(px(e.b), W + 4e3), suelo(0)); g2.globalAlpha = 1;
        for (let r = 0; r < filas; r++) { curva(x0, x1, suelo(r), r); g2.lineTo(x1, escena); g2.lineTo(x0, escena); g2.fillStyle = e.v[Math.min(1 + r, 4)]; g2.fill(); }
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
      const T = base + ejeH;
      for (const g of D.grupos) {
        if (T + g.y > H) break;
        g2.fillStyle = tema.tinta; g2.font = '700 13px system-ui,sans-serif'; g2.fillText(g.n, 10, T + g.y + 17);
        for (const c of g.c) {
          const y = T + c.y; if (y > H || y + FH < y0) continue;
          if (c.n) { g2.fillStyle = tema.suave; g2.font = '600 10.5px system-ui,sans-serif'; g2.fillText(c.n, 10, T + c.cy + 6); }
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
      g2.fillStyle = '#fff'; pegado(e.n, '700 13px system-ui,sans-serif', a, b, ejeY + 14) || pegado(e.c, '700 11.5px system-ui,sans-serif', a, b, ejeY + 14, 3);
    }
    marcas(ejeY);
    if (sel) {
      const alt = sel.alt || (sel.c && sel.c.s ? [sel.y0, sel.y1] : null);
      if (alt) { const a = px(ux(alt[0])), b = px(ux(alt[1])); g2.fillStyle = '#ffd05c'; g2.fillRect(a, ejeY - 4, Math.max(3, b - a), 5); }
      if (sel.el) { const x = px(sel.u); g2.fillStyle = '#ffd05c'; g2.fillRect(x - 1, ejeY + ejeH, 2, H); }
    }
    for (const e of evs) { const x = px(e.u); if (x < -9 || x > W + 9) continue; g2.fillStyle = e === sel ? '#ffd05c' : '#fff'; g2.globalAlpha = e.on || e === sel ? 1 : .55; g2.beginPath(); g2.arc(x, ejeY, e === sel ? 6 : e.on ? 4 : 2.5, 0, 7); g2.fill(); } g2.globalAlpha = 1;
    // personajes
    const m = tam;
    for (const e of evs) {
      const x = px(e.u), on = (k >= e.k * .999 || e === sel) && x > -m && x < W + m && base > -20;
      if (on !== e.on) { e.on = on; e.el.hidden = !on; if (on && !e.hecho) { pintarDib(e.d, e.id); e.hecho = 1; } }
      if (on) e.el.style.transform = `translate3d(${(x - (tam + 14) / 2).toFixed(1)}px,${(12 + e.fila * filaH - sy).toFixed(1)}px,0)`;
    }
    capa.style.clipPath = `inset(0 0 ${Math.max(0, H - ejeY)}px 0)`;
    let act = 0; D.eras.forEach((e, i) => { if (cx >= e.a) act = i; });
    if (act !== chipOn) { chipOn = act; chips.forEach((c, i) => c.setAttribute('aria-pressed', i === act)); const c = chips[act]; barra.scrollTo({ left: c.offsetLeft - barra.clientWidth / 2 + c.offsetWidth / 2, behavior: quieto ? 'auto' : 'smooth' }); }
  }
  let chipOn = -1, guias = [], textos = [];
  const PASOS = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  const FM = '500 11px system-ui,sans-serif';
  function calcular() { // años redondos que caben; las mismas marcas guían el eje y los carriles
    const xs = []; textos = []; let ult = -1e9;
    for (let i = 1; i < E.length; i++) {
      const [ya, a] = E[i - 1], [yb, b] = E[i], x0 = px(a), x1 = px(b); if (x1 < -60 || x0 > W + 60) continue;
      if (i === 1) { ult = Math.max(x0, 0) + 62; continue; }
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
    const a = px(0), b = px(E[1][1]); if (b > 0) pegado('Sin fecha', FM, a, b, ejeY + 34);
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
    ev.preventDefault(); parar(); quitarAyuda();
    const u = ev.deltaMode === 1 ? 18 : 1;
    if (ev.shiftKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) { cx += (ev.deltaX || ev.deltaY) * u / k; pedir(); }
    else zoomEn(Math.exp(-lim(ev.deltaY * u, -120, 120) * (ev.ctrlKey ? .01 : .0022)), ev.clientX - lienzo.getBoundingClientRect().left);
  }, { passive: false });
  lienzo.addEventListener('keydown', ev => {
    const t = { ArrowRight: [60, 0], ArrowLeft: [-60, 0], ArrowDown: [0, 50], ArrowUp: [0, -50] }[ev.key];
    if (t) { cx += t[0] / k; sy += t[1]; pedir(); } else if (ev.key === '+') zoomBoton(1.6); else if (ev.key === '-') zoomBoton(1 / 1.6); else return;
    ev.preventDefault();
  });
  marco.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !ficha.hidden) cerrar(); });
  lienzo.addEventListener('click', ev => {
    if (movido || ev.target.closest('.ev')) return;
    const r = lienzo.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, base = escena - sy;
    if (y > Math.max(0, base) + ejeH) for (const c of carriles) { const cy = base + ejeH + c.y; if (y >= cy - 2 && y < cy + FH) { const s = c.s.filter(s => x >= px(s.a) - 5 && x <= px(s.b) + 5).sort((p, q) => Math.abs((px(p.a) + px(p.b)) / 2 - x) - Math.abs((px(q.a) + px(q.b)) / 2 - x))[0]; if (s) return abrirFranja(s); } }
    cerrar();
  });
  const quitarAyuda = () => ayuda.classList.add('fuera'); const tAyuda = setTimeout(quitarAyuda, 6000);

  // --- ficha
  function enlaces(r, p) {
    const caja = crear('div', 'estudios');
    for (const [l, c] of r) { const h = ctx.enlace(l, c), n = nombres.get(l); if (!h || !n) continue; const a = crear('a', null, n + ' ' + c, caja); a.href = h; }
    if (caja.children.length) { crear('div', 'sub2', 'Leer el estudio', p); p.append(caja); }
  }
  function cabecera(dib, color, titulo, fecha) {
    ficha.replaceChildren(); const cab = crear('div', 'cab', null, ficha);
    if (dib) { const d = crear('div', 'gran', null, cab); d.style.background = color; pintarDib(d, dib); }
    const t = crear('div', 'tit', null, cab); const h = crear('div', 'titulo', titulo, t); h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); if (fecha) crear('div', 'fecha', fecha, t);
    const x = boton('×', 'Cerrar', () => { const s = sel; cerrar(); if (s && s.el) s.el.focus({ preventScroll: true }); }, cab); x.className = 'x'; return t;
  }
  function mostrar() { ficha.hidden = false; ficha.scrollTop = 0; quitarAyuda(); marco.classList.add('con'); ficha.focus({ preventScroll: true }); }
  function abrir(e, ms) {
    sel = e; const era = eraPor.get(e.era);
    const t = cabecera(e.id, era.col[1], e.t, e.f); crear('div', 'cert c-' + e.c, CERT[e.c][0], t);
    crear('div', 'cuerpo', e.txt, ficha); if (e.nota) crear('div', 'nota', e.nota, ficha);
    if (e.c === 'f' || e.c === 'p') {
      const v = carriles.filter(c => c.n && c.n !== 'Quién domina la región').map(c => [c, c.s.find(s => e.y >= s.y0 && e.y < s.y1)]).filter(q => q[1]);
      if (v.length) { crear('div', 'sub2', 'Al mismo tiempo', ficha); const b = crear('div', 'mismo', null, ficha); v.forEach(([c, s]) => { const q = boton('', c.n + ': ' + s.t, () => abrirFranja(s), b); crear('i', null, null, q).style.background = c.col; q.append((c.n === s.t ? '' : c.n.replace(' y los reinos griegos', '') + ': ') + s.t); }); }
    }
    enlaces(e.r, ficha);
    const n = crear('div', 'pasos2', null, ficha), a = evs[e.i - 1], b = evs[e.i + 1];
    if (a) boton('‹ ' + a.t, 'Anterior: ' + a.t, () => abrir(a), n); else crear('span', null, null, n);
    if (b) boton(b.t + ' ›', 'Siguiente: ' + b.t, () => abrir(b), n);
    mostrar(); ctx.ponerSub(e.id);
    evs.forEach(q => q.el.classList.toggle('sel', q === e));
    const kk = Math.max(k, e.k * 1.01, k0 * 2.2); volar(e.u + desvio(kk), kk, W < 900 ? lim(12 + e.fila * filaH - 8, 0, syMax()) : 0, ms);
  }
  function abrirFranja(s) {
    evs.forEach(q => q.el.classList.remove('sel')); sel = s; const n = s.c.n;
    const id = n === 'Israel y Judá' ? (s.y0 >= -1050 && s.y1 <= -580 ? 'g-juda' : null) : n === 'Reino del norte' ? 'g-israel' : n ? 'g-imperio' : D.grupos.find(g => g.n === 'Escritos').c.includes(s.c) ? 'g-escrito' : 'g-profeta';
    const t = cabecera(id, s.c.col, s.t, s.f || (s.y0 < 0 && s.y1 < 0 ? `${Math.round(-s.y0)}-${anio(s.y1)}` : `${s.y0 < 0 ? anio(s.y0) + ' ' : Math.round(s.y0)}-${s.y0 < 0 ? ' ' : ''}${anio(s.y1)}`));
    if (n) crear('div', 'cert', n, t); if (s.txt) crear('div', 'cuerpo', s.txt, ficha); enlaces(s.r, ficha); mostrar();
    const kk = Math.max(k, Math.min((W * .5) / Math.max(s.b - s.a, .5), k0 * 9)), m = (s.a + s.b) / 2;
    volar(m + desvio(kk), kk, W < 900 ? lim(escena + ejeH + s.c.y - H * .22, 0, syMax()) : sy);
  }
  function abrirInfo() {
    sel = null; cabecera(null, null, 'Cómo leer la línea', null);
    crear('div', 'cuerpo', 'Arriba están los sucesos. Al acercarte aparecen más. Debajo, en paralelo, van los reyes, las personas, los escritos y los pueblos de alrededor: baja con el dedo para verlos y toca cualquiera.', ficha);
    const l = crear('div', 'leyenda', null, ficha); for (const c of 'fpds') { const q = crear('div', null, null, l); crear('span', 'cert c-' + c, CERT[c][0], q); crear('span', null, CERT[c][1], q); }
    crear('div', 'cuerpo', 'La escala cambia de una época a otra: la vida de Jesús ocupa más sitio que siglos enteros. Mira los años del eje. Los reyes siguen la cronología de Edwin Thiele, y otras propuestas varían unos diez años.', ficha);
    crear('div', 'nota', D.creditos || '', ficha); mostrar(); pedir();
  }
  function cerrar() { if (ficha.hidden && !sel) return; sel = null; ficha.hidden = true; marco.classList.remove('con'); evs.forEach(q => q.el.classList.remove('sel')); ctx.ponerSub(''); pedir(); }

  const ro = new ResizeObserver(medir); ro.observe(lienzo);
  const quitarTema = ctx.alCambiarTema ? ctx.alCambiarTema(t => { if (t === 'claro' || t === 'oscuro') ctx.tema = t; leerTema(); pedir(); }) : null;
  medir(); pintar();
  const ini0 = evs.find(e => e.id === ctx.sub), ini1 = eraPor.get(ctx.sub);
  if (ini0) abrir(ini0, 1); else if (ini1) irEra(ini1);
  return () => { ro.disconnect(); if (typeof quitarTema === 'function') quitarTema(); clearTimeout(tAyuda); parar(); cancelAnimationFrame(pend); };
}
