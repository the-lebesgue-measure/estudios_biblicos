'use strict';
const $ = id => document.getElementById(id);
const vista = $('vista');
let indice = null, turno = 0;

// Lo eligió Anthonny para recibir las sugerencias.
const CORREO = 'anthonnywilliamfloresrojas@gmail.com';

// Los datos van comprimidos con gzip.
async function traer(ruta) {
  const r = await fetch(`datos/${ruta}.gz`, {cache: 'no-cache'});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
const leer = async id => (await traer(id)).text();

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
  const [ruta, archivo, kb] = c[5];
  const a = el('a', {href: ruta, download: archivo, className: 'boton pdf', textContent: corto ? 'PDF' : `PDF, ${kb} KB`});
  a.setAttribute('aria-label', `Descargar PDF de ${c[2]}${corto ? '' : `, ${kb} KB`}`);
  return a;
}

function listaCaps(pares) {
  return el('ul', {className: 'caps'}, ...pares.map(([l, c]) =>
    el('li', {}, el('a', {href: enlaceCap(l, c)}, Escenas.mini(l.id, c[0]), c[2] + (c[3] && !c[2].includes(c[3]) ? '. ' + c[3] : ''), el('span', {textContent: c[4]})), botonPdf(c, true))));
}

// Dibujos de arte/: los personajes y los fondos de línea, que toman el color del modo claro u oscuro.
const NS = 'http://www.w3.org/2000/svg';
function trazo(tipo, atributos, ...hijos) {
  const e = document.createElementNS(NS, tipo);
  for (const k in atributos) e.setAttribute(k, atributos[k]);
  e.append(...hijos);
  return e;
}
const fondo = n => trazo('svg', {class: 'fondo', 'aria-hidden': 'true'}, trazo('use', {href: `arte/fondos.svg?v=3a1bbbca7e#${n}`}));
const figura = n => el('img', {src: `arte/${n}.webp?v=3a1bbbca7e`, alt: '', className: n + (ANCHOS.has(n) ? ' ancho-d' : '')});

// Partes de cada testamento, por el orden de sus libros: [título, cuántos].
const PARTES = {
  'Antiguo Testamento': [['La Ley', 5], ['Libros históricos', 12], ['Poesía y sabiduría', 5], ['Profetas', 17]],
  'Nuevo Testamento': [['Evangelios', 4], ['Hechos', 1], ['Cartas', 21], ['Apocalipsis', 1]],
};
const CORTOS = {'Antiguo Testamento': 'Antiguo', 'Nuevo Testamento': 'Nuevo', 'Solo en la Biblia católica y en las ortodoxas': 'Católicos y ortodoxos', 'Textos aparte: no son Biblia': 'Fuera de la Biblia'};
// Dibujo de la cabecera de cada libro: [fondo, personaje]. Sin entrada propia, el de su grupo.
const ARTE = {'Antiguo Testamento': ['ciudad'], 'Nuevo Testamento': ['ciudad', 'carta'], '1enoc': ['sinai', 'enoc'], ester_griego: ['ciudad', 'ester']};
for (const [fondo, dibujo, ...ids] of [['sinai', 'abraham', 'genesis'], ['sinai', 'moises', 'exodo', 'levitico', 'numeros', 'deuteronomio'], ['sinai', 'jerico', 'josue'],
  ['sinai', 'debora', 'jueces'], ['sinai', 'rut', 'rut'], ['sinai', 'goliat', '1samuel'], ['ciudad', 'david', '2samuel', '1cronicas', 'salmos'], ['ciudad', 'salomon', '1reyes', '2cronicas', 'proverbios', 'eclesiastes', 'cantares'],
  ['ciudad', 'eliseo', '2reyes'], ['ciudad', 'ester', 'ester'], ['sinai', 'job', 'job'], ['ciudad', 'isaias', 'isaias'], ['ciudad', 'jeremias', 'jeremias', 'lamentaciones'], ['sinai', 'oseas', 'oseas'],
  ['sinai', 'amos', 'amos'], ['ciudad', 'jonas', 'jonas'], ['ciudad', 'miqueas', 'miqueas'], ['ciudad', 'habacuc', 'habacuc'],
  ['ciudad', 'esdras', 'esdras'], ['ciudad', 'nehemias', 'nehemias'], ['ciudad', 'daniel', 'daniel', 'daniel_griego'], ['ciudad', 'jesus', 'mateo'], ['ciudad', 'tormenta', 'marcos'], ['ciudad', 'nacimiento', 'lucas'],
  ['ciudad', 'samaritana', 'juan'], ['ciudad', 'pentecostes', 'hechos'], ['ciudad', 'evangelios', 'hebreos', 'santiago', '1pedro', '2pedro', '1juan', '2juan', '3juan', 'judas'], ['ciudad', 'patmos', 'apocalipsis']]) ids.forEach(l => { ARTE[l] = [fondo, dibujo]; });
const ANCHOS = new Set(['abraham', 'jerico', 'debora', 'rut', 'job', 'isaias', 'jeremias', 'oseas', 'amos', 'jonas', 'miqueas', 'habacuc', 'goliat', 'esdras', 'nehemias', 'daniel', 'tormenta', 'nacimiento', 'samaritana', 'pentecostes', 'carta', 'evangelios', 'patmos']);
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
  d.append(...['noe', 'ester', 'jesus'].map(figura));
  return d;
}
function panelLetras() {
  // «Babel» y su clave «Sesac» (Jeremías 25:26): la primera letra se cambia por la última, la segunda por la penúltima…
  const d = el('div', {className: 'letras'}, el('span', {textContent: 'בבל'}), el('span', {textContent: 'ששך'}));
  d.setAttribute('aria-hidden', 'true');
  return d;
}
function panelImagen(m) {
  const d = el('div', {className: 'retrato'}), i = el('img', {alt: ''});
  d.setAttribute('aria-hidden', 'true');
  if (m.portada) traerModulo(m.id, m.portada).then(b => { i.onload = () => URL.revokeObjectURL(i.src); i.src = URL.createObjectURL(new Blob([b], {type: TIPOS[m.portada.split('.').pop()]})); d.append(i); }).catch(console.error);
  return d;
}
const DIBUJOS = {planes: () => Planes.panel(), linea: panelLinea, mapa: panelMapa, curiosidades: panelLetras};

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

// Los PDF de Anthonny con la traducción palabra por palabra. Viven en la rama main del repositorio público: aquí se enlazan, y su texto se lee en #palabra (palabra.js).
const TRADUCIDOS = 'https://github.com/the-lebesgue-measure/estudios_biblicos';
function traducido(l, g) {
  const t = {'Antiguo Testamento': 'antiguo_testamento', 'Nuevo Testamento': 'nuevo_testamento'}[g.titulo];
  return t ? el('div', {className: 'util'}, el('a', {className: 'boton', href: '#palabra-' + l.id, textContent: 'Palabra por palabra'}),
    el('a', {className: 'boton', ariaLabel: 'PDF palabra por palabra', href: `${TRADUCIDOS}/raw/main/${t}/${l.nombre.normalize('NFD').replace(/[^a-z0-9]/gi, '')}.pdf`, textContent: 'PDF'})) : '';
}
function traducidos() {
  const a = (h, t) => el('a', {className: 'boton', href: TRADUCIDOS + h, textContent: t});
  return el('section', {className: 'traducidos'}, el('h2', {textContent: 'Traducción palabra por palabra'}),
    el('p', {textContent: 'Los PDF de Anthonny con el texto en español, el texto original y la traducción de cada palabra.'}),
    el('div', {}, el('a', {className: 'boton', href: '#palabra', textContent: 'Leer en la página'}), a('/raw/main/antiguo_testamento/AntiguoTestamento.pdf', 'Antiguo Testamento (PDF, 23 MB)'), a('/raw/main/nuevo_testamento/NuevoTestamento.pdf', 'Nuevo Testamento (PDF, 8 MB)'), a('#libros', 'Libro por libro en GitHub')));
}

// Jesús en el centro y seis personajes a los lados; en el celular se ven los cuatro más cercanos. Cada uno lleva a su ficha.
const GRUPOS = [[['abraham', 'Abraham'], ['moises', 'Moisés'], ['maria', 'María'], ['david', 'David'], ['ester', 'Ester'], ['pablo', 'Pablo']],
  [['rut', 'Rut'], ['isaias', 'Isaías'], ['pedro', 'Pedro'], ['maria-magdalena', 'María Magdalena'], ['josue', 'Josué'], ['debora', 'Débora']],
  [['jose', 'José'], ['daniel', 'Daniel'], ['marta', 'Marta'], ['juan-bautista', 'Juan el Bautista'], ['judit', 'Judit'], ['aaron', 'Aarón']],
  [['noe', 'Noé'], ['elias', 'Elías'], ['ana', 'Ana'], ['samuel', 'Samuel'], ['lidia', 'Lidia'], ['esteban', 'Esteban']],
  [['jacob', 'Jacob'], ['gedeon', 'Gedeón'], ['raquel', 'Raquel'], ['juan', 'Juan'], ['noemi', 'Noemí'], ['nehemias', 'Nehemías']],
  [['miriam', 'Miriam'], ['jeremias', 'Jeremías'], ['sara', 'Sara'], ['timoteo', 'Timoteo'], ['maria-betania', 'María de Betania'], ['josias', 'Josías']]];
let grupoActual = Math.floor(Math.random() * GRUPOS.length);
function escenario() {
  const gente = el('div', {className: 'gente'}), escena = el('div', {className: 'escena'}, fondo('ciudad'), gente);
  const poner = () => {
    const g = GRUPOS[grupoActual];
    gente.replaceChildren(...[...g.slice(0, 3), ['jesus', 'Jesús'], ...g.slice(3)].map(([id, nombre], i) =>
      el('a', {href: '#personajes-' + id, title: nombre, className: 'n' + Math.abs(i - 3)}, el('img', {src: `arte/g-${id}.webp?v=3a1bbbca7e`, alt: nombre, onerror: e => e.target.parentNode.remove()}))));
  };
  const otro = el('button', {type: 'button', textContent: 'Otros personajes', onclick: () => { grupoActual = (grupoActual + 1) % GRUPOS.length; poner(); }});
  poner();
  return [escena, el('div', {className: 'rotulo'}, el('span', {textContent: 'Toca a alguien para leer su historia'}), otro)];
}

function verInicio() {
  document.title = 'Estudios bíblicos: la Biblia, capítulo a capítulo';
  const buscar = el('input', {type: 'search', id: 'buscar', placeholder: 'Juan 3:16, esperanza, David…', autocomplete: 'off'});
  const res = el('div', {className: 'hallado'});
  const total = libros().reduce((s, l) => s + l.caps.length, 0);
  const [escena, pie] = escenario();
  const saltos = el('div', {className: 'saltos', role: 'group'}, ...indice.map((g, i) => el('button', {type: 'button', textContent: CORTOS[g.titulo] || g.titulo, onclick: () => irALibros(i, true)})));
  saltos.setAttribute('aria-label', 'Ir a un grupo de libros');
  const todo = el('div', {className: 'todo'},
    el('nav', {className: 'paneles'}, ...[...modulos, {id: 'planes', titulo: 'Planes de lectura', resumen: 'Veintitrés planes: desde una semana hasta la Biblia en un año, marcando lo leído.'}, {id: 'curiosidades', titulo: 'Curiosidades', resumen: 'Claves, juegos de letras e ideas raras, con lo que está en el texto y lo que no tiene base.'}].map(m =>
      el('a', {href: '#' + m.id, className: 'panel p-' + m.id}, (DIBUJOS[m.id] || panelImagen)(m),
        el('span', {className: 'pie'}, el('b', {textContent: m.titulo}), el('span', {textContent: m.resumen}))))),
    Escenas.portada(indice), el('div', {className: 'biblioteca'}, saltos, ...indice.map(grupo)), traducidos(),
    el('p', {className: 'advierte'}, 'Estudios escritos con inteligencia artificial. Ningún especialista ha revisado los textos ni las traducciones. ', el('a', {href: '#acerca', textContent: 'Cómo están hechos y con qué fuentes'}), '. ',
      el('a', {href: 'leer/', textContent: 'Lista de todos los capítulos'}), '.'));
  Buscar.montar(buscar, res, hay => { todo.hidden = escena.hidden = pie.hidden = hay; });
  // Con ratón, los personajes se mueven un poco respecto al fondo.
  const portada = el('section', {className: 'hero'}, el('div', {className: 'dice'}, el('h1', {textContent: 'La Biblia, capítulo a capítulo'}),
    el('p', {textContent: `${numerar(total)} estudios para leer aquí o descargar en PDF. Escritos con inteligencia artificial y sin revisión de especialistas.`}),
    el('label', {htmlFor: 'buscar', textContent: 'Buscar una palabra, un versículo o un personaje'}), buscar, el('div', {}, seguir()), el('div', {}, Planes.seguir()), el('div', {className: 'util'}, el('a', {className: 'boton fuerte', href: '#libros', textContent: 'Libros', ariaLabel: 'Ver los libros'}), SinRed.boton())), escena, pie);
  portada.onpointermove = e => { if (e.pointerType === 'mouse') escena.style.setProperty('--x', (e.clientX / innerWidth - .5).toFixed(3)); };
  vista.className = 'inicio';
  vista.replaceChildren(portada, res, todo);
  Animar.alBajar(todo, '.panel,.tarjeta,.traducidos');
}

function verLibro(l) {
  const leidos = Leidos.leer(), g = indice.find(x => x.libros.includes(l)), [f, p] = ARTE[l.id] || ARTE[g.titulo] || ['rollo'];
  const ya = l.caps.filter(c => leidos[`${l.id}-${c[0]}`]).length, voy = l.caps.find(c => `${l.id}-${c[0]}` === ultimo.leer());
  document.title = l.nombre;
  vista.className = 'libro';
  vista.replaceChildren(
    el('section', {className: 'cabecera c-' + f}, el('div', {className: 'dice'}, el('a', {href: '#libros-' + indice.indexOf(g), className: 'volver', textContent: '← ' + (CORTOS[g.titulo] ? g.titulo.split(':')[0] : 'Libros')}), el('h1', {textContent: l.nombre, className: /\p{L}{12}/u.test(l.nombre) ? 'larga' : ''}),
      el('p', {textContent: (l.caps.length === 1 ? '1 capítulo' : `${l.caps.length} capítulos`) + (ya ? `, ${ya} ${ya === 1 ? 'leído' : 'leídos'}` : '')}), ya ? el('div', {className: 'hecho-libro'}, el('i', {style: `width:${100 * ya / l.caps.length}%`})) : '', traducido(l, g)), el('div', {className: 'escena'}, fondo(f), Escenas.cabecera(l.id, p ? figura(p) : ''))),
    el('div', {className: 'ancho'}, voy ? seguir() : '', l.caps.length > 9 ? el('nav', {className: 'numeros', ariaLabel: 'Ir al capítulo'}, ...l.caps.map(c => el('a', {href: enlaceCap(l, c), title: c[2] + (leidos[`${l.id}-${c[0]}`] ? ' (leído)' : ''), className: (leidos[`${l.id}-${c[0]}`] ? 'ya' : '') + (c === voy ? ' aqui' : ''), textContent: c[0]}))) : '',
      listaCaps(l.caps.map(c => [l, c]))));
}

// ---------- Curiosidades ----------
const CLASES = {'Está en el texto': 'f', 'No está claro': 'p', 'Lectura posterior': 'v', 'No tiene base': 'd', 'Ideas raras o difíciles': 'i'};
async function verCuriosidades() {
  const mio = turno;
  document.title = 'Curiosidades';
  vista.className = 'curiosas';
  vista.replaceChildren(el('p', {className: 'espera', textContent: 'Abriendo…'}));
  let casos;
  try { casos = JSON.parse(await leer('curiosidades')); }
  catch (e) {
    console.error(e);
    if (mio === turno) vista.replaceChildren(el('p', {className: 'espera', textContent: 'No se pudo abrir. Revisa la conexión y recarga la página.'}));
    return;
  }
  if (mio !== turno) return;
  let clase = '', zona = '';
  const AT = new Set((indice.find(g => g.titulo === 'Antiguo Testamento')?.libros || []).map(l => l.id));
  const fichas = casos.map(c => {
    const d = el('details', {className: 'caso'}, el('summary', {}, el('span', {className: 'tx'}, el('b', {textContent: c.caso.replace(/ \((?:v\. )?[\d:, y-]+\)$/, '')}),
      el('span', {className: 'don', textContent: c.donde + (/ \(((?:v\. )?[\d:, y-]+)\)$/.exec(c.caso) ? ', ' + / \(((?:v\. )?[\d:, y-]+)\)$/.exec(c.caso)[1] : '')})),
      el('span', {className: 'k c-' + CLASES[c.clase], textContent: c.clase === 'Ideas raras o difíciles' ? 'Idea rara' : c.clase})));
    d.ontoggle = () => {
      if (!d.open || d.children.length > 1) return;
      const t = el('div', {className: 'estudio', innerHTML: c.html});
      t.querySelectorAll('a[href^="http"]').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
      d.append(el('div', {className: 'den'}, t, el('a', {className: 'boton', href: `#${c.libro}-${c.cap}`, textContent: 'Leer ' + c.donde})));
    };
    return {c, d, busca: sinTildes(c.caso + ' ' + c.donde)};
  });
  const cuenta = el('p', {className: 'ui cuenta'}), lista = el('div', {className: 'casos'});
  const buscar = el('input', {type: 'search', id: 'buscar', placeholder: 'Babel, 666, Salmo 119…', autocomplete: 'off'});
  const pintar = () => {
    const q = sinTildes(buscar.value).split(/\s+/).filter(Boolean);
    const hay = fichas.filter(f => (!clase || f.c.clase === clase) && (!zona || AT.has(f.c.libro) === (zona === 'at')) && q.every(x => f.busca.includes(x)));
    cuenta.textContent = hay.length === 1 ? '1 caso' : hay.length ? `${hay.length} casos` : 'No hay ningún caso con eso. Prueba con otra palabra o quita un filtro.';
    lista.replaceChildren(...hay.map(f => f.d));
  };
  const chips = (nombre, ops, poner) => {
    const g = el('div', {className: 'chips'}, ...ops.map(([v, t], i) => {
      const b = el('button', {type: 'button', textContent: t, onclick: () => { poner(v); g.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); pintar(); }});
      b.setAttribute('aria-pressed', !i);
      return b;
    }));
    g.setAttribute('role', 'group'); g.setAttribute('aria-label', nombre);
    return g;
  };
  const n = k => casos.filter(c => c.clase === k).length;
  buscar.oninput = pintar;
  pintar();
  vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'Curiosidades'}),
    el('p', {className: 'entrada', textContent: 'Juegos de palabras, claves, letras raras e ideas que suenan extrañas. Cada caso dice de dónde sale y qué valor tiene.'}),
    el('label', {htmlFor: 'buscar', textContent: 'Buscar un caso'}), buscar,
    chips('Valor', [['', `Todo ${casos.length}`], ...Object.keys(CLASES).map(k => [k, `${k === 'Ideas raras o difíciles' ? 'Ideas raras' : k} ${n(k)}`])], v => { clase = v; }),
    chips('Testamento', [['', 'Toda la Biblia'], ['at', 'Antiguo'], ['nt', 'Nuevo']], v => { zona = v; }),
    cuenta, lista));
}

// ---------- Sugerencias ----------
function verSugerencias(sub) {
  document.title = 'Sugerencias';
  vista.className = 'sugiere';
  const m = /^([a-z0-9_]+)-(\d+)$/.exec(sub), l = m && libros().find(x => x.id === m[1]), c = l && l.caps.find(x => x[0] === +m[2]);
  const asunto = 'Sugerencia sobre ' + (c ? c[2] : 'los estudios bíblicos');
  vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'Sugerencias'}),
    el('p', {className: 'entrada', textContent: 'Errores, dudas o ideas para mejorar los estudios y la página. Escribe a este correo:'}),
    el('a', {className: 'correo', href: `mailto:${CORREO}?subject=${encodeURIComponent(asunto)}`, textContent: CORREO}),
    el('div', {className: 'util'}, el('a', {className: 'boton fuerte', href: `mailto:${CORREO}?subject=${encodeURIComponent(asunto)}`, textContent: 'Escribir un correo'}),
      el('button', {type: 'button', textContent: 'Copiar el correo', onclick: async () => { try { await navigator.clipboard.writeText(CORREO); avisar('Correo copiado.'); } catch { avisar('No se pudo copiar.'); } }})),
    el('p', {className: 'menor', textContent: 'Si es un error, di en qué capítulo y versículo está.'})));
}

// ---------- Acerca de ----------
function verAcerca() {
  document.title = 'Acerca de';
  vista.className = 'acerca';
  const a = (h, t) => `<a href="${h}" target="_blank" rel="noopener noreferrer">${t}</a>`;
  vista.replaceChildren(el('div', {className: 'ancho', innerHTML: `<h1>Acerca de</h1>
<p class="entrada">Estudios personales de Anthonny Flores Rojas, redactados con inteligencia artificial.</p>
<h2>Léelos con cuidado</h2>
<p>Los textos los ha escrito Claude, una inteligencia artificial, a partir de las fuentes que cada capítulo cita al final. <b>Ningún especialista ha revisado los estudios ni las traducciones del hebreo, el arameo, el griego y el ge'ez.</b> Puede haber errores.</p>
<p>Las etiquetas dicen cuánto se sostiene cada dato: <span class="k f">Firme</span> <span class="k p">Probable</span> <span class="k d">Discutida</span>.</p>
<p>¿Has visto un fallo? <a href="#sugerencias">Escríbelo en Sugerencias</a>.</p>
<h2>Textos y datos</h2>
<ul><li>Reina-Valera 1909 con ortografía actualizada, de dominio público. Las palabras son las mismas; solo cambia cómo se escriben.</li>
<li>Libros de la Biblia católica: Biblia Platense, de Juan Straubinger (1883-1956). Es de dominio público en Costa Rica desde el 1 de enero de 2027, al pasar los 70 años que fija la ${a('https://www.wipo.int/wipolex/es/text/416690', 'Ley 6683')} (artículos 58 y 65). En otros países, como Estados Unidos, puede no serlo.</li>
<li>Texto hebreo y arameo de la traducción palabra por palabra: Códice de Leningrado, de ${a('https://github.com/openscriptures/morphhb', 'Open Scriptures Hebrew Bible')}, CC BY 4.0.</li>
<li>Nuevo Testamento griego: SBLGNT, © 2010 Society of Biblical Literature y Logos Bible Software, ${a('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0')}.</li>
<li>Referencias entre versículos y sus votos: ${a('https://www.openbible.info/labs/cross-references/', 'OpenBible.info')}, CC BY.</li>
<li>Capítulos donde aparece cada personaje: ${a('https://github.com/STEPBible/STEPBible-Data', 'STEPBible')}, CC BY 4.0, con ajustes propios.</li>
<li>Territorios de los grandes Estados en los mapas de pueblos: ${a('https://github.com/Seshat-Global-History-Databank/cliopatria', 'Cliopatria')}, de Seshat Global History Databank, CC BY 4.0, recortados y simplificados.</li>
<li>Septuaginta de Swete: First1KGreek, ${a('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')}.</li>
<li>Textos de Qumrán: transcripción de Martin G. Abegg, Jr., en ETCBC/dss, ${a('https://creativecommons.org/licenses/by-nc/4.0/', 'CC BY-NC 4.0')}, sin uso comercial.</li>
<li>1 Enoc y Jubileos en ge'ez: Beta maṣāḥǝft, Universidad de Hamburgo, CC BY-SA 4.0.</li></ul>
<p>Cada capítulo lleva al final sus fuentes completas.</p>
<h2>Dibujos, fotos, voz y letra</h2>
<ul><li>Los personajes y las escenas están hechos con Gemini, la inteligencia artificial de Google. Son recreaciones, no retratos.</li>
<li>Cada foto de la línea del tiempo y de los personajes lleva al pie su autor y su licencia.</li>
<li>La idea del mapa de arcos viene del de Chris Harrison y Christoph Römhild.</li>
<li>La voz grabada de «Escuchar» es sintética: voz «em_alex» del modelo Kokoro-82M, de hexgrad, con ${a('https://www.apache.org/licenses/LICENSE-2.0', 'licencia Apache 2.0')}, con el tono bajado. No es la de una persona.</li>
<li>Letra: Newsreader, Inter, GFS Didot y Noto Serif Hebrew, con licencia SIL Open Font License.</li></ul>`}));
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
  try { html = await leer(c[1].slice(0, -3)); }
  catch (e) {
    if (mio !== turno) return;
    console.error(e);
    vista.replaceChildren(el('p', {textContent: navigator.onLine ? 'No se pudo abrir el capítulo. Revisa la conexión, o recarga la página si los estudios se acaban de actualizar.' : 'No hay internet y este capítulo no está guardado. Sin conexión se abren los que ya leíste y los que descargaste.'}),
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
  vista.replaceChildren(pasos(l, c), art, pasos(l, c));
  const aqui = `${l.id}-${c[0]}`;
  const portada = art.querySelector('.portada');
  portada?.insertBefore(el('div', {className: 'util acciones-cap'}, Voz.boton(art, c[2], aqui), Notas.favorito(aqui), botonCompartir(c[2] + (c[3] ? ': ' + c[3] : ''), `leer/${l.id}-${c[0]}.html`), botonPdf(c)), portada.querySelector(':scope>p[style]'));
  art.after(Leidos.boton(aqui), Planes.pie(aqui), el('p', {className: 'error-aqui'}, el('a', {href: '#sugerencias-' + aqui, textContent: '¿Has visto un error? Escríbelo'})));
  Notas.montar(art, aqui, c[2]);
  portada?.after(Escenas.capitulo(l.id, c[0]));
  ultimo.poner(`${l.id}-${c[0]}`);
  Lectura.montar(art);
  Buscar.alAbrir(art, aqui);
  avanzar();
}

// ---------- Módulos (mapa de referencias, línea del tiempo) ----------
// Cada módulo trae su ficha (modulo.json): {id, titulo, resumen, orden, portada}.
let modulos = [], desmontar = null, abierto = '';

function cerrarModulo() {
  const f = desmontar;
  desmontar = null;
  abierto = '';
  document.body.classList.remove('con-modulo');
  try { f?.(); } catch (e) { console.error(e); }
}

const TIPOS = {svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp'};
const traerModulo = async (id, n) => (await traer(`${id}/${n}`)).arrayBuffer();

async function verModulo(id, sub) {
  const mio = turno, urls = [], raiz = el('div', {className: 'mod-' + id}, el('p', {className: 'espera', textContent: 'Abriendo…'}));
  let limpiar = null, cerrado = false, avisarTema = null;
  const alTema = e => avisarTema?.(e.detail);
  addEventListener('tema', alTema);
  abierto = id;
  desmontar = () => { cerrado = true; removeEventListener('tema', alTema); limpiar?.(); urls.forEach(u => URL.revokeObjectURL(u)); };
  document.title = modulos.find(m => m.id === id).titulo;
  vista.className = '';
  document.body.classList.add('con-modulo');
  vista.replaceChildren(raiz);
  const datos = n => traerModulo(id, n);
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
    hay: m => m === 'curiosidades' || modulos.some(x => x.id === m),
    leidos: () => new Set(Object.keys(Leidos.leer())),
    ponerSub: s => { if (!cerrado) { ctx.sub = s; history.replaceState(null, '', '#' + id + (s ? '-' + s : '')); } },
  };
  try {
    if (!$('css-' + id)) await new Promise((ok, mal) => document.head.append(
      el('link', {id: 'css-' + id, rel: 'stylesheet', href: `modulos/${id}/estilo.css?v=3a1bbbca7e`, onload: ok, onerror: mal})));
    const m = await import(`./modulos/${id}/modulo.js?v=3a1bbbca7e`);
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

// #libros baja a la lista de la portada; #libros-1, a su segundo grupo.
function irALibros(n, suave) {
  (n && $('grupo' + n) || document.querySelector('.saltos'))?.scrollIntoView({behavior: suave && !matchMedia('(prefers-reduced-motion:reduce)').matches ? 'smooth' : 'auto'});
}

function ruta() {
  if (!indice) return;
  turno++;
  document.querySelectorAll('#menu a,#atajos a,#ir-buscar').forEach(a => a.toggleAttribute('aria-current', !!a.hash && location.hash.startsWith(a.hash)));
  const mm = /^#([a-z]+)(?:-([a-z0-9_-]+))?$/.exec(location.hash);
  cerrarModulo();
  Notas.cerrar();
  if (mm && modulos.some(m => m.id === mm[1])) { Voz.parar(); scrollTo(0, 0); return verModulo(mm[1], mm[2] || ''); }
  Voz.parar();
  scrollTo(0, 0);
  if (/^#buscar(=|$)/.test(location.hash)) return Buscar.ver();
  if (mm && mm[1] === 'palabra') return Palabra.ver(mm[2]);
  if (mm && mm[1] === 'planes') return Planes.ver(mm[2]);
  if (mm && mm[1] === 'curiosidades') return verCuriosidades();
  if (mm && mm[1] === 'notas') return Notas.ver();
  if (mm && mm[1] === 'instalar') return SinRed.ver();
  if (mm && mm[1] === 'sugerencias') return verSugerencias(mm[2] || '');
  if (mm && mm[1] === 'acerca') return verAcerca();
  if (mm && mm[1] === 'libros') { verInicio(); return irALibros(mm[2]); }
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

// ---------- Arranque ----------
async function empezar() {
  try {
    const d = JSON.parse(await leer('indice'));
    indice = d.grupos;
    modulos = d.modulos;
  } catch (e) {
    console.error(e);
    vista.replaceChildren(el('div', {className: 'ancho'}, el('p', {textContent: self.DecompressionStream ? 'No se pudo abrir la página. Revisa la conexión.' : 'Este navegador es muy antiguo. Actualízalo o prueba con otro.'}),
      el('button', {type: 'button', textContent: 'Reintentar', onclick: empezar})));
    return;
  }
  // En pantallas anchas, las primeras van también a la vista (#atajos); el resto, solo en el menú.
  const mods = modulos.map(m => ['#' + m.id, m.titulo]), planes = ['#planes', 'Planes de lectura'], notas = ['#notas', 'Mis notas'];
  const atajos = [['#libros', 'Libros'], ...mods, planes, notas];
  const partes = [['Leer', [['#libros', 'Libros'], ['#buscar', 'Buscar'], planes, notas]],
    ['Explorar', [...mods, ['#curiosidades', 'Curiosidades'], ['#palabra', 'Palabra por palabra']]],
    ['La página', [['#sugerencias', 'Sugerencias'], ['#acerca', 'Acerca de'], ['#instalar', 'Instalar y leer sin internet']]]];
  const enlaces = x => x.map(([href, textContent]) => el('a', {href, textContent}));
  $('atajos').replaceChildren(...enlaces(atajos));
  $('menu').replaceChildren(...partes.map(([t, x]) => el('div', {className: 'parte-menu'}, el('h2', {textContent: t}), ...enlaces(x))), ...SinRed.enMenu());
  ruta();
}
const menu = abierto => { document.body.classList.toggle('menu-abierto', abierto); $('abrir-menu').setAttribute('aria-expanded', abierto); };
$('abrir-menu').onclick = () => menu(!document.body.classList.contains('menu-abierto'));
addEventListener('click', e => {
  if (!e.target.closest('header') || e.target.closest('header a')) menu(false);
  // Si ya se está en #libros, la dirección no cambia: se baja igual.
  const a = e.target.closest('a[href^="#libros"]');
  if (a && a.hash === location.hash) { e.preventDefault(); irALibros(a.hash.split('-')[1], true); }
});
addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
addEventListener('hashchange', ruta);
function rotularTema() {
  const t = document.documentElement.dataset.tema === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
  document.querySelectorAll('.tema').forEach(b => { b.title = t; b.setAttribute('aria-label', t); });
}
document.querySelectorAll('.tema').forEach(b => { b.onclick = () => Animar.tema(b); });
addEventListener('tema', rotularTema);
rotularTema();

// La versión con clave guardaba aquí la llave.
try { indexedDB.deleteDatabase('estudios-biblicos'); } catch {}
empezar();
