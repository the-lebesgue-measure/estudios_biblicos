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

function verInicio() {
  document.title = 'Estudios bíblicos';
  const buscar = el('input', {type: 'search', id: 'buscar', placeholder: 'Rut 1, esperanza, pacto…', autocomplete: 'off'});
  const res = el('div');
  const todo = el('div', {}, ...indice.flatMap(g => [el('h2', {textContent: g.titulo}),
    el('ul', {className: 'libros'}, ...g.libros.map(l => el('li', {}, el('a', {href: '#' + l.id}, l.nombre, el('span', {textContent: l.caps.length})))))]));
  buscar.oninput = () => {
    const q = sinTildes(buscar.value).split(/\s+/).filter(Boolean);
    todo.hidden = q.length > 0;
    res.replaceChildren();
    if (!q.length) return;
    const hay = libros().flatMap(l => l.caps.map(c => [l, c])).filter(([, c]) => {
      const palabras = sinTildes(c.slice(2, 5).join(' ')).split(/[^\p{L}\p{N}]+/u);
      return q.every(x => palabras.some(p => /^\d+$/.test(x) ? p === x : p.startsWith(x)));
    });
    res.append(el('p', {className: 'ui', textContent: hay.length > 60 ? `${hay.length} capítulos. Se muestran 60.` : hay.length === 1 ? '1 capítulo' : `${hay.length} capítulos`}),
      listaCaps(hay.slice(0, 60)));
  };
  vista.replaceChildren(el('nav', {className: 'modulos'}, ...modulos.map(m => el('a', {href: '#' + m, textContent: MODULOS[m]}))),
    el('label', {htmlFor: 'buscar', textContent: 'Buscar por capítulo o tema'}), buscar, res, todo);
}

function verLibro(l) {
  document.title = l.nombre;
  vista.replaceChildren(el('h1', {textContent: l.nombre}), listaCaps(l.caps.map(c => [l, c])));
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
  vista.replaceChildren(pasos(l, c), botonPdf(c), art, pasos(l, c));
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
      el('link', {id: 'css-' + id, rel: 'stylesheet', href: `modulos/${id}/estilo.css?v=73e6d6642d`, onload: ok, onerror: mal})));
    const m = await import(`./modulos/${id}/modulo.js?v=73e6d6642d`);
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
  const mm = /^#([a-z]+)(?:-([a-z0-9_-]+))?$/.exec(location.hash);
  cerrarModulo();
  if (mm && modulos.includes(mm[1])) { scrollTo(0, 0); return verModulo(mm[1], mm[2] || ''); }
  const m = /^#([a-z0-9_]+)(?:-(\d+))?$/.exec(location.hash);
  const l = m && libros().find(x => x.id === m[1]);
  const c = l && m[2] && l.caps.find(x => x[0] === +m[2]);
  c ? verCapitulo(l, c) : l ? verLibro(l) : verInicio();
  scrollTo(0, 0);
}

// ---------- Entrada y salida ----------
async function entrar(k) {
  const d = JSON.parse(await leer('indice', k));
  indice = d.grupos;
  modulos = d.modulos.filter(m => m in MODULOS);
  llave = k;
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
$('salir').onclick = async () => { await olvidar(); location.replace(location.pathname); };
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
