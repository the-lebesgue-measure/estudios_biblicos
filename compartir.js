'use strict';
// Botón para compartir un capítulo. El enlace es el de leer/, que lleva su título y su imagen para WhatsApp o Facebook.
function botonCompartir(titulo, direccion) {
  const b = document.createElement('button'), url = new URL(direccion, location.href).href;
  b.type = 'button';
  b.textContent = 'Compartir';
  b.setAttribute('aria-live', 'polite');
  const decir = t => { b.textContent = t; setTimeout(() => { b.textContent = 'Compartir'; }, 2500); };
  b.onclick = async () => {
    if (navigator.share) {
      try { await navigator.share({title: titulo, url}); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(url); decir('Enlace copiado'); } catch { decir('No se pudo copiar'); }
  };
  return b;
}
