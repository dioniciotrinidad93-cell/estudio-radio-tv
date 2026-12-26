/* Funciones extra: películas, podcasts, países, comunidad, ecualizador y actualizaciones.
 * Se conecta con app.js a través del objeto "api" que recibe en iniciar(). */
(function () {
  'use strict';

  const C = window.EstudioCore;
  let A = null;
  const RAW_COMUNIDAD = 'https://raw.githubusercontent.com/mijhaelmijhael342-hue/estudio-radio-tv/main/comunidad.m3u';

  function el() { return A.el.apply(null, arguments); }
  function btn() { return A.btn.apply(null, arguments); }
  function decir(t, o) { A.decir(t, o); }
  function txt(sec, t, clase) { sec.append(el('p', { class: clase || '', texto: t })); }
  function caja(id, etiqueta, valor, tipo) {
    return [el('label', { for: id, texto: etiqueta }), el('input', { type: tipo || 'search', id: id, value: valor || '', autocomplete: 'off' })];
  }
  function sinConexion() {
    if (A.hayInternet()) return false;
    decir('Sin conexión a internet', { tipo: 'sinconexion', largo: true });
    return true;
  }

  /* ---------- películas ---------- */
  function peliculas() {
    A.abrirPanel('peliculas', 'Películas', function (sec) {
      txt(sec, 'Canales de películas las 24 horas y películas completas de uso libre. Todo gratis.', 'suave');
      sec.append(
        btn('Canales de películas las 24 horas', function () { A.mostrarTV('cat_movies', 'películas las 24 horas'); }, 'principal'),
        btn('Películas gratis, Archivo de Internet', function () { archivo(C.ARCHIVO_CATEGORIAS[0]); }, 'principal'),
        btn('Más del Archivo de Internet: cine mudo, terror, dibujos y más', archivoMenu),
        btn('Continuar donde te quedaste', continuar),
        btn('Pluto TV, sitio oficial, gratis con anuncios', pluto));
      txt(sec, 'El Archivo de Internet reúne contenido que sus usuarios suben, en gran parte de dominio público. Si ves algo que no debería estar, puedes reportarlo allí.', 'suave');
    });
  }
  function archivoMenu() {
    A.abrirPanel('archivomenu', 'Archivo de Internet', function (sec) {
      C.ARCHIVO_CATEGORIAS.forEach(function (cat) { sec.append(btn(cat[0], function () { archivo(cat); })); });
    });
  }
  function archivo(cat) {
    A.abrirPanel('archivo', cat[0], function (sec) {
      const caja1 = caja('aq', 'Título o tema, opcional', '');
      const esp = el('input', { type: 'checkbox', id: 'aesp', checked: true });
      const res = el('div', { id: 'resultados' });
      sec.append(caja1[0], caja1[1], el('label', { class: 'check', for: 'aesp' }, esp, el('span', { texto: 'Solo en español' })),
        btn('Buscar', buscar, 'principal'), res);
      async function buscar() {
        if (sinConexion()) return;
        decir('Buscando', { hablar: false });
        res.textContent = '';
        try {
          const q = C.archivoQuery(cat, caja1[1].value, esp.checked);
          const json = JSON.parse(await A.httpGet(C.archivoUrl(q, 1), 30000));
          const items = C.parseArchivo(json, cat[2]);
          if (!items.length) { res.append(el('p', { texto: 'No encontré resultados. Quita Solo en español o cambia la palabra.' })); return; }
          res.append(el('p', { class: 'suave', texto: items.length + ' resultados, los más vistos primero.' }));
          items.forEach(function (it) { res.append(A.botonCanal(it, function () { reproducirArchivo(it); })); });
        } catch (e) { decir('No se pudo buscar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
      }
      buscar();
    });
  }
  async function reproducirArchivo(it) {
    if (sinConexion()) return;
    decir('Preparando ' + it.nombre, { hablar: false });
    try {
      const meta = JSON.parse(await A.httpGet('https://archive.org/metadata/' + encodeURIComponent(it.id), 30000));
      const archivos = C.archivosDe(meta, it.id, it.kind);
      if (!archivos.length) { decir('No encontré un archivo que se pueda reproducir', { tipo: 'salto', largo: true }); return; }
      const lista = archivos.map(function (a) {
        return {
          tipo: it.kind === 'audio' ? 'audio' : 'pelicula', vod: true,
          nombre: archivos.length > 1 ? it.nombre + ', ' + a.nombre : it.nombre, url: a.url,
          grupo: it.detalle, clave: 'ia:' + it.id + ':' + a.nombre, fuente: 'Archivo de Internet',
        };
      });
      if (lista.length === 1) A.ctrl.elegir(lista, 0);
      else A.abrirLista(it.nombre + ', partes', lista, { probar: false });
    } catch (e) { decir('No se pudo preparar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
  }

  /* ---------- podcasts ---------- */
  function podcasts() {
    A.abrirPanel('podcasts', 'Podcasts', function (sec) {
      const c = caja('pq', 'Buscar un podcast', '');
      const res = el('div', { id: 'pod-res' });
      sec.append(c[0], c[1], btn('Buscar', function () { buscar(c[1].value); }, 'principal'));
      txt(sec, 'Ideas para buscar:', 'suave');
      ['noticias', 'historia', 'ciencia', 'salud', 'comedia', 'música', 'deportes', 'cuentos'].forEach(function (t) {
        sec.append(btn(t, function () { c[1].value = t; buscar(t); }));
      });
      sec.append(res);
      async function buscar(t) {
        t = String(t || '').trim();
        if (!t) { decir('Escribe qué quieres buscar'); return; }
        if (sinConexion()) return;
        decir('Buscando podcasts', { hablar: false });
        res.textContent = '';
        try {
          const json = JSON.parse(await A.httpGet(C.itunesUrl(t, A.paisActual().cod), 30000));
          const shows = C.parseITunes(json);
          if (!shows.length) { res.append(el('p', { texto: 'No encontré podcasts con esa palabra.' })); return; }
          shows.forEach(function (s) { res.append(A.botonCanal(s, function () { episodios(s); })); });
        } catch (e) { decir('No se pudo buscar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
      }
    });
  }
  async function episodios(show) {
    if (sinConexion()) return;
    decir('Cargando episodios de ' + show.nombre, { hablar: false });
    try {
      const lista = C.parseRSS(await A.httpGet(show.feed, 40000)).slice(0, 80);
      if (!lista.length) { decir('Ese podcast no tiene episodios disponibles', { tipo: 'salto' }); return; }
      lista.forEach(function (e) { e.grupo = show.nombre; e.logo = show.logo; });
      A.abrirLista(show.nombre, lista, { probar: false });
    } catch (e) { decir('No se pudo cargar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
  }

  /* ---------- continuar donde te quedaste ---------- */
  function continuar() {
    const l = A.continuar();
    if (!l.length) { decir('Todavía no hay nada para continuar'); return; }
    A.abrirPanel('continuar', 'Continuar donde te quedaste', function (sec) {
      l.forEach(function (it, i) {
        const min = Math.floor((it.pos || 0) / 60);
        const e = Object.assign({}, it, { detalle: 'minuto ' + min });
        sec.append(A.botonCanal(e, function () { A.ctrl.elegir(l, i); }));
      });
    });
  }

  /* ---------- países con barra de búsqueda ---------- */
  function paises() {
    A.abrirPanel('paises', 'Buscar por país', function (sec) {
      const c = caja('pp', 'Escribe el país', '');
      const lista = C.listaPaises();
      const res = el('div');
      sec.append(c[0], c[1], res);
      function pintar() {
        res.textContent = '';
        const r = C.buscarPaises(lista, c[1].value);
        if (!r.length) { res.append(el('p', { texto: 'No encontré ese país.' })); return; }
        r.slice(0, 80).forEach(function (p) {
          res.append(btn(p.nombre + ', ' + p.cod, function () { menuPais(p); }, '', { 'aria-label': p.nombre }));
        });
        if (r.length > 80) res.append(el('p', { class: 'suave', texto: 'Hay más países. Escribe más letras para acotar.' }));
      }
      c[1].addEventListener('input', pintar);
      pintar();
    });
  }
  function menuPais(p) {
    A.abrirPanel('pais', p.nombre, function (sec) {
      sec.append(
        btn('Radios de ' + p.nombre, function () { A.mostrarRadios(p.cod, p.nombre); }, 'principal'),
        btn('Televisión de ' + p.nombre, function () { A.mostrarTV(p.cod.toLowerCase(), p.nombre); }, 'principal'),
        btn('Usar ' + p.nombre + ' como mi país', function () {
          A.ajustes.cod = p.cod;
          A.guardarAjustes();
          A.pintarInicio();
          decir('Tu país ahora es ' + p.nombre, { tipo: 'listo' });
        }));
    });
  }

  /* ---------- lista de la comunidad ---------- */
  async function cargarComunidad() {
    const txt1 = await A.httpGet(RAW_COMUNIDAD + '?t=' + Date.now(), 30000);
    return C.marcarAlternativas(C.parseM3U(txt1, 'Comunidad', { detectarRadio: true }));
  }
  async function comunidad() {
    if (sinConexion()) return;
    decir('Cargando la lista de la comunidad', { hablar: false });
    try {
      const items = await cargarComunidad();
      if (!items.length) {
        decir('La lista de la comunidad todavía está vacía. Se llena desde GitHub con el archivo comunidad.m3u', { largo: true });
        return;
      }
      A.abrirLista('Lista de la comunidad', items, { recargar: cargarComunidad });
    } catch (e) { decir('No se pudo cargar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
  }

  /* ---------- Pluto TV ---------- */
  function pluto() {
    A.abrirPanel('pluto', 'Pluto TV', function (sec) {
      txt(sec, 'Pluto TV es un servicio oficial, gratis y con anuncios, que no pide registro. Se abre en su propio sitio o aplicación, así sus anuncios y condiciones se respetan.', 'suave');
      sec.append(
        btn('Abrir el sitio oficial de Pluto TV', function () { A.nat('openExternal', 'https://pluto.tv', ''); }, 'principal'),
        btn('Instalar o abrir la app oficial de Pluto TV', function () { A.nat('openExternal', 'market://details?id=tv.pluto.android', ''); }));
    });
  }

  /* ---------- cambiar de señal ---------- */
  function cambiarSenal() {
    const s = A.ctrl.estado();
    const it = s.item;
    if (!it || !it.clave) { decir('Este canal no tiene otra señal'); return; }
    const n = s.lista.length;
    for (let k = 1; k < n; k++) {
      const j = (s.idx + k) % n;
      if (s.lista[j].clave === it.clave) { decir('Probando otra señal de este canal', { hablar: false }); A.ctrl.elegir(s.lista, j); return; }
    }
    decir('Este canal no tiene otra señal');
  }

  /* ---------- actualizaciones ---------- */
  function actualizarListas() {
    A.limpiarCache();
    decir('Listas actualizadas. Se descargan de nuevo la próxima vez que las abras', { tipo: 'listo', largo: true });
  }
  async function actualizarApp() {
    if (sinConexion()) return;
    decir('Buscando una versión nueva', { hablar: false });
    try {
      const r = C.parseRelease(JSON.parse(await A.httpGet('https://api.github.com/repos/' + A.REPO + '/releases/latest', 30000)));
      if (!r.version) throw new Error('Todavía no hay versiones publicadas');
      if (C.compararVersiones(r.version, A.VERSION) <= 0) {
        decir('Ya tienes la última versión, la ' + A.VERSION, { tipo: 'listo', largo: true });
        return;
      }
      A.abrirPanel('actualizar', 'Hay una versión nueva', function (sec) {
        txt(sec, 'Versión nueva: ' + r.version + '. Tú tienes la ' + A.VERSION + '.');
        if (r.notas) txt(sec, r.notas, 'suave');
        if (r.url) {
          sec.append(btn('Descargar e instalar', function () {
            A.nat('descargarApk', r.url);
            decir('Descargando. Cuando termine, Android te pedirá instalar', { tipo: 'listo', largo: true });
          }, 'principal'));
        }
        sec.append(btn('Ver novedades en GitHub', function () { A.nat('openExternal', r.pagina || ('https://github.com/' + A.REPO + '/releases'), ''); }));
      });
    } catch (e) { decir('No se pudo buscar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
  }

  /* ---------- ecualizador ---------- */
  let infoCache = null;
  function eqInfo() {
    if (!infoCache) {
      try { infoCache = JSON.parse(A.nat('eqInfo') || '{}'); } catch (e) { infoCache = {}; }
    }
    return infoCache;
  }
  function eqEstado() {
    const e = A.ajustes.eq || (A.ajustes.eq = { on: false, preset: 'normal', niveles: null, bass: 0, loud: 0 });
    return e;
  }
  function nivelesActuales() {
    const e = eqEstado(), info = eqInfo();
    if (!info.ok) return [];
    if (e.preset === 'custom' && e.niveles && e.niveles.length === info.bandas.length) return e.niveles;
    return C.nivelesEq(e.preset, info.bandas, info.min, info.max);
  }
  function eqEnviar() {
    const e = eqEstado(), info = eqInfo();
    if (!info.ok) return;
    A.nat('eqConfig', JSON.stringify({ on: !!e.on, niveles: nivelesActuales(), loud: e.loud || 0, bass: e.bass || 0 }));
  }
  function textoDb(mb) {
    const v = Math.round(mb / 10) / 10;
    return (v > 0 ? 'más ' : v < 0 ? 'menos ' : '') + Math.abs(v) + ' decibeles';
  }
  function etiquetaFrecuencia(f) {
    return f >= 1000 ? (Math.round(f / 100) / 10) + ' kilohercios' : Math.round(f) + ' hercios';
  }
  function ecualizador() {
    A.abrirPanel('eq', 'Ecualizador', function (sec) {
      const info = eqInfo();
      if (!A.nativo || !info.ok) {
        txt(sec, 'El ecualizador solo funciona en la app de Android, y tu teléfono debe permitirlo.');
        return;
      }
      const e = eqEstado();
      txt(sec, 'Ajusta el sonido a tu gusto. Funciona en radios, podcasts y audios, y en la televisión cuando el video está oculto. Con el video visible no se puede.', 'suave');
      const on = el('input', { type: 'checkbox', id: 'eq-on', checked: !!e.on });
      on.addEventListener('change', function () { e.on = on.checked; A.guardarAjustes(); eqEnviar(); decir('Ecualizador ' + (e.on ? 'activado' : 'apagado'), { hablar: false }); });
      sec.append(el('label', { class: 'check', for: 'eq-on' }, on, el('span', { texto: 'Activar el ecualizador' })));

      const barras = [];
      function pintarBarras() {
        const n = nivelesActuales();
        barras.forEach(function (b, i) { b.value = String(n[i]); b.setAttribute('aria-valuetext', textoDb(n[i])); });
      }
      sec.append(el('h3', { texto: 'Estilos listos' }));
      C.EQ_PRESETS.forEach(function (p) {
        sec.append(btn(p[1], function () {
          e.preset = p[0]; e.niveles = null; e.on = true; on.checked = true;
          A.guardarAjustes(); pintarBarras(); eqEnviar();
          decir(p[1], { hablar: false });
        }));
      });
      sec.append(el('h3', { texto: 'Ajuste fino por bandas' }));
      info.bandas.forEach(function (f, i) {
        const id = 'eq-b' + i;
        const r = el('input', { type: 'range', id: id, min: String(info.min), max: String(info.max), step: '100' });
        r.addEventListener('input', function () {
          const n = nivelesActuales().slice();
          n[i] = parseInt(r.value, 10);
          e.preset = 'custom'; e.niveles = n; e.on = true; on.checked = true;
          r.setAttribute('aria-valuetext', textoDb(n[i]));
          A.guardarAjustes(); eqEnviar();
        });
        barras.push(r);
        sec.append(el('label', { for: id, texto: etiquetaFrecuencia(f) }), r);
      });
      const bajo = el('input', { type: 'range', id: 'eq-bajo', min: '0', max: '1000', step: '100', value: String(e.bass || 0) });
      bajo.addEventListener('input', function () { e.bass = parseInt(bajo.value, 10); e.on = true; on.checked = true; A.guardarAjustes(); eqEnviar(); });
      const vol = el('input', { type: 'range', id: 'eq-vol', min: '0', max: '1500', step: '100', value: String(e.loud || 0) });
      vol.addEventListener('input', function () { e.loud = parseInt(vol.value, 10); e.on = true; on.checked = true; A.guardarAjustes(); eqEnviar(); });
      sec.append(el('label', { for: 'eq-bajo', texto: 'Refuerzo de graves' }), bajo,
        el('label', { for: 'eq-vol', texto: 'Refuerzo de volumen, para emisoras que suenan bajito' }), vol,
        btn('Volver a lo normal', function () {
          e.on = false; e.preset = 'normal'; e.niveles = null; e.bass = 0; e.loud = 0;
          on.checked = false; bajo.value = '0'; vol.value = '0';
          A.guardarAjustes(); pintarBarras(); eqEnviar();
          decir('Ecualizador restablecido', { tipo: 'listo' });
        }, 'peligro'));
      pintarBarras();
    });
  }


  /* ---------- fútbol de hoy y dónde verlo ---------- */
  function abrirTienda(busqueda) {
    A.nat('openExternal', 'market://search?q=' + encodeURIComponent(busqueda) + '&c=apps', '');
  }
  function dondeVerlo() {
    A.abrirPanel('dondever', 'Dónde ver el fútbol', function (sec) {
      txt(sec, 'Cada servicio decide qué partidos transmite en cada país. Esta app no retransmite partidos de servicios de pago: te lleva a las fuentes oficiales.', 'suave');
      sec.append(
        btn('Canales de deportes gratis, en esta app', function () { A.mostrarTV('sports', 'deportes y fútbol'); }, 'principal'),
        btn('Pluto TV, gratis con anuncios', pluto),
        btn('Zapping, servicio oficial con suscripción y prueba gratis', function () { abrirTienda('Zapping TV'); }),
        btn('LigaFUTVE App, la liga de Venezuela', function () { abrirTienda('LigaFUTVE'); }),
        btn('ESPN y Disney+', function () { abrirTienda('Disney+'); }));
    });
  }
  async function futbol() {
    if (sinConexion()) return;
    decir('Buscando los partidos de hoy', { hablar: false });
    let partidos;
    try {
      partidos = C.parseEventosDia(JSON.parse(await A.httpGet(C.urlPartidos(C.fechaLocalISO()), 30000)));
    } catch (e) { decir('No se pudo cargar: ' + (e && e.message), { tipo: 'salto', largo: true }); return; }
    A.abrirPanel('futbol', 'Fútbol de hoy', function (sec) {
      sec.append(btn('Dónde ver el fútbol', dondeVerlo, 'principal'));
      if (!partidos.length) { txt(sec, 'No encontré partidos para hoy en la base de datos.'); return; }
      sec.append(btn('Leer los primeros partidos en voz alta', function () {
        A.nat('speak', partidos.slice(0, 8).map(C.textoPartido).join('. '));
      }));
      const f = caja('lig', 'Filtrar por equipo o liga', '');
      const lista = el('div');
      sec.append(f[0], f[1], lista);
      txt(sec, 'Datos de TheSportsDB. Pueden estar incompletos o con retraso. Las horas son de tu teléfono.', 'suave');
      function pintar() {
        const q = C.normalizar(f[1].value);
        lista.textContent = '';
        let n = 0;
        partidos.forEach(function (p) {
          const t = C.textoPartido(p);
          if (q && C.normalizar(t).indexOf(q) < 0) return;
          n++;
          if (n <= 120) lista.append(btn(t, dondeVerlo));
        });
        if (!n) lista.append(el('p', { texto: 'Sin resultados con ese filtro.' }));
      }
      f[1].addEventListener('input', pintar);
      pintar();
    });
  }

  /* ---------- mis emisoras ---------- */
  function misLista() { return A.leer('misEmisoras', []); }
  function guardarMis(l) { A.guardar('misEmisoras', l); }
  function misEmisoras() {
    A.abrirPanel('mis', 'Mis emisoras', function (sec) {
      txt(sec, 'Agrega una radio o canal que no aparezca, con su nombre y el enlace de su transmisión. Después puedes enviarla al grupo de WhatsApp para que la sumen a la lista de la comunidad.', 'suave');
      const n = caja('mn', 'Nombre de la emisora', '', 'text');
      const u = caja('mu', 'Enlace de la transmisión, que empiece con http', '', 'url');
      const tipo = el('select', { id: 'mt' }, el('option', { value: 'radio', texto: 'Es una radio' }), el('option', { value: 'tv', texto: 'Es un canal de televisión' }));
      sec.append(n[0], n[1], u[0], u[1], el('label', { for: 'mt', texto: 'Tipo' }), tipo,
        btn('Guardar la emisora', function () {
          const nombre = C.limpiar(n[1].value), url = C.limpiar(u[1].value);
          if (!nombre) { decir('Escribe el nombre de la emisora'); return; }
          if (!C.urlValida(url)) { decir('El enlace no es válido. Debe empezar con http o https', { tipo: 'salto', largo: true }); return; }
          const l = misLista();
          l.push({ tipo: tipo.value, nombre: nombre, url: url, grupo: tipo.value === 'tv' ? 'TV' : 'Radio', fuente: 'Mis emisoras' });
          guardarMis(l);
          decir('Emisora guardada', { tipo: 'listo' });
          A.nat('share', C.emisoraM3U(nombre, url, tipo.value));
        }, 'principal'));
      txt(sec, 'Al guardar se abre el menú de compartir. Elige WhatsApp y el grupo para enviarla a la comunidad, o ciérralo si no quieres.', 'suave');
      sec.append(btn('Ver mis emisoras', verMisEmisoras),
        btn('Compartir todas mis emisoras', function () {
          const l = misLista();
          if (!l.length) { decir('Todavía no tienes emisoras propias'); return; }
          A.nat('share', '#EXTM3U\n' + l.map(function (e) { return C.emisoraM3U(e.nombre, e.url, e.tipo); }).join('\n'));
        }));
    });
  }
  function verMisEmisoras() {
    const l = misLista();
    if (!l.length) { decir('Todavía no tienes emisoras propias'); return; }
    A.abrirLista('Mis emisoras', l, { probar: false, quitar: function (i) { l.splice(i, 1); guardarMis(l); A.cerrarPanel(); if (l.length) verMisEmisoras(); decir('Quitada'); } });
  }

  /* ---------- buscar por voz ---------- */
  async function buscarEmisoraPorNombre(q, reproducir) {
    if (sinConexion()) return;
    decir('Buscando ' + q, { hablar: false });
    for (let i = 0; i < C.SERVIDORES_RADIO.length; i++) {
      try {
        const r = await A.httpGet(C.SERVIDORES_RADIO[i] + '/json/stations/byname/' + encodeURIComponent(q) +
          '?hidebroken=true&order=clickcount&reverse=true&limit=100', 30000);
        const items = C.parseRadios(JSON.parse(r));
        if (!items.length) { decir('No encontré radios llamadas ' + q, { forzarVoz: true, largo: true }); return; }
        if (reproducir) { A.ctrl.elegir(items, 0); return; }
        decir('Encontré ' + items.length + ' radios', { forzarVoz: true });
        A.abrirLista('Resultados de ' + q, items);
        return;
      } catch (e) { /* prueba con el siguiente servidor */ }
    }
    decir('No se pudo buscar ahora', { tipo: 'salto', largo: true });
  }
  window.__voz = function (texto) {
    const t = C.limpiar(texto);
    if (!t) { decir('No te escuché. Inténtalo de nuevo', { forzarVoz: true }); return; }
    const reproducir = /^(pon|poner|ponme|reproduce|escuchar|quiero escuchar)\b/i.test(t);
    const q = t.replace(/^(pon|poner|ponme|reproduce|busca|buscar|escuchar|quiero escuchar)\s+/i, '').replace(/^(la\s+|el\s+)?(radio|emisora|canal)\s+/i, '').trim();
    decir('Entendí: ' + t, { forzarVoz: true });
    buscarEmisoraPorNombre(q || t, reproducir);
  };
  function voz() {
    if (!A.nativo || !A.nativo.voice) { decir('La búsqueda por voz solo está en la app de Android'); return; }
    decir('Habla después del tono. Di, por ejemplo, pon Radio Caracas', { hablar: false });
    A.nat('voice');
  }

  /* ---------- invitar a un amigo ---------- */
  function invitar() {
    const t = 'Te recomiendo Estudio Radio y TV, gratis: radios y televisión de todo el mundo, ecualizador, películas, podcasts y fútbol. ' +
      'Funciona con lector de pantalla y para quien ve. Descárgala aquí: https://github.com/' + A.REPO + '/releases/latest ' +
      'Comunidad de WhatsApp: ' + A.COMUNIDAD;
    A.nat('share', t);
  }

  /* ---------- recorrido guiado ---------- */
  function recorrido() {
    let paso = 0;
    A.abrirPanel('recorrido', 'Recorrido guiado', function (sec) {
      const info = el('p', { class: 'suave' });
      const texto = el('h3', { class: 'grande', 'aria-live': 'polite' });
      function mostrar(leer) {
        info.textContent = 'Paso ' + (paso + 1) + ' de ' + C.PASOS_RECORRIDO.length;
        texto.textContent = C.PASOS_RECORRIDO[paso];
        if (leer) A.nat('speak', C.PASOS_RECORRIDO[paso]);
      }
      sec.append(info, texto,
        btn('Siguiente paso', function () {
          if (paso < C.PASOS_RECORRIDO.length - 1) { paso++; mostrar(true); } else { decir('Terminaste el recorrido', { tipo: 'listo' }); A.cerrarPanel(); }
        }, 'principal'),
        btn('Paso anterior', function () { if (paso > 0) { paso--; mostrar(true); } }),
        btn('Escuchar este paso otra vez', function () { A.nat('speak', C.PASOS_RECORRIDO[paso]); }),
        btn('Salir del recorrido', function () { A.nat('speakStop'); A.cerrarPanel(); }, 'peligro'));
      mostrar(true);
    });
  }

  /* ---------- resumen de escucha ---------- */
  function resumen() {
    const st = A.leer('stats', {});
    const r = C.resumenStats(st, C.fechaLocalISO());
    A.abrirPanel('resumen', 'Mi resumen de escucha', function (sec) {
      if (!r.total) { txt(sec, 'Todavía no hay datos. Escucha algo unos minutos y vuelve.'); return; }
      C.textoResumen(r).split('\n').forEach(function (l, i) { sec.append(i === 0 ? el('h3', { texto: l }) : el('p', { texto: l })); });
      sec.append(btn('Compartir mi resumen', function () { A.nat('share', C.textoResumen(r)); }, 'principal'));
    });
  }
  function ticEscucha() {
    const s = A.ctrl.estado();
    if (!s.sonando || !s.item) return;
    const st = A.leer('stats', {});
    C.acumularTiempo(st, s.item.clave || s.item.url, s.item.nombre, 0.5, C.fechaLocalISO());
    A.guardar('stats', st);
  }

  function instalar() {
    setInterval(ticEscucha, 30000);
  }

  window.EstudioExtras = {
    iniciar: function (api) { A = api; instalar(); },
    peliculas: peliculas, archivo: archivoMenu, podcasts: podcasts, continuar: continuar, paises: paises,
    comunidad: comunidad, pluto: pluto, cambiarSenal: cambiarSenal, actualizarListas: actualizarListas, actualizarApp: actualizarApp,
    ecualizador: ecualizador, eqEnviar: eqEnviar,
    futbol: futbol, dondeVerlo: dondeVerlo, misEmisoras: misEmisoras, voz: voz, invitar: invitar, recorrido: recorrido, resumen: resumen,
  };
})();
