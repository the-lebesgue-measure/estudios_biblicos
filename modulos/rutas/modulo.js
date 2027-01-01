// Rutas de lectura por tema. El contenido está en datos/rutas.json; aquí solo va la presentación.
const el = (t, p = {}, ...h) => { const n = Object.assign(document.createElement(t), p); n.append(...h.filter(x => x != null && x !== '')); return n; };
const CLASE = {b: 'Biblia', c: 'Solo en la Biblia católica y en las ortodoxas', e: 'Texto aparte: no es Biblia', q: 'Texto aparte: no es Biblia'};
const SEG = {F: 'Firme', P: 'Probable', D: 'Discutida'};
let soloEsencial = false; // se recuerda al ir a un capítulo y volver

export async function montar(raiz, ctx) {
  const rutas = await ctx.leerJSON('rutas.json');
  const leidos = ctx.leidos?.() ?? new Set();
  const paradas = r => r.tramos.flatMap(t => t.paradas);
  const clave = p => `${p.l}-${p.c}`;
  const hechas = ps => ps.filter(p => leidos.has(clave(p))).length;
  const [id, ...resto] = (ctx.sub || '').split('-');
  const ruta = rutas.find(r => r.id === id);

  const dibujo = r => {
    const i = el('img', {alt: '', width: r.dim[0], height: r.dim[1], decoding: 'async'});
    ctx.imagen(r.dibujo).then(u => { i.src = u; i.className = 'ya'; }, () => {});
    return i;
  };
  const cuenta = r => {
    const n = paradas(r).length, h = hechas(paradas(r));
    return `${n} paradas` + (h ? ` · ${h} ${h === 1 ? 'leída' : 'leídas'}` : '');
  };
  const tarjeta = r => el('a', {className: 'tarjeta', href: `#rutas-${r.id}`},
    el('span', {className: 'dib'}, dibujo(r)),
    el('span', {className: 'pie'}, el('b', {textContent: r.titulo}), el('span', {textContent: r.pregunta}), el('small', {textContent: cuenta(r)})));

  if (!ruta) {
    raiz.append(el('div', {className: 'ancho'},
      el('div', {className: 'cab'}, el('h1', {textContent: 'Rutas por tema'}),
        el('p', {textContent: 'Cada ruta sigue un tema por la Biblia, los libros que solo tienen católicos y ortodoxos, 1 Enoc, Jubileos y Qumrán. En cada parada se separa lo que dice el texto de lo que se leyó después.'})),
      el('div', {className: 'rejilla'}, ...rutas.map(tarjeta))));
    return () => {};
  }

  const todas = paradas(ruta), otras = rutas.indexOf(ruta);
  const fichas = new Map();
  const ficha = (p, n) => {
    const destino = ctx.enlace(p.l, p.c), leida = leidos.has(clave(p));
    const mapa = p.clase === 'b' && p.v && ctx.hay?.('mapa') ? `#mapa-${p.l}-${p.c}-${p.v}` : null;
    // Antes de salir se guarda la parada en la dirección, para que «atrás» vuelva a ella.
    const recordar = () => ctx.ponerSub(`${ruta.id}-${clave(p)}`);
    const f = el('li', {className: `parada cl-${p.clase}` + (p.ese ? ' ese' : '')},
      el('span', {className: 'num', ariaHidden: 'true', textContent: n}),
      el('p', {className: 'dato'}, el('b', {textContent: p.ref}), el('span', {className: 'sello', textContent: CLASE[p.clase]})),
      el('h3', {textContent: p.titulo}),
      el('p', {className: 'fecha', textContent: p.fecha}),
      el('blockquote', {textContent: `«${p.cita}»`}, p.rec ? el('small', {textContent: 'El rollo está roto aquí: parte de las letras son una reconstrucción.'}) : ''),
      el('h4', {textContent: 'Lo que dice el texto'}), el('p', {textContent: p.dice}),
      el('h4', {textContent: 'Lo que se leyó después'}, el('i', {className: 'seg', textContent: SEG[p.seg]})), el('p', {textContent: p.luego}),
      el('p', {className: 'ir'},
        destino ? el('a', {href: destino, className: 'boton', onclick: recordar, textContent: leida ? 'Leído. Volver al estudio' : 'Leer el estudio'}) : '',
        mapa ? el('a', {href: mapa, onclick: recordar, textContent: 'Ver sus conexiones'}) : ''));
    fichas.set(clave(p), f);
    return f;
  };

  let n = 0;
  const lista = el('div', {className: 'tramos'}, ...ruta.tramos.map(t => el('section', {},
    el('h2', {textContent: t.titulo}), el('ol', {}, ...t.paradas.map(p => ficha(p, ++n))))));
  const boton = (texto, valor) => el('button', {type: 'button', textContent: texto, onclick: () => { soloEsencial = valor; pintar(); }});
  const bTodo = boton(`Ruta completa (${todas.length})`, false), bEse = boton(`Solo lo esencial (${todas.filter(p => p.ese).length})`, true);
  const trozo = x => typeof x === 'string' ? x : el('a', {href: x[1], target: '_blank', rel: 'noopener noreferrer', textContent: x[0]});
  const iglesias = ruta.ramas?.length ? el('section', {className: 'ramas'},
    el('h2', {textContent: 'Cómo lo ven hoy las distintas iglesias'}),
    el('p', {textContent: 'Cada postura lleva el enlace del documento o del autor que la dice. Ninguna se presenta como ganadora, y dentro de cada rama hay diferencias. Los cristianos sin denominación no tienen un documento común, y por eso se nombra a quien habla.'}),
    ...ruta.ramas.map(t => el('div', {className: 'rama-tema'}, el('h3', {textContent: t.titulo}), el('p', {textContent: t.frase}),
      el('dl', {}, ...t.filas.flatMap(([rama, texto]) => [el('dt', {textContent: rama}), el('dd', {}, ...texto.map(trozo))]))))) : '';
  const pintar = () => {
    lista.classList.toggle('corta', soloEsencial);
    bTodo.ariaPressed = String(!soloEsencial);
    bEse.ariaPressed = String(soloEsencial);
  };

  raiz.append(el('article', {className: 'ancho ruta'},
    el('a', {className: 'volver', href: '#rutas', textContent: '← Todas las rutas'}),
    el('div', {className: 'cab con'},
      el('div', {}, el('h1', {textContent: ruta.titulo}), el('p', {className: 'preg', textContent: ruta.pregunta}), el('p', {textContent: ruta.entrada})),
      dibujo(ruta)),
    el('section', {className: 'claves'}, el('h2', {textContent: 'Lo que se ve al recorrerla'}), el('ul', {}, ...ruta.claves.map(c => el('li', {textContent: c})))),
    el('div', {className: 'modo', role: 'group', ariaLabel: 'Qué ver de la ruta'}, bTodo, bEse,
      iglesias ? el('button', {type: 'button', textContent: 'Qué dicen las iglesias', onclick: () => iglesias.scrollIntoView({block: 'start'})}) : ''),
    el('details', {className: 'leyenda'}, el('summary', {textContent: 'Cómo leer las paradas'}),
      el('p', {textContent: 'Van en el orden aproximado en que se escribieron, por épocas. Dentro de cada época se sigue el orden de la Biblia o el que ayuda a entender. Muchas fechas se discuten.'}),
      el('p', {textContent: 'Las etiquetas acompañan a «Lo que se leyó después». Firme: se puede comprobar. Probable: hay buenos indicios, pero cabe otra explicación. Discutida: los especialistas no coinciden.'}),
      el('p', {textContent: 'Las citas de la Biblia son de la Reina-Valera 1909 con ortografía actualizada. Los textos están escritos con Claude (IA) a partir de los estudios, sin revisión académica. Los dibujos también están hechos con IA.'})),
    lista, iglesias,
    el('nav', {className: 'mas', ariaLabel: 'Otras rutas'}, el('h2', {textContent: 'Otras rutas'}),
      el('div', {className: 'rejilla'}, ...[1, 2, 3].map(k => tarjeta(rutas[(otras + k) % rutas.length]))))));

  const meta = fichas.get(resto.join('-'));
  if (meta && soloEsencial && !meta.classList.contains('ese')) soloEsencial = false;
  pintar();
  if (meta) { await new Promise(requestAnimationFrame); meta.scrollIntoView({block: 'start'}); }
  return () => {};
}
