'use strict';
// Lee los estudios párrafo a párrafo. Si el capítulo está grabado, suena la grabación (un .webm y un .json con el segundo en
// que empieza cada frase, hechos con herramientas/voz/). Si no, o si se elige en el menú, lo lee la voz del dispositivo (Web Speech).
// En Android, pausar esa voz equivale a cancelarla: por eso al seguir se repite la frase en la que iba.
// Si cambia el texto de un capítulo, o cómo se parte en frases, su grabación deja de valer hasta que se repita.
const Voz = (() => {
  const s = self.speechSynthesis, RITMOS = [.8, 1, 1.2, 1.5, 1.8];
  const pref = (k, v) => { try { return v === undefined ? localStorage.getItem('voz-' + k) : localStorage.setItem('voz-' + k, v); } catch { return null; } };
  let frases = [], i = 0, sonando = false, barra = null, turno = 0, pantalla = null, actual = null, audio = null, tiempos = null, finales = null;
  const voces = () => (s?.getVoices() || []).filter(v => /^es\b/i.test(v.lang.replace('_', '-')));
  const elegida = () => voces().find(v => v.voiceURI === pref('cual')) || voces().find(v => v.default) || voces()[0];

  function decir(nodo) {
    const c = nodo.cloneNode(true);
    c.querySelectorAll('sup,.k.f,.cp,button,.sin').forEach(x => x.remove());
    // La voz en español no sabe leer hebreo, griego ni etíope.
    c.querySelectorAll('.h,.g,.e').forEach(x => x.replaceWith(x.classList.contains('g') ? ' la palabra griega ' : x.classList.contains('e') ? ' la palabra etíope ' : ' la palabra hebrea '));
    c.querySelectorAll('.k').forEach(x => x.replaceWith(` ${x.textContent}. `));
    c.querySelectorAll('td,th').forEach(x => x.append('. '));
    let t = c.textContent.replace(/\s+/g, ' ');
    // Si los versículos citados vienen escritos justo debajo, no hace falta leer también la referencia entre paréntesis.
    if (nodo.nextElementSibling?.matches('.cita')) t = t.replace(/\s*\((?:[1-4] )?\p{Lu}[\p{L} ]+ \d+:\d+[^()]*\)/gu, '');
    return limpiar(t);
  }
  function limpiar(t) {
    return t
      .replace(/\b([ad])\. ?C\.(?=(\s+[A-ZÁÉÍÓÚÑ¿¡«]|\s*$)?)/g, (_, x, fin) => (x === 'a' ? 'antes' : 'después') + ' de Cristo' + (fin === undefined ? '' : '.'))
      .replace(/\b([1-4]) (?=(Samuel|Reyes|Crónicas|Macabeos|Enoc)\b)/g, (_, n) => ['', 'Primero', 'Segundo', 'Tercero', 'Cuarto'][n] + ' de ')
      .replace(/\b([1-3]) (?=(Corintios|Tesalonicenses|Timoteo|Pedro|Juan)\b)/g, (_, n) => ['', 'Primera', 'Segunda', 'Tercera'][n] + ' de ')
      .replace(/\b[vV]{1,2}\. ?(?=\d)/g, 'versículo ').replace(/\b[cC]aps?\. ?(?=\d)/g, 'capítulo ')
      .replace(/(\d+):(\d+)/g, '$1, $2').replace(/(\d)[-–](?=\d)/g, '$1 a ')
      .replace(/[«»“”]/g, '').replace(/ ([.,;:])/g, '$1').replace(/\.(\s*\.)+/g, '.').replace(/([?!…:;,])\s*\./g, '$1').trim();
  }
  function partir(t) {
    const r = [];
    for (let f of t.match(/[^.!?;:]+[.!?;:]*\s*/g) || []) {
      while (f.length > 220) { const c = f.lastIndexOf(' ', 220); r.push(f.slice(0, c > 0 ? c : 220)); f = f.slice(c > 0 ? c : 220); }
      if (r.length && r[r.length - 1].length + f.length < 160) r[r.length - 1] += f; else r.push(f);
    }
    return r.map(x => x.trim()).filter(x => /[\p{L}\p{N}]/u.test(x));
  }
  function preparar(art) {
    const SEL = 'h1,h2,h3,p,li,tr,.rv,.sub', FUERA = '.indice,.fuentes,.refs,.red,.rot,.fuera,.ap,details,.portada p[style],p.g,p.h,p.e,thead';
    let salta = false;
    frases = [];
    for (const n of art.querySelectorAll(SEL)) {
      if (n.closest(FUERA) || (n.matches('li,.rv') && n.querySelector('p,li')) || n.parentElement.closest('tr,.rv')) continue;
      if (n.tagName === 'H2') salta = /^(Cómo leer este estudio|Qué texto es cada cosa|Red de referencias|Fuentes|Apéndice|Referencias)/.test(n.textContent);
      if (!salta) for (const t of partir(decir(n))) frases.push([n, t]);
    }
    // Un título sin nada que leer debajo, sobra.
    frases = frases.filter(([n], k) => !(n.tagName === 'H3' && /^H[23]$/.test(frases[k + 1]?.[0].tagName ?? 'H2')));
  }
  function marcar(n) {
    actual?.classList.remove('oyendo');
    actual = n;
    if (!n) return;
    n.classList.add('oyendo');
    const r = n.getBoundingClientRect();
    if (r.top < 90 || r.bottom > innerHeight - 130) n.scrollIntoView({block: r.height > innerHeight * .6 ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'});
  }
  async function despierta(si) {
    try { if (si && !pantalla) pantalla = await navigator.wakeLock?.request('screen'); else if (!si) { await pantalla?.release(); pantalla = null; } } catch {}
  }
  // ---------- Grabaciones ----------
  const huella = async () => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(frases.map(f => f[1]).join('\n'))))].slice(0, 6).map(x => x.toString(16).padStart(2, '0')).join('');
  const conGrabada = () => !!audio && pref('grabada') !== 'no';
  // Lo que se escucha queda guardado para oírlo sin internet.
  async function traer(u) {
    const c = await self.caches?.open('audio').catch(() => null), hay = await c?.match(u);
    if (hay) return hay;
    const r = await fetch(u);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    await c?.put(u, r.clone()).catch(() => {});
    return r;
  }
  async function buscarGrabacion(id) {
    // Están repartidas en tres repositorios, según la suma de las letras del capítulo. herramientas/voz/repartir.py hace la misma cuenta.
    const n = [...id].reduce((x, l) => x + l.charCodeAt(0), 0) % 3 + 1, u = `/estudios_biblicos_voz${n}/${id}-${await huella()}`;
    const t = await (await traer(u + '.json')).json(), a = await (await traer(u + '.webm')).blob();
    return t.length === frases.length && {t, fin: t.slice(1), a};
  }
  // «Palabra por palabra» no tiene grabación propia: suena la del estudio, solo en los trozos donde lee los versículos.
  // html es el estudio; versos, [[elemento, texto]]. Deja en frases un trozo por versículo y frase, y devuelve cuándo empieza y acaba cada uno.
  const letras = t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  async function delEstudio(id, html, versos) {
    preparar(el('article', {innerHTML: html}));
    const todas = frases, g = await buscarGrabacion(id).catch(() => null), trozos = [], t = [], fin = [], acaba = [];
    const lisos = versos.map(v => letras(limpiar(v[1].replace(/\s+/g, ' '))));
    let v = 0, van = 0;
    for (const [k, [n, texto]] of todas.entries()) {
      if (!n.matches('.rv') || v >= lisos.length) continue;
      // En algunas cartas, la última frase sigue después del último versículo.
      const queda = lisos.slice(v).join('').slice(van), suena = letras(texto);
      if (!queda.startsWith(suena) && !suena.startsWith(queda)) continue;
      const desde = g?.t[k], hasta = g ? g.t[k + 1] ?? desde + 30 : 0;
      for (let i = 0; i < texto.length;) {
        // Una frase grabada puede llevar varios versículos: se corta donde acaba cada uno.
        let j = i;
        while (j < texto.length && van < lisos[v].length) van += letras(texto[j++]).length;
        while (j < texto.length && !/[\p{L}\p{N}¿¡]/u.test(texto[j])) j++;
        trozos.push([versos[v][0], texto.slice(i, j).trim()]);
        t.push(desde + (hasta - desde) * i / texto.length);
        fin.push(desde + (hasta - desde) * j / texto.length);
        acaba.push(j >= texto.length);
        if (van >= lisos[v].length) { v++; van = 0; if (v === lisos.length) break; }
        i = j;
      }
    }
    const entero = v === lisos.length;
    frases = entero ? trozos : versos.flatMap(([n, x]) => partir(limpiar(x)).map(f => [n, f]));
    // Cada párrafo grabado acaba en un silencio de 0,8 segundos: ahí se salta al siguiente trozo.
    return entero && g ? {t, fin: fin.map((x, k) => t[k + 1] - x < .1 || !acaba[k] ? x : x - .45), a: g.a} : null;
  }
  function ponerAudio(g, titulo) {
    tiempos = g.t;
    finales = g.fin;
    audio = new Audio(URL.createObjectURL(g.a));
    audio.preservesPitch = true;
    audio.ontimeupdate = () => {
      if (!sonando || !conGrabada()) return;
      const antes = i;
      while (audio.currentTime + .05 >= (finales[i] ?? Infinity)) {
        if (i === frases.length - 1) return parar();
        if (tiempos[++i] - audio.currentTime > .2) audio.currentTime = tiempos[i];
      }
      if (i !== antes) { if (frases[i][0] !== actual) marcar(frases[i][0]); pintar(); }
    };
    audio.onended = () => conGrabada() && parar();
    // El sistema también puede pararla: una llamada, los auriculares.
    audio.onpause = () => { if (sonando && conGrabada() && !audio.ended) { sonando = false; pintar(); } };
    const ms = navigator.mediaSession;
    if (ms) {
      ms.metadata = new MediaMetadata({title: titulo, artist: 'Estudios bíblicos', artwork: [{src: 'iconos/icono-192.png', sizes: '192x192', type: 'image/png'}]});
      for (const [k, f] of [['play', () => leer()], ['pause', () => pausar()], ['previoustrack', () => saltar(-1)], ['nexttrack', () => saltar(1)]]) ms.setActionHandler(k, f);
    }
  }
  function soltarAudio() {
    if (!audio) return;
    const a = audio;
    audio = tiempos = finales = null;
    a.onpause = a.onended = a.ontimeupdate = null;
    a.pause();
    URL.revokeObjectURL(a.src);
    if (navigator.mediaSession) { navigator.mediaSession.metadata = null; for (const k of ['play', 'pause', 'previoustrack', 'nexttrack']) navigator.mediaSession.setActionHandler(k, null); }
  }
  function leerGrabada() {
    const mio = ++turno;
    s?.cancel();
    sonando = true;
    marcar(frases[i][0]);
    pintar();
    audio.playbackRate = +pref('ritmo') || 1;
    // Al seguir tras una pausa continúa donde iba; al saltar, desde el principio de la frase.
    if (audio.currentTime < tiempos[i] || audio.currentTime >= (finales[i] ?? Infinity)) audio.currentTime = tiempos[i];
    audio.play().catch(e => { if (mio !== turno || e.name === 'AbortError') return; console.error(e); pausar(); avisar('Toca «Seguir» para escuchar.'); });
  }

  function leer() {
    if (conGrabada()) return leerGrabada();
    if (!s || (s.getVoices().length && !voces().length)) return avisar('Este dispositivo no tiene voz en español. Instálala en los ajustes, en «Texto a voz».');
    audio?.pause();
    const mio = ++turno;
    s.cancel();
    if (i >= frases.length) return parar();
    sonando = true;
    despierta(true);
    pintar();
    const [n, t] = frases[i], u = new SpeechSynthesisUtterance(t), v = elegida();
    marcar(n);
    u.lang = v?.lang || 'es-ES';
    if (v) u.voice = v;
    u.rate = +pref('ritmo') || 1;
    u.onend = () => { if (mio === turno && sonando) { i++; leer(); } };
    u.onerror = e => {
      if (mio !== turno || e.error === 'canceled' || e.error === 'interrupted') return;
      console.error(e.error);
      pausar();
      avisar('La voz se ha detenido. Toca el botón para seguir.');
    };
    s.speak(u);
  }
  function pausar() { turno++; sonando = false; s?.cancel(); audio?.pause(); despierta(false); pintar(); }
  function parar() {
    if (!barra) return;
    turno++; sonando = false; s?.cancel(); soltarAudio(); despierta(false); marcar(null);
    barra.remove(); barra = null; frases = [];
    document.body.classList.remove('con-voz');
  }
  function saltar(d) {
    const n = frases[i]?.[0];
    if (d > 0) while (i < frases.length - 1 && frases[i][0] === n) i++;
    else {
      while (i > 0 && frases[i - 1][0] === n) i--;
      if (i > 0) { i--; const m = frases[i][0]; while (i > 0 && frases[i - 1][0] === m) i--; }
    }
    sonando ? leer() : (marcar(frases[i][0]), pintar());
  }
  function pintar() {
    if (!barra) return;
    barra.querySelector('.play').textContent = sonando ? 'Pausa' : 'Seguir';
    barra.querySelector('.hecho').style.transform = `scaleX(${frases.length ? i / frases.length : 0})`;
  }
  // versos: en «Palabra por palabra», devuelve [[elemento, texto]] y el estudio de ese capítulo.
  async function abrir(art, titulo, id, versos) {
    parar();
    const mio = ++turno;
    let g;
    if (versos) { const [v, html] = await versos(); if (mio !== turno) return; g = await delEstudio(id, html, v); }
    else { preparar(art); if (frases.length) g = await buscarGrabacion(id).catch(() => null); }
    if (!frases.length) return;
    if (mio !== turno || !art.isConnected) return;
    if (g) ponerAudio(g, titulo);
    else if (s) {
      // Las voces pueden tardar un momento en aparecer la primera vez.
      for (let n = 0; n < 15 && !s.getVoices().length; n++) await new Promise(ok => setTimeout(ok, 100));
      if (mio !== turno || !art.isConnected) return;
    }
    if (!g && (!s || (s.getVoices().length && !voces().length))) return avisar('Este dispositivo no tiene voz en español. Instálala en los ajustes, en «Texto a voz».');
    const b = (t, f, mas = {}) => el('button', {type: 'button', textContent: t, onclick: f, ...mas});
    const ritmo = b(`${+pref('ritmo') || 1}×`.replace('.', ','), () => {
      const r = RITMOS[(RITMOS.indexOf(+pref('ritmo') || 1) + 1) % RITMOS.length];
      pref('ritmo', r);
      ritmo.textContent = `${r}×`.replace('.', ',');
      if (sonando) leer();
    }, {title: 'Velocidad', ariaLabel: 'Cambiar la velocidad'});
    const cual = el('select', {ariaLabel: 'Voz', onchange: () => { if (audio) pref('grabada', cual.value === 'grabada' ? 'si' : 'no'); if (cual.value !== 'grabada') pref('cual', cual.value); if (sonando) leer(); }});
    const llenar = () => { cual.replaceChildren(...audio ? [el('option', {value: 'grabada', textContent: 'Voz grabada', selected: conGrabada()})] : [], ...voces().map(v => el('option', {value: v.voiceURI, textContent: v.name.replace(/^(Google|Microsoft) /, ''), selected: !conGrabada() && v === elegida()}))); cual.hidden = cual.options.length < 2; };
    llenar();
    if (s) s.onvoiceschanged = llenar;
    barra = el('div', {className: 'barra-voz'}, el('i', {className: 'hecho'}), el('b', {textContent: titulo}),
      el('div', {className: 'util'}, b('←', () => saltar(-1), {ariaLabel: 'Párrafo anterior'}), b('Pausa', () => sonando ? pausar() : leer(), {className: 'play fuerte'}), b('→', () => saltar(1), {ariaLabel: 'Párrafo siguiente'}), ritmo, cual, b('×', parar, {ariaLabel: 'Cerrar el audio', className: 'x'})));
    barra.setAttribute('role', 'region');
    barra.setAttribute('aria-label', 'Audio');
    document.body.append(barra);
    document.body.classList.add('con-voz');
    i = 0;
    leer();
  }
  function boton(art, titulo, id, versos) {
    const rotulo = versos ? 'Escuchar en español' : 'Escuchar', b = el('button', {type: 'button', className: 'escuchar', textContent: rotulo, onclick: async () => {
      b.disabled = true;
      b.textContent = 'Abriendo…';
      try { await abrir(art, titulo, id, versos); } finally { b.disabled = false; b.textContent = rotulo; }
    }});
    return b;
  }
  addEventListener('pagehide', () => s?.cancel());
  // Para grabar: las mismas frases que se leen, y su huella.
  const guion = async art => { preparar(art); const r = {huella: await huella(), frases: frases.map(f => f[1]), parrafo: frases.map((f, n) => f[0] !== frases[n + 1]?.[0])}; frases = []; return r; };
  // Para comprobar: cuántos trozos salen y si cubren todos los versículos.
  const prueba = async (id, html, versos) => { const g = await delEstudio(id, html, versos), r = {trozos: frases, g}; frases = []; return r; };
  return {boton, parar, guion, prueba};
})();
