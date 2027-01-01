'use strict';
// Lo que permite abrir la página sin internet.
// CODIGO guarda el código de esta versión. GUARDADO, lo que se ha leído o descargado, sin la parte ?v= de la dirección.
const CODIGO = 'codigo-91af563667', GUARDADO = 'guardado', ESPERA = 4000;
const FIJOS = ['./', 'app.webmanifest', 'iconos/icono.svg', 'iconos/icono-192.png', 'datos/indice.gz',
  ...['newsreader-latin-opsz-normal', 'newsreader-latin-wght-italic', 'inter-latin-wght-normal'].map(f => `letras/${f}.woff2`)];
const limpia = u => { const x = new URL(u); x.search = x.hash = ''; return x.href; };

self.addEventListener('install', e => e.waitUntil((async () => {
  // El código es el que nombra index.html.
  const pagina = await (await fetch('./', {cache: 'no-cache'})).text();
  await (await caches.open(CODIGO)).addAll([...pagina.matchAll(/(?:src|href)="([^"]+\?v=[^"]+)"/g)].map(m => m[1]));
  const c = await caches.open(GUARDADO);
  await c.addAll(FIJOS.map(u => new Request(u, {cache: 'no-cache'})));
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('codigo-') && n !== CODIGO) await caches.delete(n);
  await self.clients.claim();
})()));

// Con internet, siempre lo último. Sin internet, o si tarda y ya está guardado, lo guardado.
async function responder(e, clave) {
  const c = await caches.open(GUARDADO);
  const red = (e.request.mode === 'navigate' ? fetch(clave, {cache: 'no-cache'}) : fetch(e.request)).then(r => {
    if (r.status === 200) { const copia = r.clone(); e.waitUntil(c.put(clave, copia).catch(() => {})); }
    return r;
  });
  e.waitUntil(red.catch(() => {}));
  let reloj;
  const tarde = new Promise(ok => { reloj = setTimeout(ok, ESPERA); });
  try {
    const r = await Promise.race([red, tarde]);
    if (r) return r;
  } catch (x) {
    const hay = await c.match(clave);
    if (hay) return hay;
    throw x;
  } finally { clearTimeout(reloj); }
  return await c.match(clave) || red;
}

self.addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url), base = self.registration.scope;
  // ?h= son las descargas de sinred.js, que ya las guarda. Los PDF no se guardan.
  if (q.method !== 'GET' || !u.href.startsWith(base) || u.searchParams.has('h')) return;
  const r = u.href.slice(base.length).split(/[?#]/)[0];
  if (/^(pdf|compartir)\//.test(r)) return;
  if (r.startsWith('leer/')) {
    // Sin internet, las páginas de leer/ se abren en la aplicación.
    const m = /^leer\/(.*)\.html$/.exec(r);
    if (q.mode === 'navigate') e.respondWith(fetch(q).catch(() => Response.redirect(base + (m && m[1] !== 'index' ? '#' + m[1] : ''))));
    return;
  }
  if (q.mode === 'navigate') {
    if (r === '' || r === 'index.html') e.respondWith(responder(e, base));
    return;
  }
  e.respondWith((async () => await (await caches.open(CODIGO)).match(q.url) || responder(e, limpia(q.url)))());
});
