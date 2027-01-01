'use strict';
// Páginas de leer/: el menú y el botón de modo claro u oscuro. El resto de la página no necesita JavaScript.
{
  const boton = document.querySelector('.tema'), abrir = document.getElementById('abrir-menu'), lista = document.getElementById('menu'), atajos = document.getElementById('atajos');
  const entradas = [['../', 'Libros'], ['../#buscar', 'Buscar'], ['../#linea', 'Línea del tiempo'], ['../#mapa', 'Mapa de referencias'], ['../#personajes', 'Personajes'], ['../#viajes', 'Mapas de viajes'],
    ['../#pueblos', 'Mapas de pueblos'], ['../#rutas', 'Rutas por tema'], ['../#planes', 'Planes de lectura'], ['../#notas', 'Mis notas'], ['../#curiosidades', 'Curiosidades'], ['../#instalar', 'Instalar y leer sin internet'], ['../#sugerencias', 'Sugerencias'], ['../#acerca', 'Acerca de']];
  const enlaces = x => x.map(([href, textContent]) => Object.assign(document.createElement('a'), {href, textContent}));
  lista.replaceChildren(...enlaces(entradas));
  atajos.replaceChildren(...enlaces(entradas.slice(1, -4)));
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
