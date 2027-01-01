'use strict';
// Lee los estudios con la voz del dispositivo (Web Speech), párrafo a párrafo.
// En Android, pausar equivale a cancelar: por eso al seguir se repite la frase en la que iba.
const Voz = (() => {
  const s = self.speechSynthesis, RITMOS = [.8, 1, 1.2, 1.5, 1.8];
  const pref = (k, v) => { try { return v === undefined ? localStorage.getItem('voz-' + k) : localStorage.setItem('voz-' + k, v); } catch { return null; } };
  let frases = [], i = 0, sonando = false, barra = null, turno = 0, pantalla = null, actual = null;
  const voces = () => (s?.getVoices() || []).filter(v => /^es\b/i.test(v.lang.replace('_', '-')));
  const elegida = () => voces().find(v => v.voiceURI === pref('cual')) || voces().find(v => v.default) || voces()[0];

  function decir(nodo) {
    const c = nodo.cloneNode(true);
    c.querySelectorAll('sup,.k.f,button,.sin').forEach(x => x.remove());
    // La voz en español no sabe leer hebreo, griego ni etíope.
    c.querySelectorAll('.h,.g,.e').forEach(x => x.replaceWith(x.classList.contains('g') ? ' la palabra griega ' : x.classList.contains('e') ? ' la palabra etíope ' : ' la palabra hebrea '));
    c.querySelectorAll('.k').forEach(x => x.replaceWith(` ${x.textContent}. `));
    c.querySelectorAll('td,th').forEach(x => x.append('. '));
    return c.textContent.replace(/\s+/g, ' ')
      .replace(/\ba\. ?C\./g, 'antes de Cristo').replace(/\bd\. ?C\./g, 'después de Cristo')
      .replace(/\b[vV]{1,2}\. ?(?=\d)/g, 'versículo ').replace(/\b[cC]aps?\. ?(?=\d)/g, 'capítulo ')
      .replace(/(\d+):(\d+)/g, '$1, $2').replace(/(\d)[-–](?=\d)/g, '$1 a ')
      .replace(/[«»“”]/g, '').replace(/ ([.,;:])/g, '$1').replace(/\.(\s*\.)+/g, '.').trim();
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
    const SEL = 'h1,h2,h3,p,li,tr,.rv,.sub', FUERA = '.indice,.fuentes,.rot,.fuera,.ap,details,.portada p[style],p.g,p.h,p.e,thead';
    let salta = false;
    frases = [];
    for (const n of art.querySelectorAll(SEL)) {
      if (n.closest(FUERA) || (n.matches('li,.rv') && n.querySelector('p,li')) || n.parentElement.closest('tr,.rv')) continue;
      if (n.tagName === 'H2') salta = /^(Cómo leer este estudio|Fuentes|Apéndice|Referencias)/.test(n.textContent);
      if (!salta) for (const t of partir(decir(n))) frases.push([n, t]);
    }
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
  function leer() {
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
      Notas.avisar('La voz se ha detenido. Toca el botón para seguir.');
    };
    s.speak(u);
  }
  function pausar() { turno++; sonando = false; s.cancel(); despierta(false); pintar(); }
  function parar() {
    if (!barra) return;
    turno++; sonando = false; s.cancel(); despierta(false); marcar(null);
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
  function abrir(art, titulo) {
    parar();
    preparar(art);
    if (!frases.length) return;
    const b = (t, f, mas = {}) => el('button', {type: 'button', textContent: t, onclick: f, ...mas});
    const ritmo = b(`${+pref('ritmo') || 1}×`.replace('.', ','), () => {
      const r = RITMOS[(RITMOS.indexOf(+pref('ritmo') || 1) + 1) % RITMOS.length];
      pref('ritmo', r);
      ritmo.textContent = `${r}×`.replace('.', ',');
      if (sonando) leer();
    }, {title: 'Velocidad', ariaLabel: 'Cambiar la velocidad'});
    const cual = el('select', {ariaLabel: 'Voz', onchange: () => { pref('cual', cual.value); if (sonando) leer(); }});
    const llenar = () => { cual.replaceChildren(...voces().map(v => el('option', {value: v.voiceURI, textContent: v.name.replace(/^(Google|Microsoft) /, ''), selected: v === elegida()}))); cual.hidden = voces().length < 2; };
    llenar();
    s.onvoiceschanged = llenar;
    barra = el('div', {className: 'barra-voz'}, el('i', {className: 'hecho'}), el('b', {textContent: titulo}),
      el('div', {className: 'util'}, b('←', () => saltar(-1), {ariaLabel: 'Párrafo anterior'}), b('Pausa', () => sonando ? pausar() : leer(), {className: 'play fuerte'}), b('→', () => saltar(1), {ariaLabel: 'Párrafo siguiente'}), ritmo, cual, b('×', parar, {ariaLabel: 'Cerrar el audio', className: 'x'})));
    barra.setAttribute('role', 'region');
    barra.setAttribute('aria-label', 'Audio');
    document.body.append(barra);
    document.body.classList.add('con-voz');
    i = 0;
    leer();
  }
  function boton(art, titulo) {
    if (!s) return '';
    return el('button', {type: 'button', className: 'escuchar', textContent: 'Escuchar', onclick: async () => {
      // Las voces pueden tardar un momento en aparecer la primera vez.
      for (let n = 0; n < 15 && !s.getVoices().length; n++) await new Promise(ok => setTimeout(ok, 100));
      if (s.getVoices().length && !voces().length) return Notas.avisar('Este dispositivo no tiene voz en español. Instálala en los ajustes, en «Texto a voz».');
      abrir(art, titulo);
    }});
  }
  addEventListener('pagehide', () => s?.cancel());
  return {boton, parar};
})();
