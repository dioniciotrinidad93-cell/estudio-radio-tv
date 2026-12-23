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

  function instalar() {
    /* nada que enganchar por ahora: las funciones se llaman desde los botones */
  }

  window.EstudioExtras = {
    iniciar: function (api) { A = api; instalar(); },
    peliculas: peliculas, archivo: archivoMenu, podcasts: podcasts, continuar: continuar, paises: paises,
    comunidad: comunidad, pluto: pluto, cambiarSenal: cambiarSenal, actualizarListas: actualizarListas, actualizarApp: actualizarApp,
    ecualizador: ecualizador, eqEnviar: eqEnviar,
  };
})();
