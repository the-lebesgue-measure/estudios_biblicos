'use strict';
// Escenas dibujadas (arte/escenas/): rotan en la portada y en la cabecera de cada libro, y acompañan a su capítulo. La lista está en escenas_lista.js.
const Escenas = (() => {
  const de = id => ESCENAS[id] || [];
  const ruta = (id, e) => `arte/escenas/${id}-${e[0]}${e[3] || ''}.webp?v=913c2b2b26`;
  const imagen = (id, e, props) => el('img', {src: ruta(id, e), alt: '', loading: 'lazy', decoding: 'async', onerror: ev => ev.target.closest('.escena-cap, .tarjeta, .mini')?.remove(), ...props});
  const mezclar = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const vistos = {};  // cabecera que tocó la última vez, para no repetirla

  // Cabecera de un libro: cada vez que se abre, otro dibujo entre el suyo de siempre y sus escenas.
  function cabecera(id, fija) {
    const hay = [...(fija ? [null] : []), ...de(id)];
    if (!hay.length) return '';
    const n = hay.length > 1 && id in vistos ? (vistos[id] + 1) % hay.length : Math.floor(Math.random() * hay.length), e = hay[vistos[id] = n];
    return e ? imagen(id, e, {className: 'ancho-d', loading: 'eager', onerror: ev => ev.target.remove()}) : fija;
  }

  const mini = (id, cap) => { const e = de(id).find(x => x[0] === cap); return e ? el('span', {className: 'mini'}, imagen(id, e)) : ''; };

  function capitulo(id, cap) {
    const hay = de(id).filter(x => x[0] === cap), e = hay[Math.floor(Math.random() * hay.length)];
    return e ? el('figure', {className: 'escena-cap'}, imagen(id, e, {alt: e[2], loading: 'eager'}), el('figcaption', {}, `${e[2]} (${e[1]}).`, el('span', {textContent: 'Dibujo hecho con inteligencia artificial. Es una recreación.'}))) : '';
  }

  // Portada: cuatro escenas al azar de libros distintos, sin repetir hasta que hayan salido todas.
  let cola = [];
  function tarjetas(grupos) {
    const salen = [];
    for (let i = 0; i < 400 && salen.length < 4; i++) {
      if (!cola.length) cola = mezclar(grupos.flatMap(g => g.libros.flatMap(l => de(l.id).map(e => [g, l, e]))));
      const x = cola.pop();
      if (!x) break;
      if (!salen.some(s => s[1] === x[1])) salen.push(x);
    }
    return salen.map(([g, l, e]) => {
      const c = l.caps.find(x => x[0] === e[0]);
      return c ? el('a', {className: 'tarjeta', href: enlaceCap(l, c)}, el('span', {className: 'cuadro'}, imagen(l.id, e)),
        el('b', {textContent: e[2]}), el('span', {textContent: e[1] + (/Testamento$/.test(g.titulo) ? '' : '. ' + (CORTOS[g.titulo] || g.titulo))})) : '';
    });
  }
  function portada(grupos) {
    const caja = el('div', {className: 'tarjetas'}), poner = () => caja.replaceChildren(...tarjetas(grupos));
    poner();
    if (!caja.children.length) return '';
    return el('section', {className: 'escenas'}, el('div', {className: 'titular'}, el('h2', {textContent: 'Escenas'}), el('button', {type: 'button', textContent: 'Otras escenas', onclick: () => { caja.classList.add('otras'); poner(); caja.scrollLeft = 0; }})), caja);
  }
  return {cabecera, mini, capitulo, portada};
})();
