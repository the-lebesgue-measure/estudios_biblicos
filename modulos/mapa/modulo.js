// Mapa de referencias cruzadas: un arco por referencia, entre los versículos que une.
// El eje horizontal es la Biblia entera, versículo a versículo. Se mide en versículos («mundo»).
// De cercano a lejano: violeta, malva, azul, turquesa, rosa, arena, esmeralda y oro.
const PALETA = [[.50, .30, .90], [.70, .36, .86], [.32, .50, .95], [.16, .72, .76], [.90, .34, .48], [.93, .66, .42], [.24, .74, .48], [.90, .80, .36]];
// En claro, los mismos tonos como tinta sobre papel.
const TINTAS = [[.36, .16, .74], [.58, .18, .66], [.13, .32, .80], [.02, .47, .52], [.80, .14, .30], [.78, .42, .08], [.05, .50, .27], [.60, .50, .04]];
const TEMAS = {
  oscuro: {pal: PALETA, franja: '#100c17', barra1: '#a99dba', barra2: '#5f5470', marca: '#f0c987', aura: '#f0c98733', punto: '#fbe3b4', numero: '#cfc4d2', tinta: '#f1ecf0', suave: '#b9adbd', corte: '#54495c', base: '#ffffff40'},
  claro: {pal: TINTAS, franja: '#fbf7f2', barra1: '#8d7a86', barra2: '#c5b6bf', marca: '#8a1f3c', aura: '#8a1f3c2b', punto: '#8a1f3c', numero: '#5d5058', tinta: '#2a2025', suave: '#685b63', corte: '#c9bac0', base: '#2a202566'},
};
const ULT = PALETA.length - 1;
const tono = d => limitar(d ** .8, 0, 1) * ULT;
const REGLA = 84;          // alto de la franja con libros, capítulos y versículos
const SXMAX = 56;          // zoom máximo: píxeles por versículo
const SEG = 32;            // tramos por medio arco

const VS = `#version 300 es
precision highp float;
in vec3 aPata;             // pie del arco, el otro extremo y peso según los votos
uniform vec2 uCam;         // borde izquierdo: parte entera y fracción
uniform float uY, uTotal; uniform vec2 uVer; // vista en mundo: borde inferior, ancho y alto
uniform vec3 uPal[${PALETA.length}];
out vec4 vCol;
void main(){
  float pie=aPata.x, D=abs(aPata.y-aPata.x), s=sign(aPata.y-aPata.x), r=D*.5;
  float rel=(pie-uCam.x)-uCam.y;
  float m=uVer.x*.01, n=uVer.y*.01;
  float a=s>0.?-rel-m:rel-uVer.x-m, b=s>0.?uVer.x-rel+m:rel+m;
  a=clamp(a,0.,r); b=clamp(b,0.,r);
  // Curva con u = tan(ángulo/2), sin asin ni sin: en muchos móviles son imprecisos y con zoom desplazan la línea.
  float u0=sqrt(a/(D-a)), u1=sqrt(b/(D-b)), yb=uY-n, yt=uY+uVer.y+n;
  if(yb>=r) u1=0.; else if(yb>0.) u0=max(u0,yb/(r+sqrt((r-yb)*(r+yb))));
  if(yt<r) u1=min(u1,yt/(r+sqrt((r-yt)*(r+yt))));
  float u=mix(u0,u1,float(gl_VertexID)/${SEG}.), q=1.+u*u;
  gl_Position = u1<=u0 ? vec4(2.,2.,2.,1.) :
    vec4((rel+s*D*u*u/q)/uVer.x*2.-1.,(D*u/q-uY)/uVer.y*2.-1.,0.,1.);
  float c=clamp(pow(D/uTotal,.8),0.,1.)*${ULT}.; int i=int(min(c,${ULT - 1}.));
  vCol=vec4(mix(uPal[i],uPal[i+1],c-float(i)),1.)*aPata.z/16.;
}`;
const FS = `#version 300 es
precision mediump float; in vec4 vCol; out vec4 o; void main(){o=vCol;}`;
const VS2 = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(p,0.,1.);}`;
const FS2 = `#version 300 es
precision highp float; uniform sampler2D uT; uniform float uK, uHalo, uClaro; out vec4 o;
vec3 viva(vec4 a){vec3 c=a.rgb/max(a.a,1e-4); float g=dot(c,vec3(.3,.55,.15)); return max(vec3(0.),mix(vec3(g),c,1.35));}
void main(){
  ivec2 t=textureSize(uT,0); vec2 q=gl_FragCoord.xy/vec2(t);
  vec4 a=texelFetch(uT,ivec2(gl_FragCoord.xy),0);
  vec4 h=vec4(0.); // halo: la misma imagen, desenfocada
  if(uHalo>0.) for(int i=0;i<5;i++){float w=float(i)*1.2566; vec2 d=vec2(cos(w),sin(w))/vec2(t);
    h+=textureLod(uT,q+d*5.,2.)*.11+textureLod(uT,q+d*18.,4.)*.09;}
  if(uClaro>.5){
    vec3 papel=vec3(.984,.969,.949);
    vec3 tinta=a.a>0.?viva(a):vec3(1.); float d=1.-exp(-uK*a.a*.9);
    o=vec4(papel*mix(vec3(1.),clamp(tinta,0.,1.),pow(d,1.2)*.94),1.); return;
  }
  float i=1.-exp(-uK*a.a), j=1.-exp(-uK*h.a*.5);
  vec3 f=mix(vec3(.030,.024,.045),vec3(.062,.046,.088),exp(-q.y*2.2));
  vec3 c=viva(a), e=viva(h);
  // Las zonas con pocos arcos quedan tenues y los cruces brillan.
  vec3 v=f+c*pow(i,1.25)*1.02+e*j*.24+pow(i,6.)*vec3(.09,.08,.10);
  v/=max(1.,max(v.r,max(v.g,v.b)));
  o=vec4(v+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.,1.);}`;

const sinTildes = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const miles = n => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const limitar = (x, a, b) => Math.max(a, Math.min(b, x));
function el(tipo, props = {}, ...hijos) {
  const e = document.createElement(tipo);
  for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v);
  e.append(...hijos);
  return e;
}
function color(d, total, pal) {
  const c = tono(d / total), i = Math.min(ULT - 1, Math.floor(c)), f = c - i;
  return `rgb(${pal[i].map((x, j) => Math.round(255 * Math.min(1, x + (pal[i + 1][j] - x) * f))).join()})`;
}

export async function montar(raiz, ctx) {
  const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let vivo = true, cuadro = 0;
  const limpiar = [];
  const oir = (o, t, f, op) => { o.addEventListener(t, f, op); limpiar.push(() => o.removeEventListener(t, f, op)); };

  // ---------- Interfaz ----------
  const cGL = el('canvas', {className: 'gl'}), c2 = el('canvas');
  const lienzos = el('div', {className: 'lienzos', tabIndex: 0, role: 'application',
    'aria-label': 'Mapa de referencias. Flechas para moverte, más y menos para el zoom, cero para verlo entero. También puedes buscar un versículo.'}, cGL, c2);
  const caja = el('input', {type: 'search', placeholder: 'Buscar: Juan 3:16', autocomplete: 'off', enterKeyHint: 'search', 'aria-label': 'Buscar un libro, capítulo o versículo'});
  const sug = el('div', {className: 'sug'}), aviso = el('p', {className: 'aviso', role: 'status', textContent: 'Cargando las referencias…'});
  const barra = el('form', {className: 'barra'}, caja, sug, aviso);
  const icono = d => { const t = document.createElement('template'); t.innerHTML = `<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>`; return t.content; };
  const bot = (n, d, f) => { const b = el('button', {type: 'button', 'aria-label': n, title: n, onclick: f}); b.append(icono(d)); return b; };
  const zoom = el('div', {className: 'zoom'},
    bot('Acercar', 'M10 4v12M4 10h12', () => acercar(2.5)), bot('Alejar', 'M4 10h12', () => acercar(.4)),
    bot('Ver toda la Biblia', 'M2 15a8 8 0 0 1 16 0M2 15h16', () => { elegir(null); irATodo(); }),
    bot('Qué es este mapa', 'M10 9v6M10 5.2v.1', () => elegir({t: 'info'})));
  const ficha = el('section', {className: 'ficha', hidden: true, 'aria-label': 'Detalle'});
  const bajar = el('button', {type: 'button', className: 'bajar', hidden: true, onclick: () => volar(cam.x, cam.x + W / cam.s)});
  bajar.append(icono('M10 4v12M5 11l5 5 5-5'), 'Bajar a los versículos');
  raiz.append(lienzos, barra, zoom, bajar, ficha);
  const g2 = c2.getContext('2d');
  // Tema: el que resuelva light-dark() aquí dentro, así sigue al de la página y al del sistema.
  const sonda = el('i', {className: 'sonda', hidden: true}); raiz.append(sonda);
  const leerTema = () => ctx.tema ? TEMAS[ctx.tema] : getComputedStyle(sonda).color === 'rgb(255, 255, 255)' ? TEMAS.oscuro : TEMAS.claro;
  let C = leerTema();

  // ---------- Datos ----------
  let L, bin;
  try { [{libros: L}, bin] = await Promise.all([ctx.leerJSON('libros.json'), ctx.leer('referencias.bin')]); }
  catch (e) {
    console.error(e);
    aviso.textContent = 'No se pudieron cargar las referencias. Revisa la conexión y recarga la página.';
    return () => limpiar.forEach(f => f());
  }
  if (!vivo) return () => {};
  const [nRef, N] = new Uint32Array(bin, 0, 2);
  const cuantas = new Uint16Array(bin, 8, N), B = new Uint16Array(bin, 8 + 2 * N, nRef),
    largo = new Uint16Array(bin, 8 + 2 * N + 2 * nRef, nRef), votos = new Int16Array(bin, 8 + 2 * N + 4 * nRef, nRef);
  // Versículo -> primera referencia que sale de él; A = versículo de origen.
  const desde = new Uint32Array(N + 1), A = new Uint16Array(nRef);
  for (let i = 0; i < N; i++) { desde[i + 1] = desde[i] + cuantas[i]; A.fill(i, desde[i], desde[i + 1]); }
  // Referencias que llegan a cada versículo (al primero del pasaje citado).
  const hacia = new Uint32Array(N + 1), llegan = new Uint32Array(nRef);
  for (let i = 0; i < nRef; i++) hacia[B[i] + 1]++;
  for (let i = 0; i < N; i++) hacia[i + 1] += hacia[i];
  { const p = hacia.slice(); for (let i = 0; i < nRef; i++) llegan[p[B[i]]++] = i; }
  let maxRef = 1;
  const grado = new Uint16Array(N);
  for (let i = 0; i < N; i++) { grado[i] = cuantas[i] + hacia[i + 1] - hacia[i]; maxRef = Math.max(maxRef, grado[i]); }
  // Orden de dibujo: primero las más votadas, y al azar entre las empatadas para que el dibujo parcial sea parejo.
  const claves = new Float64Array(nRef);
  let azar = 1;
  for (let i = 0; i < nRef; i++) { azar = (azar * 48271) % 2147483647; claves[i] = (2000 - votos[i]) * 2 ** 39 + (azar % 1048576) * 2 ** 19 + i; }
  claves.sort();
  const orden = new Uint32Array(nRef);
  for (let i = 0; i < nRef; i++) orden[i] = claves[i] % 2 ** 19;

  // Peso del trazo: 16 es lo normal; las muy votadas brillan más y las dudosas menos.
  const peso = new Uint8Array(nRef);
  for (let i = 0; i < nRef; i++) peso[i] = votos[i] < 0 ? 6 : Math.min(120, 10 + 2.6 * Math.sqrt(votos[i]) * 1.6);

  const caps = [];           // {l, c, ini, n}
  L = L.map(([id, nombre, abr, vs], l) => {
    const libro = {id, nombre, abr, l, ini: caps.length ? caps.at(-1).ini + caps.at(-1).n : 0, caps: []};
    vs.forEach((n, i) => { const c = {l, c: i + 1, ini: i ? libro.caps[i - 1].ini + vs[i - 1] : libro.ini, n}; libro.caps.push(c); caps.push(c); });
    libro.n = vs.reduce((a, b) => a + b, 0);
    libro.busca = [sinTildes(nombre).replace(/ /g, ''), sinTildes(abr).replace(/ /g, ''), id];
    return libro;
  });
  const NT = L[39].ini;
  function capDe(v) { let a = 0, b = caps.length - 1; while (a < b) { const m = (a + b + 1) >> 1; caps[m].ini <= v ? a = m : b = m - 1; } return caps[a]; }
  const nombreCap = c => `${L[c.l].nombre} ${c.c}`;
  function nombre(v, extra = 0) {
    const c = capDe(v), base = `${nombreCap(c)}:${v - c.ini + 1}`;
    if (!extra) return base;
    const f = capDe(v + extra), nf = v + extra - f.ini + 1;
    return f === c ? `${base}-${nf}` : `${base}-${f.c}:${nf}`;
  }
  const subDe = v => { const c = capDe(v); return `${L[c.l].id}-${c.c}-${v - c.ini + 1}`; };

  let textos = null;
  const pideTextos = ctx.leerJSON('versiculos.json').then(t => { textos = t; if (vivo && foco) pintarFicha(); })
    .catch(e => { console.error(e); textos = []; if (vivo && foco) pintarFicha(); });

  // ---------- Vista ----------
  let W = 300, H = 300, dpr = 1, esc = 1, alto = 1; // alto = estirado vertical de los arcos
  // cam.y: a qué altura está el borde de la franja. La franja va unida a la base de los arcos: al subir, sale de la vista con ella,
  // y así nunca hay versículos debajo de una línea cortada a media altura.
  const cam = {x: 0, y: 0, s: 1};
  const sy = () => cam.s * alto;
  const base = () => H + cam.y * sy();  // línea base de los arcos en pantalla
  const sMin = () => (W - 24) / N;
  function sujetar() {
    cam.s = limitar(cam.s, sMin(), SXMAX);
    const vw = W / cam.s, m = Math.min(12 / sMin(), W * .5 / cam.s);
    cam.x = vw >= N + 2 * m - 1e-6 ? (N - vw) / 2 : limitar(cam.x, -m, N + m - vw);
    cam.y = limitar(cam.y, 0, Math.max(0, N / 2 * 1.04 - H / sy()));
    if (cam.y * sy() < 1) cam.y = 0;
  }
  function medir(primera) {
    const R = raiz.getBoundingClientRect(), f = ficha.hidden ? null : ficha.getBoundingClientRect();
    const lado = f && f.width < R.width - 2;
    const entera = !primera && cam.s <= sMin() * 1.001;
    const w = Math.max(120, Math.round(R.width - (lado ? f.width : 0))), h = Math.max(60, Math.round(R.height - (f && !lado ? f.height : 0) - REGLA));
    zoom.hidden = !!f && !lado; zoom.style.right = (lado ? f.width + 12 : 12) + 'px';
    const centro = cam.x + W / 2 / cam.s, medio = cam.y && cam.y + H / 2 / sy();
    const d = Math.min(devicePixelRatio || 1, 3);
    if (w === W && h === H && d === dpr && !primera) return;
    W = w; H = h; dpr = d;
    esc = limitar(dpr, 2, 2.5);
    alto = limitar(H * .88 / (W / 2), .35, W < 600 ? 2.2 : 1.4); // en un celular vertical se estira para llenar la pantalla
    bajar.style.left = W / 2 + 'px'; bajar.style.top = H + REGLA - 60 + 'px';
    lienzos.style.width = W + 'px'; lienzos.style.height = H + REGLA + 'px';
    c2.width = Math.round(W * dpr); c2.height = Math.round((H + REGLA) * dpr); c2.style.width = W + 'px'; c2.style.height = H + REGLA + 'px';
    cGL.width = Math.round(W * esc); cGL.height = Math.round((H + REGLA) * esc); cGL.style.width = W + 'px'; cGL.style.height = H + REGLA + 'px';
    if (primera || entera) { cam.s = sMin(); cam.x = cam.y = 0; } else { cam.s = Math.max(cam.s, sMin()); cam.x = centro - W / 2 / cam.s; cam.y = medio && medio - H / 2 / sy(); }
    sujetar();
    if (gl) crearDestino();
    mover();
  }
  const aX = v => (v + .5 - cam.x) * cam.s;    // centro del versículo v en pantalla
  const aMundo = px => px / cam.s + cam.x;

  // ---------- Arcos con WebGL ----------
  let gl = null, prog, prog2, u = {}, u2 = {}, buf, fbo, tex, vao, vao2;
  let lista = {n: nRef, a: i => A[orden[i]], id: orden}, hecho = 0, suma = 0, lote = 24000;
  const patas = new Uint16Array(4 * 150000);
  function iniciarGL() {
    const g = cGL.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'high-performance'});
    if (!g || !(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float'))) return false;
    const programa = (v, f) => {
      const p = g.createProgram();
      for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); g.attachShader(p, x); }
      g.bindAttribLocation(p, 0, 'aPata'); g.linkProgram(p);
      if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p));
      return p;
    };
    prog = programa(VS, FS); prog2 = programa(VS2, FS2);
    for (const k of ['uCam', 'uY', 'uVer', 'uPal', 'uTotal']) u[k] = g.getUniformLocation(prog, k);
    for (const k of ['uT', 'uK', 'uHalo', 'uClaro']) u2[k] = g.getUniformLocation(prog2, k);
    vao = g.createVertexArray(); vao2 = g.createVertexArray(); g.bindVertexArray(vao);
    buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf); g.bufferData(g.ARRAY_BUFFER, patas.byteLength, g.DYNAMIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.UNSIGNED_SHORT, false, 8, 0); g.vertexAttribDivisor(0, 1);
    g.blendFunc(g.ONE, g.ONE);
    tex = fbo = null; gl = g;
    return true;
  }
  function crearDestino() {
    if (tex) { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); }
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, Math.min(5, 1 + Math.floor(Math.log2(Math.max(cGL.width, cGL.height)))), gl.RGBA16F, cGL.width, cGL.height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const e of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, e, gl.CLAMP_TO_EDGE);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  }
  // Recoge medios arcos visibles desde la posición «hecho» de la lista, hasta llenar el lote.
  function recoger(max) {
    const x0 = cam.x - .5, x1 = x0 + W / cam.s, y0 = Math.max(0, cam.y - REGLA / sy()), y1 = cam.y + H / sy(), tope = (y1 - y0) * alto, ids = lista.id, n = lista.n;
    let k = 0, i = hecho;
    for (; i < n && k < max - 1; i++) {
      const id = ids[i]; let a = A[id], b = B[id];
      if (a === b) continue;
      if (a > b) { const t = a; a = b; b = t; }
      if (b < x0 || a > x1) continue;
      const r = (b - a) / 2, c = a + r;
      if (r <= y0) continue;
      for (let lado = 0; lado < 2; lado++) {
        const lo = lado ? c : a, hi = lado ? b : c;
        if (hi < x0 || lo > x1) continue;
        // Distancia horizontal al centro: la curva sube al acercarse a él.
        const lejos = Math.min(r, lado ? x1 - c : c - x0), cerca = Math.max(0, lado ? x0 - c : c - x1);
        if (r * r - cerca * cerca < y0 * y0) continue;
        if (r > y1 && r * r - lejos * lejos > y1 * y1) continue;
        const p = peso[id];
        patas[4 * k] = lado ? b : a; patas[4 * k + 1] = lado ? a : b; patas[4 * k + 2] = p; k++;
        suma += Math.min(r * 1.4 * alto, tope) * cam.s * p / 16;
      }
    }
    hecho = i;
    return k;
  }
  function dibujarLote(nuevo) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cGL.width, cGL.height);
    if (nuevo) { hecho = 0; suma = 0; gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    const k = recoger(Math.floor(lote));
    if (k) {
      gl.useProgram(prog); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, patas, 0, 4 * k);
      const x = cam.x - .5, e = Math.floor(x);
      gl.uniform2f(u.uCam, e, x - e); gl.uniform1f(u.uTotal, N);
      gl.uniform1f(u.uY, cam.y - REGLA / sy()); gl.uniform2f(u.uVer, W / cam.s, (H + REGLA) / sy()); gl.uniform3fv(u.uPal, C.pal.flat());
      gl.enable(gl.BLEND); gl.drawArraysInstanced(gl.LINE_STRIP, 0, SEG + 1, k); gl.disable(gl.BLEND);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(prog2); gl.bindVertexArray(vao2); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    // La exposición se ajusta a lo ya dibujado: no cambia el brillo mientras se completa.
    const media = suma / (W * Math.min(base(), H + REGLA) * esc);
    gl.uniform1f(u2.uK, Math.min(1.1, .5 * Math.max(1, alto / 1.15) * (1 + .9 * Math.min(1, (base() - H) / H)) / Math.max(media, 1e-6))); gl.uniform1i(u2.uT, 0); const claro = C === TEMAS.claro; gl.uniform1f(u2.uClaro, claro ? 1 : 0);
    const halo = !claro && (lote > 6000 || hecho >= lista.n); // en un equipo lento, solo al terminar
    gl.uniform1f(u2.uHalo, halo ? 1 : 0); if (halo) gl.generateMipmap(gl.TEXTURE_2D);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- Arcos sueltos y regla, en 2D ----------
  function trazar(a, b) {
    if (a > b) [a, b] = [b, a];
    const D = b - a, r = D / 2, x0 = cam.x - .5, x1 = x0 + W / cam.s, y0 = cam.y - REGLA / sy(), y1 = cam.y + H / sy(), yb = base();
    if (r <= y0) return;
    for (const [pie, s] of [[a, 1], [b, -1]]) {
      const ini = limitar(s > 0 ? x0 - pie : pie - x1, 0, r), fin = limitar(s > 0 ? x1 - pie : pie - x0, 0, r);
      let u0 = Math.sqrt(ini / (D - ini));
      if (y0 > 0) u0 = Math.max(u0, y0 / (r + Math.sqrt((r - y0) * (r + y0))));
      let u1 = Math.sqrt(fin / (D - fin));
      if (y1 < r) u1 = Math.min(u1, y1 / (r + Math.sqrt((r - y1) * (r + y1))));
      if (u1 <= u0) continue;
      for (let i = 0; i <= 40; i++) {
        const u = u0 + (u1 - u0) * i / 40, q = 1 + u * u;
        const x = (pie - x0 + s * D * u * u / q) * cam.s, y = yb - D * u / q * sy();
        i ? g2.lineTo(x, y) : g2.moveTo(x, y);
      }
    }
  }
  function sueltos() {
    if (!foco) return;
    const ver = foco.t === 'verso' ? foco.refs : foco.t === 'arco' ? [foco.id] : null;
    if (!ver) return;
    g2.save(); g2.beginPath(); g2.rect(0, 0, W, base()); g2.clip(); g2.lineJoin = 'round';
    g2.lineCap = 'round';
    const fino = foco.t === 'arco' ? 2 : ver.length > 120 ? .8 : 1.2;
    for (const [ancho, alfa] of ver.length > 400 ? [[fino, .8]] : [[fino * 7, .07], [fino * 3, .14], [fino, .95]]) {
      g2.lineWidth = ancho; g2.globalAlpha = ver.length > 60 && ancho > fino ? alfa / 2 : alfa;
      for (let i = ver.length - 1; i >= 0; i--) {
        const a = A[ver[i]], b = B[ver[i]];
        if (a === b) continue;
        g2.beginPath(); trazar(a, b); g2.strokeStyle = color(Math.abs(a - b), N, C.pal); g2.stroke();
      }
    }
    g2.restore();
  }
  function texto(t, x, y, c, alinear = 'center') { g2.fillStyle = c; g2.textAlign = alinear; g2.fillText(t, x, y); }
  function regla() {
    g2.fillStyle = C.franja; g2.fillRect(0, H, W, REGLA);
    const x0 = aMundo(0), x1 = aMundo(W), s = cam.s, f = 'system-ui,sans-serif';
    g2.textBaseline = 'alphabetic';
    const porVerso = s >= 1.6;
    // Barras: cada capítulo según sus versículos; de cerca, cada versículo según sus referencias.
    if (porVerso) {
      const a = Math.max(0, Math.floor(x0)), b = Math.min(N - 1, Math.ceil(x1));
      const hueco = s > 5 ? 1 : 0;
      for (let v = a; v <= b; v++) {
        const c = capDe(v), h = 2 + 26 * Math.sqrt(grado[v] / maxRef);
        g2.fillStyle = marcado(v) ? C.marca : c.c % 2 ? C.barra1 : C.barra2;
        g2.fillRect((v - cam.x) * s, H + 2, Math.max(.6, s - hueco), h);
      }
    } else for (const c of caps) {
      if (c.ini + c.n < x0 || c.ini > x1) continue;
      const on = foco && (foco.t === 'libro' ? c.l === foco.l : foco.t === 'cap' ? c === foco.c : foco.t === 'verso' && c === capDe(foco.v));
      g2.fillStyle = on ? C.marca : (c.n * s > 5 ? c.c : c.l) % 2 ? C.barra2 : C.barra1;
      g2.fillRect((c.ini - cam.x) * s, H + 2, Math.max(.7, c.n * s - (c.n * s > 5 ? 1 : 0)), 4 + 24 * c.n / 176);
    }
    // Fila del medio: versículos o capítulos.
    g2.font = '12px ' + f;
    if (s >= 4) {
      const paso = s >= 17 ? 1 : 5;
      for (let v = Math.max(0, Math.floor(x0)); v <= Math.min(N - 1, Math.ceil(x1)); v++) {
        const c = capDe(v), n = v - c.ini + 1;
        if (n === 1 || n % paso === 0) if (paso === 1 || n === 1 || (c.n - n > 1 && !(n === 5 && s < 6))) texto(n, aX(v), H + 43, marcado(v) ? C.marca : C.numero);
      }
    }
    const visto = (o, y, tx, corto, col) => {
      const a = Math.max(6, (o.ini - cam.x) * s), b = Math.min(W - 6, (o.ini + o.n - cam.x) * s), an = b - a;
      if (an < 6) return;
      let t = tx; if (g2.measureText(t).width > an - 4) t = corto; if (!t || g2.measureText(t).width > an - 2) return;
      texto(t, (a + b) / 2, y, col);
    };
    if (s >= 4) { g2.font = '600 12px ' + f; for (const c of caps) if (c.ini < x1 && c.ini + c.n > x0) visto(c, H + 59, `Capítulo ${c.c}`, String(c.c), C.tinta); }
    else if (s > sMin() * 1.6) {
      const paso = [1, 2, 5, 10, 25, 50].find(p => 24 * s * p >= 20) || 100;
      let fin = -9; // evita que un número pise al anterior
      for (const c of caps) {
        if (c.ini > x1 || c.ini + c.n < x0 || (c.c % paso && !(c.c === 1 && L[c.l].n * s > 30))) continue;
        const x = (c.ini + c.n / 2 - cam.x) * s, m = g2.measureText(c.c).width / 2;
        if (x - m < fin + 4 || x - m < 2 || x + m > W - 2) continue;
        texto(c.c, x, H + 45, C.numero); fin = x + m;
      }
    }
    const lejos = s <= sMin() * 1.6, yL = s >= 4 ? H + 77 : H + 63;
    g2.font = '600 13px ' + f;
    for (const l of L) {
      if (l.ini > x1 || l.ini + l.n < x0) continue;
      const xa = (l.ini - cam.x) * s;
      if (l.l && xa > 0 && !lejos) { g2.fillStyle = C.corte; g2.fillRect(xa - .5, H + 2, 1, yL - H - 1); }
      if (!lejos) visto(l, yL, l.nombre, l.abr, foco && foco.t === 'libro' && foco.l === l.l ? C.marca : C.tinta);
    }
    if (lejos) {
      visto({ini: 0, n: NT}, H + 50, 'Antiguo Testamento', 'AT', C.tinta);
      visto({ini: NT, n: N - NT}, H + 50, 'Nuevo Testamento', 'NT', C.tinta);
      g2.font = '12px ' + f;
      if (foco && foco.t === 'libro') { const l = L[foco.l], m = g2.measureText(l.nombre).width / 2 + 6; texto(l.nombre, limitar((l.ini + l.n / 2 - cam.x) * s, m, W - m), H + 70, C.marca); }
      else if (!foco) texto('Toca una línea o un libro. Pellizca para acercar.', W / 2, H + 72, C.suave);
      g2.fillStyle = C.franja; g2.fillRect((NT - cam.x) * s - 1, H + 2, 2, 34);
    }
    g2.fillStyle = C.base; g2.fillRect(0, H, W, 1);
    if (foco && (foco.t === 'verso' || foco.t === 'arco')) for (const v of foco.t === 'verso' ? [foco.v] : [A[foco.id], B[foco.id]]) {
      const x = aX(v); if (x < -5 || x > W + 5) continue;
      g2.beginPath(); g2.arc(x, H, 9, 0, 7); g2.fillStyle = C.aura; g2.fill(); g2.beginPath(); g2.arc(x, H, 4, 0, 7); g2.fillStyle = C.punto; g2.fill();
    }
      }
  const marcado = v => foco && (foco.t === 'verso' ? foco.v === v : foco.t === 'arco' && (A[foco.id] === v || B[foco.id] === v));
  function planos() {
    g2.setTransform(dpr, 0, 0, dpr, 0, 0); g2.clearRect(0, 0, W, H + REGLA);
    if (!gl) { // Sin WebGL 2: solo las más votadas.
      g2.lineWidth = .6; g2.globalAlpha = .5;
      const n = Math.min(lista.n, 2500);
      for (let i = 0; i < n; i++) { const id = lista.id[i]; if (A[id] === B[id]) continue; g2.beginPath(); trazar(A[id], B[id]); g2.strokeStyle = color(Math.abs(A[id] - B[id]), N, C.pal); g2.stroke(); }
      g2.globalAlpha = 1;
    }
    sueltos();
    bajar.hidden = base() < H + REGLA - 24;
    if (base() < H + REGLA) { g2.save(); g2.translate(0, base() - H); regla(); g2.restore(); }
  }

  // ---------- Bucle ----------
  let sucio = true, antes = 0, vuelo = null, vel = null;
  function mover() { sucio = true; pedir(); }
  function pedir() { if (!cuadro && vivo) cuadro = requestAnimationFrame(pintar); }
  function pintar(t) {
    cuadro = 0;
    const dt = t - antes; antes = t;
    if (dt > 45 && dt < 1000) lote = Math.max(5000, lote * .75); else if (dt < 22) lote = Math.min(140000, lote * 1.15);
    if (vuelo) vuelo(t);
    else if (vel) {
      const f = Math.min(dt, 50); cam.x -= vel.x * f / cam.s; cam.y += vel.y * f / sy();
      const k = Math.exp(-f / 260); vel.x *= k; vel.y *= k; sujetar(); sucio = true;
      if (Math.hypot(vel.x, vel.y) < .02) vel = null;
    }
    if (sucio) { planos(); if (gl) dibujarLote(true); sucio = false; }
    else if (gl && hecho < lista.n) dibujarLote(false);
    if (vuelo || vel || (gl && hecho < lista.n)) pedir();
  }
  function volar(x0, x1, y = 0) { // lleva la vista a los versículos [x0, x1], a la altura y
    const s1 = limitar(W / (x1 - x0), sMin(), SXMAX), c1 = (x0 + x1) / 2, s0 = cam.s, c0 = cam.x + W / 2 / s0,
      mitad = s => H / 2 / (s * alto), m0 = cam.y + mitad(s0), m1 = y + mitad(s1);
    vel = null;
    const poner = k => {
      const s = s0 * (s1 / s0) ** k, d = 1 / s0 - 1 / s1, p = Math.abs(s1 / s0 - 1) < .02 ? k : (1 / s0 - 1 / s) / d;
      cam.s = s; cam.x = c0 + (c1 - c0) * p - W / 2 / s; cam.y = m0 + (m1 - m0) * p - mitad(s); sujetar(); sucio = true;
    };
    if (quieto) { vuelo = null; poner(1); return pedir(); }
    const dura = 350 + 90 * Math.abs(Math.log2(s1 / s0)); let t0 = 0;
    vuelo = t => { t0 ||= t; const k = Math.min(1, (t - t0) / dura); poner(k < .5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2); if (k === 1) vuelo = null; };
    pedir();
  }
  const irATodo = () => volar(-1, N * 1.2);
  const irA = (o, aire = .06) => { const m = Math.max(1, o.n * aire); volar(o.ini - m, o.ini + o.n + m); };
  const irVerso = v => volar(v + .5 - W / 36, v + .5 + W / 36);
  function acercarEn(f, px, py) {
    // Al pellizcar junto a la franja, la base se queda quieta; más arriba, el zoom va adonde están los dedos.
    if (py > H * .8 && !cam.y) py = H;
    const wx = aMundo(px), wy = (base() - py) / sy();
    cam.s = limitar(cam.s * f, sMin(), SXMAX); cam.x = wx - px / cam.s; cam.y = wy - (H - py) / sy(); sujetar(); mover();
  }
  function acercar(f) {
    // Con algo elegido a la vista, el zoom de los botones va hacia ello.
    let c = aMundo(W / 2);
    if (foco && f > 1) { const v = foco.t === 'verso' ? foco.v + .5 : foco.t === 'libro' ? L[foco.l].ini + L[foco.l].n / 2 : foco.t === 'cap' ? foco.c.ini + foco.c.n / 2 : c; if (aX(v) > 0 && aX(v) < W) c = v; }
    const m = W / 2 / limitar(cam.s * f, sMin(), SXMAX), s1 = W / 2 / m; volar(c - m, c + m, cam.y && Math.max(0, cam.y + H / 2 / sy() - H / 2 / (s1 * alto)));
  }

  // ---------- Elección ----------
  let foco = null; const atras = [];
  function filtrar(ini, n) { const r = []; for (let i = 0; i < nRef; i++) { const id = orden[i], a = A[id], b = B[id]; if ((a >= ini && a < ini + n) || (b >= ini && b < ini + n)) r.push(id); } return r; }
  function elegir(f, {volver = false} = {}) {
    if (foco && f && !volver && foco.t !== 'info') atras.push(foco);
    if (!f) atras.length = 0;
    foco = f; tope = 25;
    let ids = orden;
    if (f?.t === 'libro' || f?.t === 'cap') { const o = f.t === 'libro' ? L[f.l] : f.c; ids = f.refs ||= filtrar(o.ini, o.n); }
    if (f?.t === 'verso') f.refs ||= [...new Set([...rango(desde[f.v], desde[f.v + 1]), ...llegan.subarray(hacia[f.v], hacia[f.v + 1])])].sort((a, b) => votos[b] - votos[a]);
    lista = {n: ids.length, id: ids};
    opacar();
    ctx.ponerSub(!f || f.t === 'info' ? '' : f.t === 'verso' ? subDe(f.v) : f.t === 'libro' ? L[f.l].id : f.t === 'cap' ? `${L[f.c.l].id}-${f.c.c}` : subDe(A[f.id]));
    ficha.hidden = !f; aviso.hidden = !!f;
    if (f) { pintarFicha(); ficha.scrollTop = 0; }
    medir(); mover();
  }
  const opacar = () => { cGL.style.opacity = foco?.t === 'verso' ? .25 : foco?.t === 'arco' ? .4 : 1; };
  const rango = (a, b) => Array.from({length: b - a}, (_, i) => a + i);
  let tope = 25;
  const verso = v => ({t: 'verso', v});
  const notaRV = () => el('p', {className: 'nota', textContent: 'Texto de la Reina-Valera 1909, con la ortografía de su época: «crió» es «creó», y «fué» es «fue».'});
  const leer = (v, extra = 0) => !textos ? 'Cargando el texto…' : !textos.length ? 'No se pudo cargar el texto.' : textos.slice(v, v + Math.min(extra, 3) + 1).join(' ') + (extra > 3 ? ' […]' : '') || 'En la Reina-Valera 1909 este versículo va unido a otro o lleva otro número.';
  const nVotos = id => `${votos[id]} ${Math.abs(votos[id]) === 1 ? 'voto' : 'votos'}`;
  const boton = (t, f) => el('button', {type: 'button', textContent: t, onclick: f});
  function estudio(c) { const h = ctx.enlace(L[c.l].id, c.c); return h ? el('a', {href: h, textContent: `Leer el estudio de ${nombreCap(c)}`}) : ''; }
  function fila(id, quien, extra, cabeza) {
    return el('li', {}, el('button', {type: 'button', onclick: () => elegir(cabeza ? {t: 'arco', id} : verso(quien))},
      el('span', {className: 'v', textContent: nVotos(id)}), el('b', {textContent: cabeza || nombre(quien, extra)}), el('span', {className: 't', textContent: leer(quien, extra)})));
  }
  function masDe(n) { return n > tope ? boton(`Ver ${Math.min(50, n - tope)} más de ${miles(n)}`, () => { tope += 50; const y = ficha.scrollTop; pintarFicha(); ficha.scrollTop = y; }) : ''; }
  function pintarFicha() {
    const f = foco; let titulo, cuerpo;
    if (f.t === 'verso') {
      const c = capDe(f.v), sal = rango(desde[f.v], desde[f.v + 1]), ent = Array.from(llegan.subarray(hacia[f.v], hacia[f.v + 1])).sort((a, b) => votos[b] - votos[a]);
      titulo = nombre(f.v);
      cuerpo = [el('p', {className: 'texto', textContent: leer(f.v)}), notaRV(),
        el('div', {className: 'acc'}, estudio(c), boton('Acercar', () => irVerso(f.v)), boton('Ver sus arcos enteros', irATodo)),
        sal.length ? el('h3', {textContent: `Sus referencias (${sal.length})`}) : '', el('ul', {className: 'lista'}, ...sal.slice(0, tope).map(i => fila(i, B[i], largo[i]))),
        ent.length ? el('h3', {textContent: `Versículos que remiten a este (${ent.length})`}) : '', el('ul', {className: 'lista'}, ...ent.slice(0, tope).map(i => fila(i, A[i], 0))),
        masDe(Math.max(sal.length, ent.length)), !sal.length && !ent.length ? el('p', {textContent: 'Este versículo no tiene referencias en la base de datos.'}) : ''];
    } else if (f.t === 'arco') {
      const a = A[f.id], b = B[f.id];
      titulo = `${nombre(a)} y ${nombre(b, largo[f.id])}`;
      cuerpo = [el('p', {className: 'nota', textContent: `${nVotos(f.id)} de los lectores. Toca un versículo para ver todas sus referencias.`}),
        el('ul', {className: 'lista'}, ...[[a, 0], [b, largo[f.id]]].map(([v, x]) => el('li', {}, el('button', {type: 'button', onclick: () => elegir(verso(v))}, el('b', {textContent: nombre(v, x)}), el('span', {className: 't', textContent: leer(v, x)}))))),
        el('div', {className: 'acc', style: 'margin:12px 0'}, boton('Ver el arco entero', () => { const m = Math.abs(a - b) * .08 + 2; volar(Math.min(a, b) - m, Math.max(a, b) + m); })), notaRV()];
    } else if (f.t === 'libro' || f.t === 'cap') {
      const o = f.t === 'libro' ? L[f.l] : f.c;
      titulo = f.t === 'libro' ? o.nombre : nombreCap(o);
      const cu = new Uint32Array(66);
      for (const i of f.refs) { const dentro = A[i] >= o.ini && A[i] < o.ini + o.n; cu[capDe(dentro ? B[i] : A[i]).l]++; }
      const top = [...cu.keys()].filter(l => cu[l]).sort((a, b) => cu[b] - cu[a]).slice(0, 6);
      cuerpo = [el('p', {className: 'nota', textContent: `${miles(f.refs.length)} referencias lo unen con otros pasajes o entre sí.`}),
        el('div', {className: 'acc'}, f.t === 'cap' ? estudio(o) : '', boton('Acercar', () => irA(o)), boton('Ver toda la Biblia', irATodo)),
        el('h3', {textContent: 'Libros con los que más se conecta'}),
        el('div', {className: 'acc'}, ...top.map(l => boton(`${L[l].nombre} (${miles(cu[l])})`, () => elegir({t: 'libro', l})))),
        el('h3', {textContent: 'Conexiones más votadas'}), notaRV(),
        el('ul', {className: 'lista'}, ...f.refs.slice(0, tope).map(i => fila(i, B[i], largo[i], `${nombre(A[i])} con ${nombre(B[i], largo[i])}`))), masDe(f.refs.length)];
    } else {
      titulo = 'Qué es este mapa';
      cuerpo = [el('p', {textContent: `La línea de abajo es la Biblia entera, de Génesis a Apocalipsis, con sus ${miles(N)} versículos. Cada arco une dos pasajes que se relacionan: son ${miles(nRef)} referencias y están todas.`}),
        el('div', {className: 'escala', style: `background:linear-gradient(90deg,${PALETA.map((_, i) => (i / ULT) ** 1.25).map(x => color(x, 1, C.pal)).join()})`}),
        el('div', {className: 'extremos'}, el('span', {textContent: 'Pasajes cercanos'}), el('span', {textContent: 'Pasajes lejanos'})),
        el('ul', {}, el('li', {textContent: 'Pellizca donde quieras acercarte, también en lo alto de los arcos, y arrastra para moverte. «Bajar a los versículos» te devuelve a la base.'}), el('li', {textContent: 'Toca una línea para ver qué dos pasajes une.'}),
          el('li', {textContent: 'Toca la franja de abajo para elegir un libro. Más de cerca eliges capítulos, y después versículos.'}),
          el('li', {textContent: 'De lejos, las barras de abajo indican cuántos versículos tiene cada capítulo. De cerca, cuántas referencias tiene cada versículo.'})),
        el('p', {textContent: 'Los votos son de los lectores de OpenBible.info. Cuantos más tiene una referencia, más marcada se ve su línea. Con pocos votos, o con votos negativos, la relación es más dudosa.'}),
        el('p', {className: 'nota'}, 'Referencias: ', el('a', {href: 'https://www.openbible.info/labs/cross-references/', target: '_blank', rel: 'noopener noreferrer', textContent: 'OpenBible.info'}), ' (CC BY). Texto: Reina-Valera 1909, dominio público. Se conserva su ortografía, que es la de su época: por eso Génesis 1:1 dice «crió», que hoy se escribe «creó». El diseño de arcos se inspira en el de Chris Harrison y Christoph Römhild.')];
    }
    const cab = el('div', {className: 'cab'}, atras.length ? bot('Volver', 'M12 4l-6 6 6 6', () => elegir(atras.pop(), {volver: true})) : '', el('h2', {textContent: titulo}), bot('Cerrar', 'M5 5l10 10M15 5L5 15', () => { elegir(null); lienzos.focus({preventScroll: true}); }));
    ficha.replaceChildren(cab, ...cuerpo.filter(Boolean));
  }

  // ---------- Tocar ----------
  function tocar(px, py) {
    if (py > base() - 6) {
      const v = Math.floor(aMundo(px)); if (v < 0 || v >= N) return;
      const c = capDe(v);
      if (cam.s >= 6) return elegir(verso(v));
      if (cam.s * 26 >= 12) return elegir({t: 'cap', c});
      return elegir({t: 'libro', l: c.l});
    }
    // El arco más votado de los que pasan cerca del dedo.
    const ids = foco?.t === 'verso' ? foco.refs : lista.id, x = aMundo(px) - .5, y = (base() - py) / sy();
    let mejor = -1, pt = -1e9;
    const ex = cam.s, ey = sy();
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], a = A[id], b = B[id], r = Math.abs(a - b) / 2; if (!r) continue;
      const dx = x - (a + b) / 2, F = (dx * dx + y * y) / (r * r) - 1;
      const d = Math.abs(F) / (2 * Math.hypot(dx / (r * r) / ex, y / (r * r) / ey) || 1e-9);
      if (d > 14) continue;
      const p = -Math.max(0, d - 3) * 12 + Math.min(votos[id], 60) * .5; // cerca primero; entre las cercanas, la más votada
      if (p > pt) { pt = p; mejor = id; }
    }
    if (mejor >= 0) elegir({t: 'arco', id: mejor}); else if (foco) elegir(null);
  }
  const dedos = new Map(); let gesto = null;
  const local = e => { const r = lienzos.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  oir(lienzos, 'pointerdown', e => {
    if (e.button) return;
    lienzos.setPointerCapture(e.pointerId); lienzos.classList.add('agarrado'); caja.blur();
    const p = local(e); dedos.set(e.pointerId, p); vuelo = vel = null;
    if (dedos.size === 1) gesto = {x: p[0], y: p[1], t: e.timeStamp, toque: true, h: []}; else if (gesto) gesto.toque = false;
  });
  oir(lienzos, 'pointermove', e => {
    const a = dedos.get(e.pointerId); if (!a) return;
    const p = local(e);
    if (dedos.size === 1) {
      if (gesto.toque && Math.hypot(p[0] - gesto.x, p[1] - gesto.y) < 8) return;
      gesto.toque = false;
      // Un arrastre horizontal no cambia la altura aunque el dedo tiemble.
      gesto.recto ??= Math.abs(p[0] - gesto.x) > 2 * Math.abs(p[1] - gesto.y);
      cam.x -= (p[0] - a[0]) / cam.s; if (!gesto.recto) cam.y += (p[1] - a[1]) / sy(); sujetar();
      gesto.h.push([e.timeStamp, ...p]); if (gesto.h.length > 6) gesto.h.shift();
      dedos.set(e.pointerId, p); mover();
    } else if (dedos.size === 2) {
      const o = [...dedos].find(([k]) => k !== e.pointerId)[1];
      const d0 = Math.hypot(a[0] - o[0], a[1] - o[1]), d1 = Math.hypot(p[0] - o[0], p[1] - o[1]);
      cam.x -= (p[0] - a[0]) / 2 / cam.s; if (cam.y) cam.y = Math.max(0, cam.y + (p[1] - a[1]) / 2 / sy());
      dedos.set(e.pointerId, p); gesto.h.length = 0;
      acercarEn(limitar(d1 / Math.max(d0, 10), .5, 2), (p[0] + o[0]) / 2, (p[1] + o[1]) / 2);
    }
  });
  const soltar = e => {
    if (!dedos.delete(e.pointerId)) return;
    if (dedos.size) { gesto.h.length = 0; return; }
    lienzos.classList.remove('agarrado');
    const g = gesto; gesto = null;
    if (e.type === 'pointercancel') return;
    if (g.toque) return tocar(g.x, g.y);
    const a = g.h[0], b = g.h.at(-1);
    if (!quieto && a && b[0] - a[0] > 10 && e.timeStamp - b[0] < 60) { vel = {x: (b[1] - a[1]) / (b[0] - a[0]), y: g.recto ? 0 : (b[2] - a[2]) / (b[0] - a[0])}; pedir(); }
  };
  // Sin esto, el clic que el navegador añade al toque caería en la ficha que se acaba de abrir.
  oir(lienzos, 'touchend', e => { if (e.cancelable) e.preventDefault(); }, {passive: false});
  oir(lienzos, 'pointerup', soltar); oir(lienzos, 'pointercancel', soltar);
  oir(lienzos, 'wheel', e => {
    e.preventDefault(); vuelo = vel = null;
    const p = local(e), k = e.deltaMode === 1 ? 18 : 1;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { cam.x += e.deltaX * k / cam.s; sujetar(); mover(); }
    else acercarEn(Math.exp(-limitar(e.deltaY * k, -240, 240) * (e.ctrlKey ? .01 : .0025)), p[0], p[1]);
  }, {passive: false});
  oir(lienzos, 'keydown', e => {
    const paso = W * .15;
    const f = {ArrowLeft: () => cam.x -= paso / cam.s, ArrowRight: () => cam.x += paso / cam.s, ArrowUp: () => cam.y += paso / sy(), ArrowDown: () => cam.y -= paso / sy(),
      '+': () => acercar(2), '=': () => acercar(2), '-': () => acercar(.5), '0': irATodo, Escape: () => elegir(null), Enter: () => tocar(W / 2, H + 5)}[e.key];
    if (!f || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); f(); sujetar(); mover();
  });

  // ---------- Buscar ----------
  function interpretar(q) {
    const m = /^\s*([1-3]?\s*[^\d:.,]+?)\.?\s*(?:(\d+)(?:\s*[:.,\s]\s*(\d+))?.*)?$/.exec(sinTildes(q));
    if (!m) return null;
    const k = m[1].replace(/[\s.]/g, '');
    const exacto = L.filter(l => l.busca.includes(k)), hay = exacto.length ? exacto : L.filter(l => l.busca.some(b => b.startsWith(k)));
    return {hay, c: +m[2] || 0, v: +m[3] || 0};
  }
  function abrir(l, c, v, vuela = true) {
    const cap = c && l.caps[c - 1];
    if (c && !cap) { aviso.hidden = false; aviso.textContent = `${l.nombre} tiene ${l.caps.length} ${l.caps.length === 1 ? 'capítulo' : 'capítulos'}.`; return; }
    if (v && v > cap.n) { aviso.hidden = false; aviso.textContent = `${nombreCap(cap)} tiene ${cap.n} versículos.`; return; }
    elegir(v ? verso(cap.ini + v - 1) : cap ? {t: 'cap', c: cap} : {t: 'libro', l: l.l});
    if (vuela) irATodo();
  }
  oir(caja, 'input', () => {
    const r = caja.value.trim() ? interpretar(caja.value) : null;
    aviso.hidden = !!foco || !!caja.value; aviso.textContent = inicio;
    sug.replaceChildren(...(r ? r.hay.slice(0, 4).map(l => boton(l.nombre + (r.c ? ' ' + r.c : '') + (r.v ? ':' + r.v : ''), () => { caja.value = ''; sug.replaceChildren(); caja.blur(); abrir(l, r.c, r.v); })) : []));
  });
  oir(barra, 'submit', e => {
    e.preventDefault();
    const r = interpretar(caja.value);
    if (!r || !r.hay.length) { if (caja.value.trim()) { aviso.hidden = false; aviso.textContent = 'No encuentro ese libro. Prueba con «Juan 3:16».'; } return; }
    caja.value = ''; sug.replaceChildren(); caja.blur(); abrir(r.hay[0], r.c, r.v);
  });

  // ---------- Inicio ----------
  oir(cGL, 'webglcontextlost', e => { e.preventDefault(); gl = null; });
  oir(cGL, 'webglcontextrestored', () => { if (iniciarGL()) { crearDestino(); mover(); } });
  let inicio = `${miles(nRef)} referencias entre ${miles(N)} versículos`;
  try { if (!iniciarGL()) throw new Error('sin WebGL 2'); }
  catch (e) { console.warn(e); gl = null; cGL.style.display = 'none'; inicio = 'Este navegador solo puede dibujar las 2.500 referencias más votadas. Las fichas sí las incluyen todas.'; }
  aviso.textContent = inicio;
  medir(true);
  const mirarTema = t0 => { const t = TEMAS[t0] || leerTema(); if (!vivo || t === C) return; C = t; opacar(); if (foco?.t === 'info') pintarFicha(); mover(); };
  ctx.alCambiarTema?.(mirarTema);
  const vigia = new MutationObserver(() => mirarTema());
  for (const e of [document.documentElement, document.body]) vigia.observe(e, {attributes: true});
  limpiar.push(() => vigia.disconnect());
  oir(matchMedia('(prefers-color-scheme:dark)'), 'change', () => mirarTema());
  const obs = new ResizeObserver(() => medir()); obs.observe(raiz); limpiar.push(() => obs.disconnect());
  const m = /^([a-z0-9_]+?)(?:-(\d+))?(?:-(\d+))?$/.exec(ctx.sub || ''), l0 = m && L.find(l => l.id === m[1]);
  if (l0) abrir(l0, +m[2] || 0, +m[3] || 0, false);
  return () => {
    vivo = false; cancelAnimationFrame(cuadro); limpiar.forEach(f => f());
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
}
