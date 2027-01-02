'use strict';
// Tamaño de toda la aplicación, guardado solo en el dispositivo. Va en <head>, para que no se vea el cambio al abrir.
// En celulares y tabletas se cambia la escala de la pantalla (viewport): así se reduce todo a la vez, también los mapas y la línea del tiempo,
// y los toques siguen cayendo en su sitio. Las computadoras no hacen caso de esa escala y ya tienen la suya, con Ctrl y −.
const Tamano = (() => {
  const PASOS = ['0.7', '0.8', '0.9', '1', '1.1', '1.2'], tactil = matchMedia('(pointer:coarse)').matches;
  const meta = document.querySelector('meta[name=viewport]');
  let puesto = '1';
  try { const t = localStorage.getItem('tamano'); if (PASOS.includes(t)) puesto = t; } catch {}
  const aplicar = () => {
    if (!tactil) return;
    const escala = puesto === '1' ? 'width=device-width,initial-scale=1' : `initial-scale=${puesto}`;
    // Con el mínimo y el máximo iguales, la pantalla pasa a esa escala aunque ya esté abierta. Después se quitan, para poder acercar con dos dedos.
    meta.content = `${escala},minimum-scale=${puesto},maximum-scale=${puesto}`;
    setTimeout(() => { meta.content = `${escala},minimum-scale=${puesto}`; }, 300);
    document.documentElement.style.setProperty('--app', puesto);
  };
  if (puesto !== '1') aplicar();

  // La fila del menú.
  function control() {
    if (!tactil) return el('p', {className: 'tamano', textContent: 'Para ver todo más pequeño o más grande: Ctrl y −, o Ctrl y +.'});
    const cuanto = el('output'), boton = (d, textContent, ariaLabel) => el('button', {type: 'button', textContent, ariaLabel, onclick: () => {
      const t = PASOS[PASOS.indexOf(puesto) + d];
      if (!t) return;
      const raiz = document.documentElement, donde = scrollY / raiz.scrollHeight;
      puesto = t;
      aplicar();
      try { localStorage.setItem('tamano', t); } catch {}
      poner();
      setTimeout(() => scrollTo(0, donde * raiz.scrollHeight), 60);
    }});
    const menos = boton(-1, 'A−', 'Todo más pequeño'), mas = boton(1, 'A+', 'Todo más grande');
    const poner = () => {
      cuanto.textContent = `${Math.round(puesto * 100)} %`;
      menos.disabled = puesto === PASOS[0];
      mas.disabled = puesto === PASOS.at(-1);
    };
    poner();
    return el('div', {className: 'letra tamano', role: 'group', ariaLabel: 'Tamaño de toda la aplicación'}, el('span', {textContent: 'Tamaño de todo'}), menos, cuanto, mas);
  }
  return {control};
})();
