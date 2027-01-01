'use strict';
// Páginas de leer/: el menú y el botón de modo claro u oscuro. El resto de la página no necesita JavaScript.
{
  const boton = document.querySelector('.tema'), abrir = document.getElementById('abrir-menu'), lista = document.getElementById('menu');
  const entradas = [['../', 'Libros'], ['../#linea', 'Línea del tiempo'], ['../#mapa', 'Mapa de referencias'], ['../#personajes', 'Personajes'], ['../#viajes', 'Mapas de viajes'],
    ['../#pueblos', 'Mapas de pueblos'], ['../#rutas', 'Rutas por tema'], ['../#curiosidades', 'Curiosidades'], ['../#sugerencias', 'Sugerencias'], ['../#acerca', 'Acerca de']];
  lista.replaceChildren(...entradas.map(([href, textContent]) => Object.assign(document.createElement('a'), {href, textContent})));
  const menu = si => { document.body.classList.toggle('menu-abierto', si); abrir.setAttribute('aria-expanded', si); };
  abrir.onclick = () => menu(!document.body.classList.contains('menu-abierto'));
  addEventListener('click', e => { if (!e.target.closest('header')) menu(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape') menu(false); });
  const rotular = () => {
    const t = document.documentElement.dataset.tema === 'oscuro' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro';
    boton.title = t; boton.setAttribute('aria-label', t);
  };
  boton.onclick = cambiarTema;
  const caja = document.createElement('div');
  caja.className = 'util';
  caja.append(botonCompartir(document.title.split(' | ')[0], location.pathname));
  document.querySelector('.estudio .portada')?.append(caja);
  addEventListener('tema', rotular);
  rotular();
}
