'use strict';
const $ = id => document.getElementById(id);
const vista = $('vista');
let llave = null, indice = null, turno = 0;

const deB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const txt = s => new TextEncoder().encode(s);
class ClaveMala extends Error {}

// ---------- Cifrado ----------
async function traer(ruta, cache) {
  const r = await fetch(ruta, {cache});
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), {estado: r.status});
  return r;
}

async function abrirLlave(clave) {
  const c = await (await traer('clave.json', 'no-store')).json();
  const base = await crypto.subtle.importKey('raw', txt(clave.trim().normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const k = await crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: deB64(c.sal), iterations: c.it},
    base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
  let cruda;
  try { cruda = await crypto.subtle.decrypt({name: 'AES-GCM', iv: deB64(c.iv)}, k, deB64(c.llave)); }
  catch { throw new ClaveMala(); }
  return crypto.subtle.importKey('raw', cruda, 'AES-GCM', false, ['decrypt']);
}

async function descifrar(id, k = llave) {
  const b = new Uint8Array(await (await traer('datos/' + id, 'no-cache')).arrayBuffer());
  return crypto.subtle.decrypt({name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: txt(id)}, k, b.subarray(12));
}

async function leer(id, k = llave) {
  const claro = await descifrar(id, k);
  return new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

// ---------- Recordar la llave (no extraíble) en este dispositivo ----------
function almacen(modo, f) {
  return new Promise((ok, mal) => {
    const a = indexedDB.open('estudios-biblicos', 1);
    a.onupgradeneeded = () => a.result.createObjectStore('llave');
    a.onerror = () => mal(a.error);
    a.onsuccess = () => {
      const t = a.result.transaction('llave', modo), p = f(t.objectStore('llave'));
      t.oncomplete = () => { a.result.close(); ok(p.result); };
      t.onerror = t.onabort = () => mal(t.error);
    };
  });
}
const guardada = () => almacen('readonly', s => s.get('k')).catch(() => null);
const guardar = k => almacen('readwrite', s => s.put(k, 'k')).catch(() => {});
const olvidar = () => almacen('readwrite', s => s.delete('k')).catch(() => {});

// ---------- Vistas ----------
function el(tipo, props = {}, ...hijos) {
  const e = Object.assign(document.createElement(tipo), props);
  e.append(...hijos);
  return e;
}
const enlaceCap = (l, c) => `#${l.id}-${c[0]}`;
const sinTildes = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const libros = () => indice.flatMap(g => g.libros);

function botonPdf(c, corto) {
  if (!c[5]) return '';
  const [id, archivo, kb] = c[5];
  const normal = corto ? 'PDF' : `Descargar PDF (${kb} KB)`;
  const b = el('button', {type: 'button', className: 'pdf', textContent: normal, title: archivo});
  if (corto) b.setAttribute('aria-label', 'Descargar PDF de ' + c[2]);
  b.onclick = async () => {
    b.disabled = true;
    b.textContent = corto ? '…' : 'Descargando…';
    try {
      const url = URL.createObjectURL(new Blob([await descifrar(id)], {type: 'application/pdf'}));
      const a = el('a', {href: url, download: archivo});
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      b.textContent = normal;
    } catch (e) {
      console.error(e);
      b.textContent = corto ? 'Reintentar' : 'No se pudo descargar. Reintentar';
    }
    b.disabled = false;
  };
  return b;
}

function listaCaps(pares) {
  return el('ul', {className: 'caps'}, ...pares.map(([l, c]) =>
    el('li', {}, el('a', {href: enlaceCap(l, c)}, c[2] + (c[3] && !c[2].includes(c[3]) ? '. ' + c[3] : ''), el('span', {textContent: c[4]})), botonPdf(c, true))));
}

// Dibujos de arte/: los personajes y los fondos de línea, que toman el color del modo claro u oscuro.
const NS = 'http://www.w3.org/2000/svg';
function trazo(tipo, atributos, ...hijos) {
  const e = document.createElementNS(NS, tipo);
  for (const k in atributos) e.setAttribute(k, atributos[k]);
  e.append(...hijos);
  return e;
}
const fondo = n => trazo('svg', {class: 'fondo', 'aria-hidden': 'true'}, trazo('use', {href: `arte/fondos.svg?v=a223b0cec1#${n}`}));
const figura = n => el('img', {src: `arte/${n}.webp?v=a223b0cec1`, alt: '', className: n});

// Partes de cada testamento, por el orden de sus libros: [título, cuántos].
const PARTES = {
  'Antiguo Testamento': [['La Ley', 5], ['Libros históricos', 12], ['Poesía y sabiduría', 5], ['Profetas', 17]],
  'Nuevo Testamento': [['Evangelios', 4], ['Hechos', 1], ['Cartas', 21], ['Apocalipsis', 1]],
};
const CORTOS = {'Antiguo Testamento': 'Antiguo', 'Nuevo Testamento': 'Nuevo', 'Solo en la Biblia católica y en las ortodoxas': 'Católicos y ortodoxos', 'Textos aparte: no son Biblia': 'Fuera de la Biblia'};
// Dibujo de la cabecera de cada libro: [fondo, personaje]. Sin entrada propia, el de su grupo.
const ARTE = {'Antiguo Testamento': ['ciudad'], 'Nuevo Testamento': ['ciudad', 'jesus'],
  genesis: ['sinai', 'abraham'], '1enoc': ['sinai', 'noe'], ester: ['ciudad', 'ester'], ester_griego: ['ciudad', 'ester']};
for (const l of ['exodo', 'levitico', 'numeros', 'deuteronomio']) ARTE[l] = ['sinai', 'moises'];
for (const l of ['1samuel', '2samuel', '1cronicas', 'salmos']) ARTE[l] = ['ciudad', 'david'];
const numerar = n => n.toLocaleString('es', {useGrouping: 'always'}).replace(/\./g, '\u202f');

function panelMapa() {
  const s = trazo('svg', {viewBox: '0 0 400 200', preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true'});
  let n = 9;
  const azar = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 64; i++) {
    const a = 12 + azar() * 376, b = 12 + azar() * 376, r = Math.abs(a - b) / 2;
    if (r < 5 || r > 150) continue;
    s.append(trazo('path', {d: `M${Math.min(a, b)} 186A${r} ${r * .94} 0 0 1 ${Math.max(a, b)} 186`, pathLength: 1, stroke: `hsl(${(330 + r * 2.1) % 360} 62% 58%)`, style: `--i:${i}`}));
  }
  for (let x = 12; x < 389; x += 4) s.append(trazo('path', {class: 'barra', d: `M${x} 188v${3 + azar() * 8}`}));
  return s;
}
function panelLinea() {
  const d = el('div', {className: 'franjas'});
  d.setAttribute('aria-hidden', 'true');
  ['#2f6f86', '#b5683a', '#b98b3c', '#5d8a4c', '#a8434d', '#4d72ad', '#5a4a86', '#b8666d', '#4f9a78', '#cf7350'].forEach(c => d.append(el('i', {style: 'background:' + c})));
  d.append(...['moises', 'david', 'ester', 'jesus'].map(figura));
  return d;
}
const PANELES = {
  linea: ['Los sucesos en orden, con dibujos y fotos de lo que se ha encontrado.', panelLinea],
  mapa: ['Cada arco une dos versículos. Acércate y toca uno para leerlo.', panelMapa],
};

const ultimo = {
  leer() { try { return localStorage.getItem('ultimo'); } catch { return null; } },
  poner(v) { try { v ? localStorage.setItem('ultimo', v) : localStorage.removeItem('ultimo'); } catch {} },
};
function seguir() {
  const m = /^([a-z0-9_]+)-(\d+)$/.exec(ultimo.leer() || ''), l = m && libros().find(x => x.id === m[1]), c = l && l.caps.find(x => x[0] === +m[2]);
  return c ? el('a', {className: 'seguir', href: enlaceCap(l, c)}, el('span', {textContent: 'Seguir leyendo'}), c[2]) : '';
}

function grupo(g, i) {
  const fila = l => el('li', {}, el('a', {href: '#' + l.id}, el('span', {className: 'nom', textContent: l.nombre}), el('span', {className: 'num', textContent: l.caps.length})));
  const partes = PARTES[g.titulo], cabe = partes && partes.reduce((s, p) => s + p[1], 0) === g.libros.length;
  let n = 0;
  const cuerpo = (cabe ? partes : [['', g.libros.length]]).map(([t, k]) =>
    el('div', {className: 'parte'}, t ? el('h3', {textContent: t}) : '', el('ul', {className: 'libros'}, ...g.libros.slice(n, n += k).map(fila))));
  return el('section', {className: 'grupo', id: 'grupo' + i},
    el('div', {className: 'titular'}, el('h2', {textContent: g.titulo}), el('p', {textContent: `${g.libros.length} libros, ${numerar(g.libros.reduce((s, l) => s + l.caps.length, 0))} capítulos`.replace(/^(\d+) libros/, g.titulo.startsWith('Textos') ? '$1 textos' : '$1 libros')})), ...cuerpo);
}

function verInicio() {
  document.title = 'Estudios bíblicos';
  const buscar = el('input', {type: 'search', id: 'buscar', placeholder: 'Rut 1, esperanza, pacto…', autocomplete: 'off'});
  const res = el('div', {className: 'hallado'});
  const total = libros().reduce((s, l) => s + l.caps.length, 0);
  const escena = el('div', {className: 'escena'}, fondo('ciudad'), figura('moises'), figura('jesus'));
  const saltos = el('div', {className: 'saltos', role: 'group'}, ...indice.map((g, i) => el('button', {type: 'button', textContent: CORTOS[g.titulo] || g.titulo,
    onclick: () => $('grupo' + i).scrollIntoView({behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth'})})));
  saltos.setAttribute('aria-label', 'Ir a un grupo de libros');
  const todo = el('div', {className: 'todo'},
    el('nav', {className: 'paneles'}, ...modulos.map(m => el('a', {href: '#' + m, className: 'panel p-' + m}, PANELES[m][1](),
      el('span', {className: 'pie'}, el('b', {textContent: MODULOS[m]}), el('span', {textContent: PANELES[m][0]}))))),
    saltos, ...indice.map(grupo));
  buscar.oninput = () => {
    const q = sinTildes(buscar.value).split(/\s+/).filter(Boolean);
    todo.hidden = escena.hidden = q.length > 0;
    res.replaceChildren();
    if (!q.length) return;
    const hay = libros().flatMap(l => l.caps.map(c => [l, c])).filter(([, c]) => {
      const palabras = sinTildes(c.slice(2, 5).join(' ')).split(/[^\p{L}\p{N}]+/u);
      return q.every(x => palabras.some(p => /^\d+$/.test(x) ? p === x : p.startsWith(x)));
    });
    res.append(el('p', {className: 'ui', textContent: hay.length > 60 ? `${hay.length} capítulos. Se muestran 60.` : hay.length === 1 ? '1 capítulo' : `${hay.length} capítulos`}),
      listaCaps(hay.slice(0, 60)));
  };
  // Con ratón, los personajes se mueven un poco respecto al fondo.
  const portada = el('section', {className: 'hero'}, el('div', {className: 'dice'}, el('h1', {textContent: 'La Biblia, capítulo a capítulo'}),
    el('p', {textContent: `${numerar(total)} estudios para leer aquí o descargar en PDF.`}),
    el('label', {htmlFor: 'buscar', textContent: 'Buscar por capítulo o tema'}), buscar, seguir()), escena);
  portada.onpointermove = e => { if (e.pointerType === 'mouse') escena.style.setProperty('--x', (e.clientX / innerWidth - .5).toFixed(3)); };
  vista.className = 'inicio';
  vista.replaceChildren(portada, res, todo);
}

function verLibro(l) {
  const g = indice.find(x => x.libros.includes(l)), [f, p] = ARTE[l.id] || ARTE[g.titulo] || ['rollo'];
  document.title = l.nombre;
  vista.className = 'libro';
  vista.replaceChildren(
    el('section', {className: 'cabecera c-' + f}, el('div', {className: 'dice'}, el('a', {href: '#', className: 'volver', textContent: '← ' + (CORTOS[g.titulo] ? g.titulo.split(':')[0] : 'Libros')}), el('h1', {textContent: l.nombre}),
      el('p', {textContent: l.caps.length === 1 ? '1 capítulo' : `${l.caps.length} capítulos`})), el('div', {className: 'escena'}, fondo(f), p ? figura(p) : '')),
    el('div', {className: 'ancho'}, l.caps.length > 9 ? el('nav', {className: 'numeros', ariaLabel: 'Ir al capítulo'}, ...l.caps.map(c => el('a', {href: enlaceCap(l, c), title: c[2], textContent: c[0]}))) : '',
      listaCaps(l.caps.map(c => [l, c]))));
}

function pasos(l, c) {
  const i = l.caps.indexOf(c), a = l.caps[i - 1], s = l.caps[i + 1];
  return el('nav', {className: 'pasos ui'},
    a ? el('a', {href: enlaceCap(l, a), textContent: '← ' + a[2]}) : el('span'),
    el('a', {href: '#' + l.id, textContent: 'Capítulos'}),
    s ? el('a', {href: enlaceCap(l, s), textContent: s[2] + ' →'}) : el('span'));
}

async function verCapitulo(l, c) {
  const mio = ++turno;
  document.title = c[2];
  vista.className = 'lectura';
  vista.replaceChildren(el('p', {textContent: 'Abriendo ' + c[2] + '…'}));
  let html;
  try { html = await leer(c[1]); }
  catch (e) {
    if (mio !== turno) return;
    console.error(e);
    vista.replaceChildren(el('p', {textContent: 'No se pudo abrir el capítulo. Revisa la conexión, o recarga la página si los estudios se acaban de actualizar.'}),
      el('button', {type: 'button', textContent: 'Reintentar', onclick: () => verCapitulo(l, c)}));
    return;
  }
  if (mio !== turno) return;
  const art = el('article', {className: 'estudio', innerHTML: html});
  art.querySelectorAll('table').forEach(t => { const d = el('div', {className: 'tabla'}); t.replaceWith(d); d.append(t); });
  art.querySelectorAll('a[href^="http"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  // El índice del capítulo se desplaza sin cambiar la dirección, que indica el capítulo abierto.
  art.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', ev => {
    ev.preventDefault();
    const d = art.querySelector('#' + CSS.escape(a.getAttribute('href').slice(1)));
    if (d) { const p = d.closest('details'); if (p) p.open = true; d.scrollIntoView(); }
  }));
  // El apéndice es muy largo: queda plegado.
  const ap = [...art.children].find(h => h.tagName === 'H2' && /^Apéndice/.test(h.textContent));
  if (ap) {
    const d = el('details', {}, el('summary', {textContent: 'Mostrar el apéndice'}));
    ap.after(d);
    while (d.nextSibling) d.append(d.nextSibling);
  }
  vista.replaceChildren(pasos(l, c), art, botonPdf(c), pasos(l, c));
  art.querySelector('.portada')?.append(botonPdf(c));
  ultimo.poner(`${l.id}-${c[0]}`);
  avanzar();
}

// ---------- Módulos (mapa de referencias, línea del tiempo) ----------
const MODULOS = {mapa: 'Mapa de referencias', linea: 'Línea del tiempo'};
let modulos = [], desmontar = null, abierto = '';

function cerrarModulo() {
  const f = desmontar;
  desmontar = null;
  abierto = '';
  document.body.classList.remove('con-modulo');
  try { f?.(); } catch (e) { console.error(e); }
}

async function verModulo(id, sub) {
  const mio = turno, urls = [], raiz = el('div', {className: 'mod-' + id}, el('p', {className: 'espera', textContent: 'Abriendo…'}));
  let limpiar = null, cerrado = false, avisarTema = null;
  const alTema = e => avisarTema?.(e.detail);
  addEventListener('tema', alTema);
  abierto = id;
  desmontar = () => { cerrado = true; removeEventListener('tema', alTema); limpiar?.(); urls.forEach(u => URL.revokeObjectURL(u)); };
  document.title = MODULOS[id];
  vista.className = '';
  document.body.classList.add('con-modulo');
  vista.replaceChildren(raiz);
  const datos = async n => {
    const claro = await descifrar(`${id}/${n}`);
    return new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  };
  const TIPOS = {svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp'};
  const ctx = {
    sub, leer: datos,
    get tema() { return document.documentElement.dataset.tema; },
    alCambiarTema: f => { avisarTema = f; },
    leerJSON: async n => JSON.parse(new TextDecoder().decode(await datos(n))),
    imagen: async n => {
      const u = URL.createObjectURL(new Blob([await datos(n)], {type: TIPOS[n.split('.').pop()]}));
      cerrado ? URL.revokeObjectURL(u) : urls.push(u);
      return u;
    },
    libros: libros().map(l => ({id: l.id, nombre: l.nombre, caps: l.caps.map(c => c[0])})),
    enlace: (libro, cap) => {
      const l = libros().find(x => x.id === libro), c = l && l.caps.find(x => x[0] === +cap);
      return c ? enlaceCap(l, c) : null;
    },
    ponerSub: s => { if (!cerrado) { ctx.sub = s; history.replaceState(null, '', '#' + id + (s ? '-' + s : '')); } },
  };
  try {
    if (!$('css-' + id)) await new Promise((ok, mal) => document.head.append(
      el('link', {id: 'css-' + id, rel: 'stylesheet', href: `modulos/${id}/estilo.css?v=a223b0cec1`, onload: ok, onerror: mal})));
    const m = await import(`./modulos/${id}/modulo.js?v=a223b0cec1`);
    if (mio !== turno) return;
    raiz.replaceChildren();
    const f = await m.montar(raiz, ctx);
    if (cerrado) f?.(); else limpiar = f;
  } catch (e) {
    if (mio !== turno) return;
    console.error(e);
    raiz.replaceChildren(el('p', {className: 'espera', textContent: 'No se pudo abrir. Revisa la conexión y recarga la página.'}));
  }
}

function ruta() {
  if (!indice) return;
  turno++;
  document.querySelectorAll('#menu a').forEach(a => a.toggleAttribute('aria-current', location.hash.startsWith(a.hash)));
  const mm = /^#([a-z]+)(?:-([a-z0-9_-]+))?$/.exec(location.hash);
  cerrarModulo();
  if (mm && modulos.includes(mm[1])) { scrollTo(0, 0); return verModulo(mm[1], mm[2] || ''); }
  const m = /^#([a-z0-9_]+)(?:-(\d+))?$/.exec(location.hash);
  const l = m && libros().find(x => x.id === m[1]);
  const c = l && m[2] && l.caps.find(x => x[0] === +m[2]);
  c ? verCapitulo(l, c) : l ? verLibro(l) : verInicio();
  scrollTo(0, 0);
  avanzar();
}

// Línea fina de la cabecera: cuánto se ha leído del capítulo.
function avanzar() {
  const alto = document.documentElement.scrollHeight - innerHeight;
  $('avance').style.transform = `scaleX(${vista.className === 'lectura' && alto > 0 ? Math.min(1, scrollY / alto) : 0})`;
}
addEventListener('scroll', avanzar, {passive: true});

// ---------- Entrada y salida ----------
async function entrar(k) {
  const d = JSON.parse(await leer('indice', k));
  indice = d.grupos;
  modulos = d.modulos.filter(m => m in MODULOS);
  llave = k;
  $('menu').replaceChildren(...modulos.map(m => el('a', {href: '#' + m, textContent: MODULOS[m]})));
  $('entrada').hidden = true;
  $('app').hidden = false;
  ruta();
}

$('puerta').onsubmit = async ev => {
  ev.preventDefault();
  const aviso = $('aviso');
  $('abrir').disabled = true;
  aviso.textContent = 'Comprobando la clave…';
  try {
    const k = await abrirLlave($('clave').value);
    await entrar(k);
    if ($('recordar').checked) await guardar(k);
    $('clave').value = '';
    aviso.textContent = '';
  } catch (e) {
    console.error(e);
    aviso.textContent = e instanceof ClaveMala ? 'Esa clave no es correcta.'
      : e.estado === 404 ? 'La página todavía no tiene clave puesta.'
      : !self.crypto?.subtle || !self.DecompressionStream ? 'Este navegador es muy antiguo. Actualízalo o prueba con otro.'
      : 'No se pudo abrir. Revisa la conexión y vuelve a intentarlo.';
  } finally { $('abrir').disabled = false; }
};
$('ver').onclick = () => {
  const ver = $('clave').type === 'password';
  $('clave').type = ver ? 'text' : 'password';
  $('ver').textContent = ver ? 'Ocultar' : 'Ver';
  $('ver').setAttribute('aria-pressed', ver);
};
$('salir').onclick = async () => { await olvidar(); ultimo.poner(null); location.replace(location.pathname); };
addEventListener('hashchange', ruta);
function rotularTema() {
  const t = document.documentElement.dataset.tema === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  document.querySelectorAll('.tema').forEach(b => { b.title = t; b.setAttribute('aria-label', t); });
}
document.querySelectorAll('.tema').forEach(b => { b.onclick = cambiarTema; });
addEventListener('tema', rotularTema);
rotularTema();

guardada().then(async k => {
  if (!k) return;
  // Si la clave cambió, la llave guardada ya no abre el índice y hay que escribir la nueva.
  try { await entrar(k); } catch (e) { if (e.name === 'OperationError') await olvidar(); }
});
