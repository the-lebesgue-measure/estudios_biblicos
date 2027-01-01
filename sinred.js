'use strict';
// Instalar la página en el dispositivo y descargar los estudios para leerlos sin internet.
const SinRed = (() => {
  const GUARDADO = 'guardado', FICHA = 'sinred-hecho', puede = 'serviceWorker' in navigator && 'caches' in self;
  let invitacion = null, bajando = null, alCambiar = null;
  if (puede) navigator.serviceWorker.register('sw.js').catch(console.error);
  // Si el navegador invita a instalar, es que no está instalada.
  const YA = 'instalada', apuntarYa = si => { try { si ? localStorage.setItem(YA, 1) : localStorage.removeItem(YA); } catch {} };
  const consta = () => { try { return !!localStorage.getItem(YA); } catch { return false; } };
  const repasar = () => { alCambiar?.(); document.querySelectorAll('.poner-app').forEach(b => { b.hidden = instalada() || consta(); }); };
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); invitacion = e; apuntarYa(false); repasar(); });
  addEventListener('appinstalled', () => { invitacion = null; apuntarYa(true); repasar(); });
  const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  // Instalada, guarda sola los dibujos, los índices y el buscador (unos 7 MB), para que la portada se vea entera sin internet.
  if (puede && instalada()) addEventListener('load', async () => {
    try { await bajar('general', JSON.parse(await leer('sinred')), () => {}); } catch (e) { if (navigator.onLine) console.error(e); }
  });

  const TITULOS = {antiguo_testamento: 'Antiguo Testamento', nuevo_testamento: 'Nuevo Testamento', solo_biblia_catolica: 'Solo en la Biblia católica y en las ortodoxas',
    textos_aparte: 'Textos aparte: no son Biblia', modulos: 'Línea del tiempo, mapas, personajes y rutas', palabra: 'Traducción palabra por palabra'};
  const mega = b => b < 1e6 ? '1 MB' : Math.round(b / 1e6) + ' MB';
  // {ruta: huella} de lo que ya se descargó.
  const hecho = async () => { const r = await (await caches.open(GUARDADO)).match(FICHA); return r ? r.json() : {}; };
  const apuntar = async h => (await caches.open(GUARDADO)).put(FICHA, new Response(JSON.stringify(h)));
  const faltan = (archivos, h) => archivos.filter(([r, , x]) => h[r] !== x);

  async function bajar(id, partes, progreso, solo) {
    const corte = bajando = {id, c: new AbortController()}, h = await hecho(), c = await caches.open(GUARDADO);
    const cola = faltan(id === 'general' ? partes.general : [...partes.general, ...partes[id]].filter(solo || (() => true)), h), total = cola.reduce((s, x) => s + x[1], 0);
    let van = 0, fallo = null;
    navigator.storage?.persist?.();
    await Promise.all([1, 2, 3, 4, 5, 6].map(async () => {
      for (let x; !fallo && (x = cola.shift());) {
        try {
          const r = await fetch(`${x[0]}?h=${x[2]}`, {signal: corte.c.signal});
          if (!r.ok) throw new Error('HTTP ' + r.status);
          await c.put(x[0], r);
          h[x[0]] = x[2];
          progreso((van += x[1]) / total);
        } catch (e) { fallo ||= e; corte.c.abort(); }
      }
    }));
    // Lo ya bajado se apunta aunque se corte, para seguir luego desde ahí.
    await apuntar(h).catch(e => { fallo ||= e; });
    bajando = null;
    if (fallo) throw fallo;
  }
  async function borrar(id, partes) {
    const h = await hecho(), c = await caches.open(GUARDADO);
    for (const [r] of partes[id]) { await c.delete(r); delete h[r]; }
    await apuntar(h);
  }

  // ---------- Actualizar la aplicación instalada. Solo cambia lo guardado de la página: notas, leídos y planes están en localStorage y no se tocan.
  const MIA = '3a1bbbca7e', BOTON = 'Actualizar la aplicación', pausa = ms => new Promise(ok => setTimeout(ok, ms));
  let estado = '', hayNueva = false, mirado = 0;
  const rotulo = () => estado || (hayNueva ? 'Hay una versión nueva: actualizar' : BOTON);
  const decir = t => { estado = t; document.querySelectorAll('.actualizar').forEach(b => { b.textContent = rotulo(); b.classList.toggle('fuerte', hayNueva); }); };
  // ?h= evita lo guardado y pregunta siempre al servidor.
  const pedir = async u => { const r = await fetch(`${u}?h=${Date.now()}`, {cache: 'no-store'}); if (!r.ok) throw new Error('HTTP ' + r.status); return r; };
  const ultima = async () => /app\.js\?v=(\w+)/.exec(await (await pedir('./')).text())?.[1] || MIA;
  async function cambiarCodigo() {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg?.update();
    const w = reg?.installing || reg?.waiting;
    if (w) await Promise.race([pausa(20000), new Promise(ok => { const ver = () => ['activated', 'redundant'].includes(w.state) && ok(); w.addEventListener('statechange', ver); ver(); })]);
  }
  async function actualizar() {
    if (estado) return;
    decir('Buscando la última versión…');
    try {
      const nueva = await ultima(), partes = JSON.parse(await new Response((await pedir('datos/sinred.gz')).body.pipeThrough(new DecompressionStream('gzip'))).text());
      while (bajando) { bajando.c.abort(); await pausa(50); }
      // Se pone al día solo lo que ya se había descargado.
      const h = await hecho(), grupos = ['general', ...Object.keys(TITULOS).filter(id => partes[id].some(x => h[x[0]]))];
      // Si el grupo estaba entero, entran también sus archivos nuevos. Si se paró a medias, no se baja el resto.
      const casi = id => partes[id].filter(x => h[x[0]]).length > .9 * partes[id].length || id === 'general';
      for (const [i, id] of grupos.entries()) await bajar(id, partes, p => decir(`Actualizando… ${Math.floor(100 * (i + p) / grupos.length)} %`), casi(id) ? null : x => h[x[0]] || partes.general.includes(x));
      if (nueva === MIA) { hayNueva = false; decir(''); return avisar('Ya tienes la última versión.'); }
      decir('Actualizando…');
      await cambiarCodigo();
      try { sessionStorage.setItem('actualizada', 1); } catch {}
      location.reload();
    } catch (e) {
      console.error(e);
      decir('');
      avisar(e.name === 'QuotaExceededError' ? 'No queda espacio en el dispositivo.' : navigator.onLine ? 'No se pudo actualizar. Inténtalo de nuevo.' : 'Para actualizar hace falta internet.');
    }
  }
  const botonActualizar = (clase = '') => el('button', {type: 'button', className: `actualizar ${clase}${hayNueva ? ' fuerte' : ''}`, textContent: rotulo(), onclick: actualizar});
  // Al volver a la aplicación, mira si hay algo nuevo, como mucho cada diez minutos.
  async function mirar() {
    if (!puede || !instalada() || document.hidden || hayNueva || Date.now() - mirado < 6e5) return;
    mirado = Date.now();
    try { if (await ultima() !== MIA) { hayNueva = true; decir(estado); } } catch {}
  }
  document.addEventListener('visibilitychange', mirar);
  addEventListener('load', () => {
    mirar();
    try { if (sessionStorage.getItem('actualizada')) { sessionStorage.removeItem('actualizada'); avisar('Ya tienes la última versión. Tus notas siguen aquí.'); } } catch {}
  });

  function instalar() {
    const caja = el('section', {className: 'instalar'}), pinta = () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const pasos = (t, ...x) => [el('h3', {textContent: t}), el('ol', {}, ...x.map(textContent => el('li', {textContent})))];
      const android = pasos('En Android, con Chrome', 'Abre el menú de los tres puntos, arriba a la derecha.', 'Toca «Añadir a pantalla de inicio» o «Instalar aplicación».', 'Confirma con «Instalar».');
      const iphone = [...pasos('En iPhone o iPad, con Safari', 'Toca el botón de compartir, el cuadrado con una flecha.', 'Baja y toca «Añadir a pantalla de inicio».', 'Confirma con «Añadir».'),
        el('p', {className: 'menor', textContent: 'En el iPhone, la aplicación empieza sin las notas que tengas en Safari. Para llevarlas, descarga una copia en Mis notas y añádela desde la aplicación.'})];
      caja.replaceChildren(el('h2', {textContent: 'Instalar'}), ...instalada() ? [el('p', {textContent: 'Ya la tienes instalada en este dispositivo. Al actualizar se pone al día también lo descargado. Tus notas, lo leído y tus planes no cambian.'}), botonActualizar()] : [
        el('p', {textContent: 'La página queda como una aplicación más, con su icono. Es gratis y no pasa por ninguna tienda.'}),
        ...invitacion ? [el('button', {type: 'button', className: 'fuerte', textContent: 'Instalar', onclick: async () => { const i = invitacion; invitacion = null; await i.prompt(); pinta(); }})]
          : ios ? iphone : [...android, ...iphone]]);
    };
    alCambiar = () => caja.isConnected && pinta();
    pinta();
    return caja;
  }

  async function descargas(caja) {
    const titulo = el('h2', {textContent: 'Leer sin internet'});
    if (!puede) return caja.replaceChildren(titulo, el('p', {textContent: 'Este navegador no permite guardar la página para leerla sin internet.'}));
    caja.replaceChildren(titulo, el('p', {textContent: 'Los capítulos que abres se guardan solos. Para tener más, descárgalos aquí, mejor con wifi. Los PDF no se incluyen.'}));
    let partes;
    try { partes = JSON.parse(await leer('sinred')); }
    catch (e) { console.error(e); return caja.append(el('p', {textContent: 'Para descargar hace falta internet.'})); }
    const lista = el('ul', {className: 'bajar'});
    const pinta = async () => {
      const h = await hecho(), suma = x => x.reduce((s, y) => s + y[1], 0);
      lista.replaceChildren(...Object.entries(TITULOS).map(([id, t]) => {
        const todo = [...partes.general, ...partes[id]], quedan = faltan(todo, h), tiene = partes[id].some(x => h[x[0]]);
        const estado = el('span', {textContent: !quedan.length ? `Descargado, ${mega(suma(todo))}` : tiene ? `Faltan ${mega(suma(quedan))}` : mega(suma(quedan))});
        const barra = el('progress', {max: 1, value: 0, hidden: true, ariaLabel: 'Descarga de ' + t});
        const boton = el('button', {type: 'button', textContent: quedan.length ? tiene ? 'Completar' : 'Descargar' : 'Quitar', ariaLabel: `${quedan.length ? 'Descargar' : 'Quitar'}: ${t}`});
        boton.onclick = async () => {
          if (bajando?.id === id) return bajando.c.abort();
          if (bajando?.id === 'general') bajando.c.abort();
          else if (bajando) return avisar('Espera a que termine la otra descarga.');
          if (!quedan.length) { await borrar(id, partes); return pinta(); }
          barra.hidden = false;
          boton.textContent = 'Parar';
          boton.ariaLabel = 'Parar la descarga de ' + t;
          try { await bajar(id, partes, p => { barra.value = p; estado.textContent = `${Math.floor(p * 100)} %`; }); avisar('Descargado. Ya se puede leer sin internet.'); }
          catch (e) {
            if (e.name !== 'AbortError') { console.error(e); avisar(e.name === 'QuotaExceededError' ? 'No queda espacio en el dispositivo.' : 'Se cortó la descarga. Toca «Completar» para seguir.'); }
          }
          pinta();
        };
        return el('li', {}, el('div', {}, el('b', {textContent: t}), estado, barra), boton);
      }));
    };
    if (bajando) bajando.c.abort();
    await pinta();
    caja.append(lista);
  }

  function ver() {
    document.title = 'Instalar y leer sin internet';
    vista.className = 'sinred';
    const caja = el('section');
    vista.replaceChildren(el('div', {className: 'ancho'}, el('h1', {textContent: 'En tu dispositivo'}), el('p', {className: 'entrada', textContent: 'Instala la página y descarga los estudios para leerlos sin conexión.'}), instalar(), caja));
    descargas(caja).catch(console.error);
  }
  // Para la portada: abre la instalación del navegador o, si no la ofrece, los pasos. No sale si ya está instalada.
  function boton() {
    if (puede && instalada()) return botonActualizar('en-portada');
    return el('a', {className: 'boton poner-app', href: '#instalar', textContent: 'Instalar como aplicación', hidden: instalada() || consta(), onclick: e => {
      if (!invitacion) return;
      e.preventDefault();
      const i = invitacion;
      invitacion = null;
      i.prompt();
    }});
  }
  const enMenu = () => puede && instalada() ? [botonActualizar()] : [];
  return {ver, boton, enMenu};
})();
