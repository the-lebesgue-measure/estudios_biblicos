'use strict';
// Planes de lectura: #planes y #planes-evangelios. Lo leído es lo mismo que marca «Marcar como leído» en cada capítulo (leidos.js).
// En este dispositivo se guarda, en «planes», cuándo se empezó cada plan: {id: fecha}.
const Planes = (() => {
  const CLAVE = 'planes', EVANGELIOS = ['mateo', 'marcos', 'lucas', 'juan'];
  const grupo = t => indice.find(g => g.titulo.startsWith(t))?.libros || [];
  const caps = ls => ls.flatMap(l => l.caps.map(c => [l, c]));
  const suelto = lista => lista.map(([id, n]) => { const l = libros().find(x => x.id === id), c = l?.caps.find(x => x[0] === n); return c && [l, c]; }).filter(Boolean);
  // Los versículos de cada capítulo, por el nombre de su PDF, para repartir los días con un largo parecido.
  const peso = ([, c]) => { const m = /_vers_(\d+)-(\d+)/.exec(c[5]?.[1] || ''); return m ? m[2] - m[1] + 1 : 25; };
  function repartir(lista, dias) {
    const total = lista.reduce((s, x) => s + peso(x), 0), sale = [];
    let i = 0, van = 0;
    for (let d = 0; d < dias; d++) {
      const dia = [];
      // Se añade un capítulo si con él el día queda más cerca de su meta. Nunca deja sin lectura a los días que faltan.
      while (i < lista.length && (d === dias - 1 || van + peso(lista[i]) / 2 <= total * (d + 1) / dias || (!dia.length && lista.length - i >= dias - d)) && (!dia.length || lista.length - i > dias - d - 1)) { van += peso(lista[i]); dia.push(lista[i++]); }
      sale.push(dia);
    }
    return sale;
  }
  const juntar = (a, b) => a.map((x, i) => [...x, ...b[i]]);
  // «genesis 1 3-5, exodo 14»: capítulos sueltos, en ese orden.
  const lista = t => suelto(t.split(',').flatMap(x => { const [id, ...ns] = x.trim().split(' '); return ns.flatMap(n => { const [a, z = a] = n.split('-').map(Number); return Array.from({length: z - a + 1}, (_, i) => [id, a + i]); }); }));
  const unoPorDia = t => () => lista(t).map(x => [x]);
  const libro = id => caps(libros().filter(l => l.id === id));
  // No se cambia el id de un plan que ya esté publicado: con él se guarda quién lo empezó.
  const PLANES = [
    {grupo: 'Para empezar', id: 'semana', titulo: 'Primera semana', dias: 7, resumen: 'Un capítulo al día para empezar: la creación, el mar, el pastor, el siervo, el hijo perdido, la resurrección y el amor.',
      hacer: unoPorDia('genesis 1, exodo 14, salmos 23, isaias 53, lucas 15, juan 20, 1corintios 13')},
    {grupo: 'Para empezar', id: 'cien', titulo: 'La Biblia en 100 capítulos', dias: 100, resumen: 'La historia entera, de la creación a la ciudad nueva, con un capítulo al día.',
      hacer: unoPorDia(`genesis 1 3 4 7 9 11 12 15 22 28 32 37 41 45, exodo 1 3 12 14 16 20 32, numeros 14, deuteronomio 6 34, josue 1 6, jueces 4 7 16, rut 1 4, 1samuel 3 8 16 17, 2samuel 7 12, salmos 23 51, 1reyes 3 8,
        proverbios 3, job 1 38, 1reyes 12 17-19, 2reyes 5, amos 5, jonas 1 3, isaias 6, 2reyes 17 22, jeremias 31, 2reyes 25, ezequiel 37, isaias 40 53, daniel 3 6, esdras 3, ester 4, nehemias 8,
        lucas 1 2, mateo 3-7, marcos 2 4 5, juan 3 4, lucas 10 15, mateo 16, juan 11, mateo 21, juan 13, mateo 26, juan 19, lucas 24, juan 20, hechos 2 7 9 10 15 28, romanos 8, 1corintios 13 15, filipenses 2, hebreos 11, 1juan 4, apocalipsis 21`)},
    {grupo: 'Para un momento', id: 'consuelo', titulo: 'Consuelo en días difíciles', dias: 14, resumen: 'Dos semanas con salmos, profetas y palabras de Jesús para cuando cuesta seguir.',
      hacer: unoPorDia('salmos 23 34 42 46 91 121 130, isaias 40 43, lamentaciones 3, mateo 11, juan 14, romanos 8, apocalipsis 21')},
    {grupo: 'Para un momento', id: 'oraciones', titulo: 'Oraciones de la Biblia', dias: 14, resumen: 'Cómo rezaron Abraham, Moisés, Ana, Salomón, Daniel, Jonás, Jesús y otros.',
      hacer: unoPorDia('genesis 18, exodo 33, 1samuel 1, 1reyes 8, 2reyes 19, nehemias 1, salmos 51 139, daniel 9, jonas 2, habacuc 3, mateo 6, juan 17, efesios 3')},
    {grupo: 'Para un momento', id: 'navidad', titulo: 'Camino a la Navidad', dias: 12, resumen: 'Siete textos del Antiguo Testamento que los cristianos leen en Navidad, y el nacimiento de Jesús en los Evangelios.',
      hacer: unoPorDia('2samuel 7, isaias 7 9 11 40, miqueas 5, malaquias 3, lucas 1, mateo 1, lucas 2, mateo 2, juan 1')},
    {grupo: 'Para un momento', id: 'semanasanta', titulo: 'Semana Santa', dias: 8, resumen: 'Del Domingo de Ramos al Domingo de Pascua: la entrada en Jerusalén, la cena, la cruz y la resurrección.',
      hacer: () => ['mateo 21', 'marcos 11', 'mateo 25', 'marcos 14', 'juan 13', 'juan 18 19', 'mateo 27', 'lucas 24, juan 20'].map(lista)},
    {grupo: 'Personas e historias', id: 'patriarcas', titulo: 'De Abraham a José', dias: 20, resumen: 'La familia con la que empieza la historia de Israel: Génesis 12 a 50.', hacer: () => repartir(lista('genesis 12-50'), 20)},
    {grupo: 'Personas e historias', id: 'moises', titulo: 'Moisés y la salida de Egipto', dias: 15, resumen: 'De la cesta en el río a la muerte de Moisés frente a la tierra prometida.', hacer: () => repartir(lista('exodo 1-20 32-34, numeros 11-14 20-21, deuteronomio 34'), 15)},
    {grupo: 'Personas e historias', id: 'david', titulo: 'La vida de David', dias: 21, resumen: 'El pastor, el fugitivo y el rey, con sus aciertos y sus culpas: de 1 Samuel 16 a 1 Reyes 2.', hacer: () => repartir(lista('1samuel 16-31, 2samuel 1-24, 1reyes 1-2'), 21)},
    {grupo: 'Personas e historias', id: 'mujeres', titulo: 'Mujeres de la Biblia', dias: 18, resumen: 'Eva, Agar, Sara, Rebeca, Miriam, Débora, Rut, Ana, Abigail, Hulda, Ester, María, Marta, la samaritana, María Magdalena y Lidia.',
      hacer: unoPorDia('genesis 3 16 21 24, exodo 2 15, jueces 4, rut 1 2, 1samuel 1 25, 2reyes 22, ester 4, lucas 1 10, juan 4 20, hechos 16')},
    {grupo: 'Personas e historias', id: 'parabolas', titulo: 'Las parábolas de Jesús', dias: 12, resumen: 'El sembrador, el buen samaritano, el hijo perdido, los talentos y las demás.',
      hacer: unoPorDia('marcos 4, mateo 13 18 20 22 25, lucas 10 12 14 15 16 18')},
    {grupo: 'Por libros', id: 'evangelios', titulo: 'Los Evangelios en 30 días', dias: 30, resumen: 'Mateo, Marcos, Lucas y Juan, unos tres capítulos al día.', hacer: () => repartir(caps(libros().filter(l => EVANGELIOS.includes(l.id))), 30)},
    {grupo: 'Por libros', id: 'hechos', titulo: 'Hechos en dos semanas', dias: 14, resumen: 'Los primeros cristianos, de Jerusalén a Roma, dos capítulos al día.', hacer: () => repartir(libro('hechos'), 14)},
    {grupo: 'Por libros', id: 'pablo', titulo: 'Las cartas de Pablo en 30 días', dias: 30, resumen: 'Las trece cartas que llevan su nombre, de Romanos a Filemón.',
      hacer: () => repartir(['romanos', '1corintios', '2corintios', 'galatas', 'efesios', 'filipenses', 'colosenses', '1tesalonicenses', '2tesalonicenses', '1timoteo', '2timoteo', 'tito', 'filemon'].flatMap(libro), 30)},
    {grupo: 'Por libros', id: 'salmos', titulo: 'Los Salmos en 30 días', dias: 30, resumen: 'Los 150 salmos, repartidos por su largo.', hacer: () => repartir(libro('salmos'), 30)},
    {grupo: 'Por libros', id: 'proverbios', titulo: 'Proverbios en un mes', dias: 31, resumen: 'Un capítulo para cada día del mes.', hacer: () => libro('proverbios').map(x => [x])},
    {grupo: 'Por libros', id: 'job', titulo: 'Job y Eclesiastés en 21 días', dias: 21, resumen: 'Dos libros que preguntan por el dolor y por el sentido de la vida.', hacer: () => repartir(['job', 'eclesiastes'].flatMap(libro), 21)},
    {grupo: 'Por libros', id: 'menores', titulo: 'Los doce profetas menores', dias: 24, resumen: 'De Oseas a Malaquías. Se llaman menores porque sus libros son cortos.',
      hacer: () => repartir(['oseas', 'joel', 'amos', 'abdias', 'jonas', 'miqueas', 'nahum', 'habacuc', 'sofonias', 'hageo', 'zacarias', 'malaquias'].flatMap(libro), 24)},
    {grupo: 'La Biblia entera', id: 'nuevo', titulo: 'El Nuevo Testamento en 90 días', dias: 90, resumen: 'De Mateo a Apocalipsis, unos tres capítulos al día.', hacer: () => repartir(caps(grupo('Nuevo')), 90)},
    {grupo: 'La Biblia entera', id: 'biblia', titulo: 'La Biblia en un año', dias: 365, resumen: 'Los 66 libros: cada día algo del Antiguo Testamento y, casi siempre, un capítulo del Nuevo.', hacer: () => juntar(repartir(caps(grupo('Antiguo')), 365), repartir(caps(grupo('Nuevo')), 365))},
    {grupo: 'Solo en la Biblia católica y en las ortodoxas', id: 'catolicos', titulo: 'Los libros católicos en 50 días', dias: 50, resumen: 'Tobías, Judit, Macabeos, Sabiduría y los demás que están en la Biblia católica y en las ortodoxas, y no en la protestante.', hacer: () => repartir(caps(grupo('Solo en la Biblia')), 50)},
    {grupo: 'Textos aparte, no son Biblia', id: 'enoc', titulo: '1 Enoc en 30 días', dias: 30, resumen: 'Ángeles caídos, viajes por el cielo y sueños. Solo la Iglesia etíope lo tiene como Biblia.', hacer: () => repartir(libro('1enoc'), 30)},
    {grupo: 'Textos aparte, no son Biblia', id: 'jubileos', titulo: 'Jubileos en 25 días', dias: 25, resumen: 'Génesis y el comienzo de Éxodo, contados de nuevo por otro autor judío. Solo la Iglesia etíope lo tiene como Biblia.', hacer: () => repartir(libro('jubileos'), 25)},
  ];
  const dias = p => p.hecho ||= p.hacer();
  const clave = ([l, c]) => `${l.id}-${c[0]}`;
  const empezados = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch { return {}; } };
  function guardar(k, d) {
    try { localStorage.setItem(k, JSON.stringify(d)); return true; } catch (e) { console.error(e); avisar('No se pudo guardar. Revisa que el navegador permita guardar datos.'); return false; }
  }
  const poner = (id, si) => { const d = empezados(); if (si) d[id] = Date.now(); else delete d[id]; return guardar(CLAVE, d); };
  function estado(p) {
    const leidos = Leidos.leer(), ds = dias(p), todos = ds.flat(), ya = todos.filter(x => leidos[clave(x)]).length;
    return {leidos, ds, total: todos.length, ya, hoy: ds.findIndex(d => d.some(x => !leidos[clave(x)]))};
  }
  const barra = (ya, total) => el('div', {className: 'barra-plan', role: 'img', ariaLabel: `${ya} de ${total} capítulos leídos`}, el('i', {style: `width:${100 * ya / total}%`}));
  const cuenta = (ya, total) => `${ya} de ${total} capítulos`;

  function verLista() {
    document.title = 'Planes de lectura';
    vista.className = 'planes';
    const mios = empezados();
    const ficha = p => {
      const a = el('a', {href: '#planes-' + p.id}, el('b', {textContent: p.titulo}), el('span', {textContent: p.resumen}));
      if (mios[p.id]) { const e = estado(p); a.append(barra(e.ya, e.total), el('small', {textContent: e.hoy < 0 ? 'Terminado' : `Vas por el día ${e.hoy + 1} de ${p.dias}`})); } else a.append(el('small', {textContent: `${p.dias} días`}));
      return a;
    };
    const grupos = new Map();
    for (const p of PLANES) { const g = mios[p.id] ? 'Tus planes' : p.grupo; grupos.set(g, [...grupos.get(g) || [], p]); }
    const orden = [...grupos].sort((a, b) => (b[0] === 'Tus planes') - (a[0] === 'Tus planes'));
    vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'Planes de lectura'}),
      el('p', {className: 'entrada', textContent: 'Elige uno y lee a tu ritmo. Lo que marques se guarda solo en este dispositivo.'}),
      ...orden.flatMap(([g, ps]) => [el('h2', {textContent: g}), el('div', {className: 'lista-planes'}, ...ps.map(ficha))])));
  }

  function verPlan(p) {
    document.title = p.titulo;
    vista.className = 'planes';
    const caja = el('div', {className: 'ancho'}), abiertas = new Set();
    vista.replaceChildren(caja);
    const marcar = (x, si) => {
      const d = {...Leidos.leer()};
      if (si) d[clave(x)] = Date.now(); else delete d[clave(x)];
      if (guardar('leidos', d) && si && !empezados()[p.id]) poner(p.id, true);
      pintar(clave(x));
    };
    const fila = (x, leidos) => {
      const k = clave(x), b = el('input', {type: 'checkbox', checked: !!leidos[k], id: 'p-' + k, onchange: e => marcar(x, e.target.checked)});
      b.setAttribute('aria-label', x[1][2] + ', leído');
      return el('li', {}, b, el('a', {href: enlaceCap(...x)}, x[1][2] + (x[1][3] && !x[1][2].includes(x[1][3]) ? '. ' + x[1][3] : '')));
    };
    function pintar(foco) {
      const e = estado(p), desde = empezados()[p.id];
      const dia = i => el('div', {className: 'dia' + (i === e.hoy ? ' toca' : '')}, el('h3', {textContent: `Día ${i + 1}`}), el('ul', {}, ...e.ds[i].map(x => fila(x, e.leidos))));
      const partes = [], largo = p.dias > 31 ? 30 : p.dias > 7 ? 7 : p.dias;
      for (let i = 0; i < e.ds.length; i += largo) {
        const fin = Math.min(i + largo, e.ds.length), hechos = e.ds.slice(i, fin).every(d => d.every(x => e.leidos[clave(x)]));
        if (largo === e.ds.length) { partes.push(...e.ds.map((_, k) => dia(k))); break; }
        const d = el('details', {}, el('summary', {textContent: `Días ${i + 1} a ${fin}${hechos ? ' ✓' : ''}`}));
        const llenar = () => { if (d.children.length < 2) d.append(...Array.from({length: fin - i}, (_, k) => dia(i + k))); };
        if (abiertas.has(i)) { d.open = true; llenar(); }
        d.ontoggle = () => { if (d.open) { abiertas.add(i); llenar(); } else abiertas.delete(i); };
        partes.push(d);
      }
      const arriba = el('div', {className: 'hoy'});
      if (e.hoy < 0) arriba.append(el('h2', {textContent: 'Plan terminado'}), el('p', {textContent: `Leíste los ${e.total} capítulos.`}));
      else arriba.append(el('h2', {textContent: desde ? `Te toca el día ${e.hoy + 1}` : e.ya ? `Empezarías por el día ${e.hoy + 1}` : 'Día 1'}), el('ul', {}, ...e.ds[e.hoy].map(x => fila(x, e.leidos))));
      const botones = el('div', {className: 'util'});
      if (!desde && e.hoy >= 0) botones.append(el('button', {type: 'button', className: 'fuerte', textContent: 'Empezar este plan', onclick: () => { if (poner(p.id, true)) pintar(); }}));
      if (desde) botones.append(el('button', {type: 'button', textContent: 'Dejar este plan', onclick: () => { if (poner(p.id, false)) { pintar(); avisar('Plan dejado. Lo leído sigue marcado.'); } }}));
      if (e.ya) {
        // Dos toques, porque quita marcas que también se ven en los capítulos.
        const b = el('button', {type: 'button', textContent: 'Empezar de cero'});
        b.onclick = () => {
          if (!b.dataset.seguro) { b.dataset.seguro = 1; b.textContent = `Quitar la marca de leído a ${e.ya === 1 ? '1 capítulo' : e.ya + ' capítulos'}`; return; }
          const d = {...Leidos.leer()};
          e.ds.flat().forEach(x => delete d[clave(x)]);
          if (guardar('leidos', d) && poner(p.id, true)) pintar();
        };
        botones.append(b);
      }
      caja.replaceChildren(el('a', {className: 'volver', href: '#planes', textContent: '← Planes de lectura'}), el('h1', {textContent: p.titulo}), el('p', {className: 'entrada', textContent: p.resumen}),
        barra(e.ya, e.total), el('p', {className: 'ui cuenta', role: 'status', textContent: cuenta(e.ya, e.total) + (desde ? `. Lo empezaste el ${new Date(desde).toLocaleDateString('es', {day: 'numeric', month: 'long'})}.` : '')}), arriba, botones, el('h2', {textContent: 'Todos los días'}), ...partes);
      if (foco) (document.getElementById('p-' + foco) || arriba.querySelector('input'))?.focus({preventScroll: true});
    }
    pintar();
  }
  const ver = sub => { const p = PLANES.find(x => x.id === sub); p ? verPlan(p) : verLista(); };

  const mio = () => PLANES.filter(p => empezados()[p.id]).sort((a, b) => empezados()[b.id] - empezados()[a.id]);
  // Para la portada: el plan empezado más reciente.
  function seguir() {
    const p = mio().find(x => estado(x).hoy >= 0);
    return p ? el('a', {className: 'seguir', href: '#planes-' + p.id}, el('span', {textContent: 'Tu plan'}), `${p.titulo}, día ${estado(p).hoy + 1}`) : '';
  }
  // Al final de un capítulo: lo que sigue en los planes empezados que lo incluyen.
  function pie(aqui) {
    const sale = mio().map(p => {
      const ds = dias(p), d = ds.findIndex(x => x.some(y => clave(y) === aqui));
      if (d < 0) return null;
      const resto = ds.flat(), s = resto[resto.findIndex(y => clave(y) === aqui) + 1];
      return el('p', {}, el('a', {href: '#planes-' + p.id, textContent: `${p.titulo}, día ${d + 1}`}), s ? '. Sigue: ' : '. Es el último capítulo.', s ? el('a', {href: enlaceCap(...s), textContent: s[1][2]}) : '');
    }).filter(Boolean);
    return sale.length ? el('div', {className: 'pie-plan'}, ...sale) : '';
  }
  function panel() {
    const d = el('div', {className: 'calendario'}, ...Array.from({length: 21}, (_, i) => el('i', {className: i < 9 ? 'ya' : i === 9 ? 'toca' : '', textContent: i + 1})));
    d.setAttribute('aria-hidden', 'true');
    return d;
  }
  return {ver, seguir, pie, panel, PLANES, dias};
})();
