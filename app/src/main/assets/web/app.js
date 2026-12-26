/* Pantalla y funciones de la app. La lógica de reintentos está en core.js */
(function () {
  'use strict';

  const C = window.EstudioCore;
  const nativo = window.Android || null;
  const VERSION = '1.3';
  const REPO = 'mijhaelmijhael342-hue/estudio-radio-tv';
  const COMUNIDAD = 'https://chat.whatsapp.com/K7jF65B2XQjDAemtvxmaxk';

  // ---------- utilidades ----------
  const $ = function (sel, raiz) { return (raiz || document).querySelector(sel); };

  function el(tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') e.className = v;
        else if (k === 'texto') e.textContent = v;
        else if (k.indexOf('on') === 0) e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v === true ? '' : v);
      });
    }
    for (let i = 2; i < arguments.length; i++) {
      const h = arguments[i];
      if (h === null || h === undefined || h === false) continue;
      if (Array.isArray(h)) h.forEach(function (x) { if (x) e.append(x.nodeType ? x : document.createTextNode(String(x))); });
      else e.append(h.nodeType ? h : document.createTextNode(String(h)));
    }
    return e;
  }

  function leer(k, def) {
    try { const v = localStorage.getItem('estudio.' + k); return v === null ? def : JSON.parse(v); } catch (e) { return def; }
  }
  function guardar(k, v) {
    try { localStorage.setItem('estudio.' + k, JSON.stringify(v)); } catch (e) { /* sin espacio */ }
  }

  const ajustes = Object.assign({ pais: 0, cod: '', fuente: 'auto', reint: 3, locutor: false, vibrar: false, simple: false, tema: 'auto', zoom: 1, video: true,
    eq: { on: false, preset: 'normal', niveles: null, bass: 0, loud: 0 } }, leer('ajustes', {}));
  if (!ajustes.cod) ajustes.cod = C.PAISES[Math.max(0, Math.min(ajustes.pais, C.PAISES.length - 1))][1];
  function paisActual() { return { cod: ajustes.cod, nombre: C.nombrePais(ajustes.cod, 'es') }; }
  function guardarAjustes() { guardar('ajustes', ajustes); }
  function aplicarAjustes() {
    document.body.setAttribute('data-tema', ajustes.tema);
    document.documentElement.style.setProperty('--zoom', String(ajustes.zoom));
  }

  // ---------- puente con Android ----------
  const pend = {};
  let seq = 0;
  window.__nativo = function (id, ok, payload) {
    const p = pend[id];
    if (!p) return;
    delete pend[id];
    if (ok) p.res(payload); else p.rej(new Error(payload));
  };
  function llamar(metodo) {
    const args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (res, rej) {
      const id = String(++seq);
      pend[id] = { res: res, rej: rej };
      try { nativo[metodo].apply(nativo, [id].concat(args)); } catch (e) { delete pend[id]; rej(e); }
    });
  }
  function hayInternet() {
    try { if (nativo && nativo.hasInternet) return !!nativo.hasInternet(); } catch (e) { /* nada */ }
    return navigator.onLine !== false;
  }
  function httpGet(url, ms) {
    if (nativo && nativo.httpGet) return llamar('httpGet', url, ms || 45000);
    return fetch(url).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); });
  }
  function nat(metodo) {
    const args = Array.prototype.slice.call(arguments, 1);
    try { if (nativo && nativo[metodo]) return nativo[metodo].apply(nativo, args); } catch (e) { /* nada */ }
    return undefined;
  }

  // ---------- sonidos cortos ----------
  let ac = null;
  function ctxAudio() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function pitido(notas, vol) {
    const a = ctxAudio();
    if (!a) return;
    let t = a.currentTime;
    notas.forEach(function (n) {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'sine';
      o.frequency.value = n[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n[1]);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + n[1] + 0.05);
      t += n[1] * 0.8;
    });
  }
  function estatica() {
    const a = ctxAudio();
    if (!a) return;
    const dur = 0.6;
    const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
    const d = buf.getChannelData(0);
    let y = 0;
    for (let i = 0; i < d.length; i++) { y += 0.5 * ((Math.random() * 2 - 1) - y); d[i] = y * (1 - i / d.length); }
    const s = a.createBufferSource();
    const g = a.createGain();
    s.buffer = buf; g.gain.value = 0.1;
    s.connect(g); g.connect(a.destination);
    s.start();
  }
  function sonidoDe(tipo) {
    if (tipo === 'sinconexion' || tipo === 'salto' || tipo === 'todosfallan') pitido([[440, 0.25], [330, 0.35]]);
    else if (tipo === 'reintento') pitido([[660, 0.15]], 0.08);
    else if (tipo === 'recuperada' || tipo === 'listo') pitido([[523, 0.12], [784, 0.2]], 0.08);
  }

  function vibrarPor(tipo) {
    if (!ajustes.vibrar) return;
    let ms = 0;
    if (tipo === 'listo' || tipo === 'recuperada') ms = 120;
    else if (tipo === 'reintento') ms = 200;
    else if (tipo === 'salto' || tipo === 'todosfallan' || tipo === 'sinconexion') ms = 450;
    if (!ms) return;
    if (nativo && nativo.vibrate) nat('vibrate', ms);
    else if (navigator.vibrate) navigator.vibrate(ms);
  }

  // ---------- avisos, para la vista y para lectores de pantalla ----------
  let tAviso = null;
  function decir(texto, op) {
    op = op || {};
    const caja = $('#aviso');
    caja.textContent = texto;
    caja.className = 'aviso ver ' + (op.tipo || '');
    clearTimeout(tAviso);
    tAviso = setTimeout(function () { caja.className = 'aviso'; }, op.largo ? 7000 : 3500);
    const vivo = $('#vivo');
    vivo.textContent = '';
    setTimeout(function () { vivo.textContent = texto; }, 60);
    if ((ajustes.locutor && op.hablar !== false) || op.forzarVoz) nat('speak', texto);
    sonidoDe(op.tipo);
    vibrarPor(op.tipo);
  }

  // ---------- reproducción ----------
  const audioEl = $('#audio'), videoEl = $('#video'), escena = $('#escena');
  let ctrl = null;
  let usandoNativo = false;
  let videoHtml = false;
  let eventoNativo = null;
  let continuar = leer('continuar', []);
  let tasaVod = 1;
  window.__audioEvento = function (tipo, dato) { if (eventoNativo) eventoNativo(tipo, dato); };

  function limpiarMedio(m) { try { m.pause(); m.removeAttribute('src'); m.load(); } catch (e) { /* nada */ } }
  function detenerMedios() { limpiarMedio(audioEl); limpiarMedio(videoEl); }
  function htmlMedio() { return videoHtml ? videoEl : audioEl; }
  function esVideo(item) { return item.tipo === 'tv' || item.tipo === 'pelicula'; }

  /* Un solo control para el audio nativo de Android y para los elementos de la página */
  const medio = {
    pausar: function () { if (usandoNativo) nat('audioPause'); else { try { htmlMedio().pause(); } catch (e) { /* nada */ } } },
    seguir: function () {
      if (usandoNativo) nat('audioResume');
      else { try { const p = htmlMedio().play(); if (p && p.catch) p.catch(function () { /* nada */ }); } catch (e) { /* nada */ } }
    },
    pos: function () { if (usandoNativo) return (Number(nat('audioPos')) || 0) / 1000; return htmlMedio().currentTime || 0; },
    dur: function () {
      if (usandoNativo) return (Number(nat('audioDur')) || 0) / 1000;
      const d = htmlMedio().duration;
      return isFinite(d) ? d : 0;
    },
    buscar: function (seg) {
      seg = Math.max(0, seg);
      if (usandoNativo) nat('audioSeek', Math.floor(seg * 1000));
      else { try { htmlMedio().currentTime = seg; } catch (e) { /* nada */ } }
    },
    tasa: function (x) { if (usandoNativo) nat('audioRate', x); else { try { htmlMedio().playbackRate = x; } catch (e) { /* nada */ } } },
    volumen: function (v) { if (usandoNativo) nat('audioVolume', v); else { try { htmlMedio().volume = v; } catch (e) { /* nada */ } } },
  };

  function posGuardada(it) {
    if (!it || !it.clave) return 0;
    for (let i = 0; i < continuar.length; i++) if (continuar[i].clave === it.clave) return continuar[i].pos || 0;
    return 0;
  }

  /* Audio por el reproductor de Android: permite ecualizador y sigue sonando con la pantalla apagada */
  function motorNativo(item, h) {
    let listo = false, tBuf = null, activo = true;
    function evento(tipo, dato) {
      if (!activo) return;
      if (tipo === 'listo') {
        if (tBuf) { clearTimeout(tBuf); tBuf = null; }
        if (!listo) { listo = true; h.onListo(); }
      } else if (tipo === 'buffer') {
        if (listo && !tBuf) tBuf = setTimeout(function () { if (activo) h.onFallo('sin datos'); }, 15000);
      } else if (tipo === 'continua') {
        if (tBuf) { clearTimeout(tBuf); tBuf = null; }
      } else if (tipo === 'error') {
        h.onFallo('error ' + dato);
      } else if (tipo === 'fin') {
        if (item.vod) h.onFin(); else h.onFallo('terminó');
      }
    }
    eventoNativo = evento;
    detenerMedios();
    const X = window.EstudioExtras;
    if (X && X.eqEnviar) { try { X.eqEnviar(); } catch (e) { /* nada */ } }
    const pos = item.vod ? posGuardada(item) : 0;
    nat('audioPlay', item.url, pos > 5 ? Math.floor(pos * 1000) : 0);
    return function cancelar() {
      activo = false;
      if (tBuf) clearTimeout(tBuf);
      if (eventoNativo === evento) { eventoNativo = null; nat('audioStop'); }
    };
  }

  /* Audio y video por la página, cuando se quiere ver la imagen */
  function motorHtml(item, h) {
    nat('audioStop');
    const m = htmlMedio();
    limpiarMedio(m === videoEl ? audioEl : videoEl);
    let listo = false, tBuf = null, activo = true;
    const eventos = [
      ['playing', function () {
        if (!activo) return;
        if (tBuf) { clearTimeout(tBuf); tBuf = null; }
        if (!listo) { listo = true; h.onListo(); }
      }],
      ['loadedmetadata', function () {
        if (!activo || !item.vod) return;
        const p = posGuardada(item);
        if (p > 5 && (!m.duration || p < m.duration - 10)) { try { m.currentTime = p; } catch (e) { /* nada */ } }
      }],
      ['waiting', function () {
        if (!activo || !listo || tBuf) return;
        tBuf = setTimeout(function () { if (activo) h.onFallo('sin datos'); }, 15000);
      }],
      ['error', function () { if (activo) h.onFallo('error de reproducción'); }],
      ['ended', function () { if (activo) { if (item.vod) h.onFin(); else h.onFallo('terminó'); } }],
    ];
    eventos.forEach(function (e) { m.addEventListener(e[0], e[1]); });
    try {
      m.volume = 1;
      m.src = item.url;
      m.load();
      const p = m.play();
      if (p && p.catch) p.catch(function (e) { if (activo && !(e && e.name === 'AbortError')) h.onFallo('no se pudo iniciar'); });
    } catch (e) {
      setTimeout(function () { if (activo) h.onFallo('no se pudo abrir'); }, 0);
    }
    return function cancelar() {
      activo = false;
      if (tBuf) clearTimeout(tBuf);
      eventos.forEach(function (e) { m.removeEventListener(e[0], e[1]); });
      limpiarMedio(m);
    };
  }

  function motor(item, h) {
    const verVideo = esVideo(item) && ajustes.video;
    if (!verVideo && nativo && nativo.audioPlay) {
      usandoNativo = true;
      videoHtml = false;
      return motorNativo(item, h);
    }
    usandoNativo = false;
    videoHtml = esVideo(item);
    return motorHtml(item, h);
  }

  function pintarEstado(t) {
    let txt = t || 'No hay nada sintonizado.';
    if (grabando) txt += ' Grabando.';
    $('#estado').textContent = txt;
    pintarControles();
  }
  function pintarControles() {
    const s = ctrl ? ctrl.estado() : null;
    $('#t-pausa').textContent = (s && s.pausado) ? 'Seguir' : 'Pausar';
    const vod = !!(s && s.item && s.item.vod);
    const caja = $('#vod');
    if (caja) caja.hidden = !vod;
    document.body.classList.toggle('con-vod', vod);
  }

  // listas guardadas
  let favs = leer('favs', []);
  let recientes = leer('recientes', []);
  function clon(it) {
    return {
      tipo: it.tipo, nombre: it.nombre, url: it.url, grupo: it.grupo || '', logo: it.logo || '', detalle: it.detalle || '',
      fuente: it.fuente || '', clave: it.clave || '', vod: !!it.vod, orden: it.orden || '',
    };
  }

  function agregarReciente(it) {
    recientes = [clon(it)].concat(recientes.filter(function (x) { return x.url !== it.url; })).slice(0, 25);
    guardar('recientes', recientes);
  }

  function alSintonizar(item, gen) {
    try { agregarReciente(item); } catch (e) { /* nada */ }
    if (item.clave && !item.vod) guardar('senal.' + item.clave, item.url);
    const conVideo = videoHtml && esVideo(item);
    escena.hidden = !conVideo;
    nat('keepAwake', true, item.nombre);
    nat('keepScreenOn', conVideo);
    if (item.vod && tasaVod !== 1) medio.tasa(tasaVod);
    decir((item.vod ? 'Reproduciendo ' : 'Escuchando ') + item.nombre, { tipo: 'listo' });
    pintarControles();
  }

  function alDetener() {
    detenerMedios();
    nat('audioStop');
    escena.hidden = true;
    usandoNativo = false;
    videoHtml = false;
    nat('keepAwake', false, '');
    nat('keepScreenOn', false);
    pintarControles();
  }

  function guardarProgreso(forzar) {
    const it = ctrl && ctrl.estado().item;
    if (!it || !it.vod) return;
    const pos = medio.pos();
    if (!(pos > 5)) return;
    if (!forzar && !ctrl.estado().sonando) return;
    const e = Object.assign(clon(it), { clave: it.clave || it.url, pos: Math.floor(pos), dur: Math.floor(medio.dur()), t: Date.now() });
    continuar = [e].concat(continuar.filter(function (x) { return x.clave !== e.clave; })).slice(0, 20);
    guardar('continuar', continuar);
  }
  function alTerminar(item) {
    const clave = item.clave || item.url;
    continuar = continuar.filter(function (x) { return x.clave !== clave; });
    guardar('continuar', continuar);
    const st = ctrl.estado();
    if (item.orden === 'nuevo-primero') {
      if (st.idx > 0) ctrl.anterior(); else decir('Terminó el episodio más reciente', { tipo: 'listo' });
    } else if (st.idx < st.lista.length - 1) {
      ctrl.siguiente();
    } else {
      decir('Terminó ' + item.nombre, { tipo: 'listo' });
    }
  }

  ctrl = C.crearControlador({
    hayInternet: hayInternet,
    motor: motor,
    esperar: function (ms, fn) { const t = setTimeout(fn, ms); return function () { clearTimeout(t); }; },
    avisar: function (t, o) { decir(t, o); },
    reintentos: function () { return ajustes.reint; },
    ahora: function () { return Date.now(); },
    pausar: function () { medio.pausar(); },
    seguir: function () { medio.seguir(); },
    alCambiar: pintarEstado,
    alSintonizar: alSintonizar,
    alCambiarCanal: estatica,
    alDetener: alDetener,
    alTerminar: alTerminar,
  });

  // ---------- paneles ----------
  const principal = $('#principal');
  const inicio = el('section', { id: 'inicio', 'aria-label': 'Inicio' });
  principal.append(inicio);
  const pila = [];

  function actualizarVista() {
    inicio.hidden = pila.length > 0;
    pila.forEach(function (p, i) { p.hidden = i !== pila.length - 1; });
  }
  function abrirPanel(id, titulo, construir) {
    const h = el('h2', { id: 't-' + id, texto: titulo, tabindex: '-1' });
    const sec = el('section', { class: 'panel', 'aria-labelledby': 't-' + id });
    sec.append(el('div', { class: 'barra' },
      el('button', { class: 'btn atras', type: 'button', texto: '← Atrás', onclick: function () { cerrarPanel(); } }), h));
    construir(sec);
    principal.append(sec);
    pila.push(sec);
    actualizarVista();
    window.scrollTo(0, 0);
    setTimeout(function () { try { h.focus(); } catch (e) { /* nada */ } }, 60);
    return sec;
  }
  function cerrarPanel() {
    const s = pila.pop();
    if (s) s.remove();
    actualizarVista();
    const arriba = pila.length ? pila[pila.length - 1] : inicio;
    const h = $('h2', arriba) || $('h1');
    setTimeout(function () { try { if (h) { h.setAttribute('tabindex', '-1'); h.focus(); } } catch (e) { /* nada */ } }, 60);
    return !!s;
  }
  window.atras = function () { if (pila.length) { cerrarPanel(); return true; } return false; };

  function btn(texto, onclick, clase, extra) {
    return el('button', Object.assign({ class: 'btn ' + (clase || ''), type: 'button', texto: texto, onclick: onclick }, extra || {}));
  }

  // ---------- listas de canales ----------
  function guardarCache(clave, items) {
    guardar('cache.' + clave, { t: Date.now(), items: items });
  }
  function leerCache(clave, horas) {
    const c = leer('cache.' + clave, null);
    if (c && c.items && c.items.length && Date.now() - c.t < horas * 3600000) return c.items;
    return null;
  }

  async function cargarRadios(cc, forzar) {
    const clave = 'radio_' + cc;
    if (!forzar) { const c = leerCache(clave, 24); if (c) return c; }
    if (!hayInternet()) throw new Error('NO_HAY_CONEXION');
    decir('Buscando radios, un momento', { hablar: false });
    let falla = null, items = null, servidor = null;
    for (let i = 0; i < C.SERVIDORES_RADIO.length && !items; i++) {
      try {
        const txt = await httpGet(C.SERVIDORES_RADIO[i] + '/json/stations/search?countrycode=' + cc +
          '&hidebroken=true&order=clickcount&reverse=true&limit=500', 40000);
        const r = C.parseRadios(JSON.parse(txt));
        if (r.length) { items = r; servidor = C.SERVIDORES_RADIO[i]; }
      } catch (e) { falla = e; }
    }
    if (!items) throw falla || new Error('sin respuesta');
    if (items.length < 150) {
      try {
        const txt = await httpGet(servidor + '/json/stations/search?countrycode=' + cc +
          '&hidebroken=false&order=clickcount&reverse=true&limit=500', 40000);
        const vistos = {};
        items.forEach(function (x) { vistos[x.url] = true; });
        C.parseRadios(JSON.parse(txt)).forEach(function (x) {
          if (!vistos[x.url]) { x.detalle = (x.detalle + ' sin verificar').trim(); items.push(x); }
        });
      } catch (e) { /* con las verificadas basta */ }
    }
    guardarCache(clave, items);
    return items;
  }

  let freeTvMemoria = null;
  async function cargarTV(clave, forzar) {
    const f = ajustes.fuente || 'auto';
    const ck = 'tv_' + f + '_' + clave;
    if (!forzar) { const c = leerCache(ck, 12); if (c) return c; }
    if (!hayInternet()) throw new Error('NO_HAY_CONEXION');
    decir('Consultando directorios públicos de televisión', { hablar: false });
    const listas = [];
    let error = null;
    if (f !== 'iptv' && (/^[a-z]{2}$/.test(clave) || clave === 'spa')) {
      try {
        if (!freeTvMemoria || forzar) freeTvMemoria = C.parseM3U(await httpGet(C.URL_FREETV, 45000), 'Free-TV');
        const cods = clave === 'spa' ? C.HISPANOS : [clave.toUpperCase()];
        listas.push(C.filtrarFreeTV(freeTvMemoria, cods));
      } catch (e) { error = e; }
    }
    if (f !== 'free') {
      for (const fu of C.urlsTV(clave)) {
        try { listas.push(C.parseM3U(await httpGet(fu.url, 45000), fu.fuente)); } catch (e) { error = error || e; }
      }
    }
    const items = C.marcarAlternativas(C.unirListas(listas));
    if (!items.length) {
      if (!hayInternet()) throw new Error('NO_HAY_CONEXION');
      throw error || new Error('No hay canales disponibles en estas listas');
    }
    guardarCache(ck, items);
    return items;
  }

  function limpiarCache() {
    try {
      const borrar = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf('estudio.cache.') === 0) borrar.push(k);
      }
      borrar.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) { /* nada */ }
    freeTvMemoria = null;
  }

  function indicePreferido(items, i) {
    const it = items[i];
    if (!it || !it.clave) return i;
    const pref = leer('senal.' + it.clave, '');
    if (!pref || pref === it.url) return i;
    for (let j = 0; j < items.length; j++) if (items[j].clave === it.clave && items[j].url === pref) return j;
    return i;
  }

  function mensajeError(e) {
    if (e && e.message === 'NO_HAY_CONEXION') return 'Sin conexión a internet. Conéctate e inténtalo de nuevo.';
    return 'No se pudo cargar: ' + (e && e.message ? e.message : e);
  }

  async function mostrarRadios(cod, nombre) {
    cod = (typeof cod === 'string') ? cod : paisActual().cod;
    nombre = (typeof nombre === 'string') ? nombre : paisActual().nombre;
    try {
      const items = await cargarRadios(cod);
      abrirLista('Radios de ' + nombre, items, { recargar: function () { return cargarRadios(cod, true); } });
    } catch (e) { decir(mensajeError(e), { tipo: 'sinconexion', largo: true }); }
  }

  async function mostrarTV(clave, nombre) {
    try {
      const items = await cargarTV(clave);
      abrirLista('Televisión de ' + nombre, items, { recargar: function () { return cargarTV(clave, true); } });
    } catch (e) { decir(mensajeError(e), { tipo: 'sinconexion', largo: true }); }
  }

  function botonCanal(it, alClick) {
    const sub = [it.grupo, it.detalle, it.fuente].filter(Boolean).join(' · ');
    const img = it.logo ? el('img', { src: it.logo, alt: '', loading: 'lazy', onerror: function () { this.style.display = 'none'; } }) : null;
    return el('button', { class: 'canal', type: 'button', 'aria-label': it.nombre + (sub ? ', ' + sub : ''), onclick: alClick },
      img, el('span', { class: 'txt' }, el('span', { class: 'nombre', texto: it.nombre }), sub ? el('span', { class: 'sub', texto: sub }) : null));
  }

  function abrirLista(titulo, items, opts) {
    opts = opts || {};
    abrirPanel('lista', titulo, function (sec) {
      sec.append(el('p', { class: 'suave', texto: items.length + ' canales. Toca uno para sintonizarlo. Si no funciona, el estudio lo reintenta y pasa al siguiente.' }));
      const filtro = el('input', { type: 'search', id: 'filtro', placeholder: 'Parte del nombre o categoría', autocomplete: 'off' });
      sec.append(el('label', { for: 'filtro', texto: 'Filtrar' }), filtro);
      if (opts.recargar) {
        sec.append(btn('Actualizar esta lista', async function () {
          try {
            decir('Actualizando la lista', { hablar: false });
            const nuevos = await opts.recargar();
            cerrarPanel();
            abrirLista(titulo, nuevos, opts);
            decir('Lista actualizada: ' + nuevos.length + ' canales', { tipo: 'listo', largo: true });
          } catch (e) { decir(mensajeError(e), { tipo: 'salto', largo: true }); }
        }));
      }
      if (opts.probar !== false) sec.append(btn('Probar cuáles canales funcionan', function () { probarCanales(items); }));
      const cont = el('div', { id: 'lista-canales' });
      const mas = el('button', { class: 'btn', type: 'button', texto: 'Mostrar más', hidden: true });
      sec.append(cont, mas);
      let limite = 100;
      function pintar() {
        const f = filtro.value.toLowerCase();
        cont.textContent = '';
        let n = 0;
        items.forEach(function (it, i) {
          const g = (it.grupo || '').toLowerCase();
          if (f && it.nombre.toLowerCase().indexOf(f) < 0 && g.indexOf(f) < 0) return;
          n++;
          if (n > limite) return;
          const b = botonCanal(it, function () { ctrl.elegir(items, indicePreferido(items, i)); });
          if (opts.quitar) {
            cont.append(el('div', { class: 'fila' }, b, btn('Quitar', function () { opts.quitar(i); }, 'peligro',
              { 'aria-label': 'Quitar ' + it.nombre })));
          } else cont.append(b);
        });
        if (n === 0) cont.append(el('p', { texto: 'Sin resultados con ese filtro.' }));
        mas.hidden = n <= limite;
      }
      mas.addEventListener('click', function () { limite += 100; pintar(); });
      filtro.addEventListener('input', function () { limite = 100; pintar(); });
      pintar();
    });
  }

  // ---------- probar canales ----------
  let probando = false;
  async function probarCanales(items) {
    if (probando) { decir('Ya estoy probando canales'); return; }
    if (!nativo || !nativo.probe) { decir('Esta función solo está en la app de Android'); return; }
    if (!hayInternet()) { decir('Sin conexión a internet', { tipo: 'sinconexion' }); return; }
    const max = Math.min(items.length, 80);
    probando = true;
    decir('Probando ' + max + ' canales. Te aviso al terminar', { largo: true });
    const vivos = [];
    let sig = 0;
    async function trabajador() {
      for (;;) {
        const k = sig++;
        if (k >= max) break;
        try { if ((await llamar('probe', items[k].url)) === '1') vivos.push({ k: k, it: items[k] }); } catch (e) { /* nada */ }
      }
    }
    await Promise.all([trabajador(), trabajador(), trabajador(), trabajador()]);
    probando = false;
    vivos.sort(function (a, b) { return a.k - b.k; });
    if (!vivos.length) { decir('Ningún canal respondió. Revisa tu conexión', { tipo: 'salto', largo: true }); return; }
    decir(vivos.length + ' de ' + max + ' canales funcionan', { tipo: 'listo', largo: true });
    abrirLista('Canales que funcionan', vivos.map(function (v) { return v.it; }), { probar: false });
  }

  // ---------- favoritas y recientes ----------
  function abrirFavoritas() {
    if (!favs.length) { decir('Todavía no tienes favoritas. Sintoniza un canal y agrégalo desde Herramientas'); return; }
    abrirLista('Mis favoritas', favs, {
      probar: false,
      quitar: function (i) { favs.splice(i, 1); guardar('favs', favs); cerrarPanel(); if (favs.length) abrirFavoritas(); decir('Quitada de favoritas'); },
    });
  }
  function agregarFavorita() {
    const it = ctrl.estado().item;
    if (!it) { decir('Primero sintoniza un canal'); return; }
    if (favs.some(function (f) { return f.url === it.url; })) { decir('Ya está en tus favoritas'); return; }
    favs.push(clon(it));
    guardar('favs', favs);
    decir('Agregada a favoritas', { tipo: 'listo' });
  }
  function abrirRecientes() {
    if (!recientes.length) { decir('Todavía no hay recientes'); return; }
    abrirLista('Recientes', recientes, { probar: false });
  }

  // ---------- buscar emisora ----------
  function abrirBusqueda() {
    abrirPanel('buscar', 'Buscar emisora', function (sec) {
      const q = el('input', { type: 'search', id: 'q', placeholder: 'Nombre de la radio', autocomplete: 'off' });
      sec.append(el('p', { class: 'suave', texto: 'Busca radios por nombre en todo el mundo.' }), el('label', { for: 'q', texto: 'Nombre de la radio' }), q,
        btn('Buscar', async function () {
          const txt = q.value.trim();
          if (!txt) { decir('Escribe un nombre'); return; }
          if (!hayInternet()) { decir('Sin conexión a internet', { tipo: 'sinconexion' }); return; }
          decir('Buscando', { hablar: false });
          let falla = null;
          for (let i = 0; i < C.SERVIDORES_RADIO.length; i++) {
            try {
              const r = await httpGet(C.SERVIDORES_RADIO[i] + '/json/stations/byname/' + encodeURIComponent(txt) +
                '?hidebroken=true&order=clickcount&reverse=true&limit=100', 30000);
              const items = C.parseRadios(JSON.parse(r));
              if (items.length) { abrirLista('Resultados de ' + txt, items); return; }
              decir('No encontré radios con ese nombre');
              return;
            } catch (e) { falla = e; }
          }
          decir('No se pudo buscar: ' + (falla && falla.message), { tipo: 'salto', largo: true });
        }, 'principal'));
    });
  }

  // ---------- categorías ----------
  function abrirCategorias() {
    abrirPanel('categorias', 'Televisión por categorías', function (sec) {
      C.CATEGORIAS.forEach(function (c) {
        sec.append(btn(c[0], function () { mostrarTV('cat_' + c[1], c[0].toLowerCase()); }));
      });
    });
  }

  // ---------- herramientas ----------
  let dormirGen = 0;
  function desvanecer() {
    let i = 0;
    const pasos = 12;
    (function paso() {
      i++;
      medio.volumen(Math.max(0, 1 - i / pasos));
      if (i < pasos) setTimeout(paso, 5000);
      else { ctrl.detener(); medio.volumen(1); }
    })();
  }

  function abrirTemporizador() {
    abrirPanel('dormir', 'Temporizador para dormir', function (sec) {
      sec.append(el('p', { class: 'suave', texto: 'El volumen baja poco a poco durante el último minuto y el estudio se apaga solo.' }));
      [15, 30, 45, 60, 90, 120].forEach(function (m) {
        sec.append(btn(m + ' minutos', function () {
          const g = ++dormirGen;
          setTimeout(function () {
            if (dormirGen !== g) return;
            decir('Hasta pronto. Buenas noches.', { hablar: true });
            desvanecer();
          }, Math.max(1000, m * 60000 - 60000));
          decir('El estudio se apagará en ' + m + ' minutos', { tipo: 'listo' });
          cerrarPanel();
        }));
      });
      sec.append(btn('Cancelar temporizador', function () { dormirGen++; decir('Temporizador cancelado'); cerrarPanel(); }, 'peligro'));
    });
  }

  function abrirM3U() {
    abrirPanel('m3u', 'Mi lista M3U', function (sec) {
      const url = el('input', { type: 'url', id: 'm3u-url', placeholder: 'https://...' });
      const txt = el('textarea', { id: 'm3u-txt', placeholder: '#EXTM3U ...' });
      sec.append(el('p', { class: 'suave', texto: 'Carga tu propia lista de canales: pega su enlace o su texto.' }),
        el('label', { for: 'm3u-url', texto: 'Enlace de la lista M3U' }), url,
        el('label', { for: 'm3u-txt', texto: 'O pega aquí el texto de la lista' }), txt,
        btn('Cargar lista', async function () {
          try {
            let t = txt.value.trim();
            if (!t && url.value.trim()) {
              if (!hayInternet()) { decir('Sin conexión a internet', { tipo: 'sinconexion' }); return; }
              t = await httpGet(url.value.trim(), 45000);
            }
            if (!t) { decir('Pega un enlace o el texto de la lista'); return; }
            let items = C.parseM3U(t, 'Mi lista');
            if (!items.length) {
              items = t.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(function (l) { return /^https?:\/\//i.test(l); })
                .map(function (l, i) { return { tipo: 'tv', nombre: 'Canal ' + (i + 1), url: l, grupo: '', logo: '', fuente: 'Mi lista' }; });
            }
            if (!items.length) { decir('No encontré canales en esa lista', { tipo: 'salto' }); return; }
            abrirLista('Mi lista', items);
          } catch (e) { decir('No se pudo cargar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
        }, 'principal'));
    });
  }

  function compartirCanal() {
    const it = ctrl.estado().item;
    if (!it) { decir('Primero sintoniza un canal'); return; }
    const t = it.nombre + '\n' + it.url;
    if (nativo && nativo.share) nat('share', t);
    else if (navigator.share) navigator.share({ text: t }).catch(function () { /* nada */ });
    else decir('No se puede compartir desde aquí');
  }
  function compartirFavoritas() {
    if (!favs.length) { decir('Todavía no tienes favoritas'); return; }
    const t = '#EXTM3U\n' + favs.map(function (f) { return '#EXTINF:-1,' + f.nombre + '\n' + f.url; }).join('\n');
    if (nativo && nativo.share) nat('share', t);
    else if (navigator.share) navigator.share({ text: t }).catch(function () { /* nada */ });
    else decir('No se puede compartir desde aquí');
  }
  function abrirComunidad() {
    if (nativo && nativo.openExternal) nat('openExternal', COMUNIDAD, '');
    else window.open(COMUNIDAD, '_blank');
  }
  function abrirAhora() {
    abrirPanel('ahora', 'Ahora suena', function (sec) {
      const s = ctrl.estado();
      const it = s.item;
      if (!it) {
        sec.append(el('p', { texto: s.texto || 'No hay nada sintonizado. Elige una radio o un canal de televisión.' }));
        return;
      }
      if (it.logo) sec.append(el('img', { class: 'logo-grande', src: it.logo, alt: '', onerror: function () { this.style.display = 'none'; } }));
      sec.append(el('h3', { class: 'grande', texto: it.nombre }),
        el('p', { texto: (it.tipo === 'tv' ? 'Televisión' : it.tipo === 'radio' ? 'Radio' : it.tipo === 'pelicula' ? 'Película' : 'Audio') +
          (it.grupo ? ', ' + it.grupo : '') + (it.detalle ? ', ' + it.detalle : '') + '.' }),
        el('p', { class: 'suave', texto: s.texto }),
        btn('Agregar a favoritas', agregarFavorita, 'principal'),
        btn('Compartir canal', compartirCanal));
      const X = window.EstudioExtras || {};
      if (it.clave && !it.vod && X.cambiarSenal) sec.append(btn('Cambiar de señal', function () { X.cambiarSenal(); }));
      if (X.ecualizador) sec.append(btn('Ecualizador', function () { X.ecualizador(); }));
      if (it.tipo === 'radio') sec.append(btn('Qué canción suena', queCancion), btn('Grabar la radio', function () { iniciarGrabacion(); }));
      if (esVideo(it)) sec.append(btn(ajustes.video ? 'Ocultar el video, seguir con audio' : 'Mostrar el video', function () { alternarVideo(); cerrarPanel(); abrirAhora(); }));
    });
  }

  async function queCancion() {
    const it = ctrl.estado().item;
    if (!it || it.tipo !== 'radio') { decir('Sintoniza primero una radio'); return; }
    if (!nativo || !nativo.icyTitle) { decir('Esta función solo está en la app de Android'); return; }
    decir('Consultando la canción', { hablar: false });
    try {
      const t = await llamar('icyTitle', it.url);
      if (t) decir('Suena: ' + t, { largo: true, forzarVoz: true });
      else decir('Esta emisora no informa qué canción suena ahora', { largo: true });
    } catch (e) { decir('No se pudo consultar: ' + (e && e.message), { tipo: 'salto', largo: true }); }
  }
  function alternarVideo() {
    const s = ctrl.estado();
    const it = s.item;
    if (!it || !esVideo(it)) { decir('Sintoniza primero un canal de televisión o una película'); return; }
    ajustes.video = !ajustes.video;
    guardarAjustes();
    decir(ajustes.video ? 'Video visible' : 'Video oculto, sigue el audio', { hablar: false });
    if (it.vod) guardarProgreso(true);
    ctrl.elegir(s.lista, s.idx);
  }

  // ---------- grabación ----------
  let grabando = false;
  async function iniciarGrabacion() {
    const it = ctrl.estado().item;
    if (!nativo || !nativo.startRecording) { decir('La grabación solo está en la app de Android'); return; }
    if (!it) { decir('Primero sintoniza una radio'); return; }
    if (it.tipo === 'tv') { decir('La televisión no se puede grabar en esta versión'); return; }
    if (grabando) { decir('Ya estás grabando'); return; }
    const nombre = 'Grabacion_' + it.nombre.replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40) + '_' + Date.now();
    grabando = true;
    pintarEstado(ctrl.estado().texto);
    decir('Grabando ' + it.nombre + '. Detén la grabación cuando quieras', { tipo: 'listo', largo: true });
    try {
      const bytes = await llamar('startRecording', it.url, nombre);
      decir('Grabación guardada en Descargas, carpeta EstudioRadioTV, ' + (Number(bytes) / 1048576).toFixed(1) + ' MB', { tipo: 'listo', largo: true });
    } catch (e) {
      decir('No se pudo grabar: ' + (e && e.message), { tipo: 'salto', largo: true });
    }
    grabando = false;
    pintarEstado(ctrl.estado().texto);
  }
  function detenerGrabacion() {
    if (!grabando) { decir('No estás grabando'); return; }
    nat('stopRecording');
    decir('Deteniendo la grabación');
  }
  function abrirGrabaciones() {
    abrirPanel('grabaciones', 'Grabaciones', function (sec) {
      if (!nativo || !nativo.listRecordings) {
        sec.append(el('p', { texto: 'Las grabaciones solo están disponibles en la app de Android.' }));
        return;
      }
      sec.append(btn('Grabar la radio que suena', function () { iniciarGrabacion(); }, 'principal'),
        btn('Detener grabación', detenerGrabacion, 'peligro'),
        el('p', { class: 'suave', texto: 'Se guardan en Descargas, carpeta EstudioRadioTV.' }));
      let lista = [];
      try { lista = JSON.parse(nat('listRecordings') || '[]'); } catch (e) { lista = []; }
      if (!lista.length) sec.append(el('p', { texto: 'Todavía no hay grabaciones.' }));
      lista.forEach(function (g) {
        const mb = (g.tam / 1048576).toFixed(1) + ' MB';
        sec.append(el('h3', { texto: g.nombre + ', ' + mb }),
          btn('Reproducir ' + g.nombre, function () { nat('openFile', g.uri, g.mime || 'audio/*'); }),
          btn('Compartir ' + g.nombre, function () { nat('shareFile', g.uri, g.mime || 'audio/*'); }),
          btn('Eliminar ' + g.nombre, function () {
            if (nat('deleteFile', g.uri)) { decir('Eliminada', { tipo: 'listo' }); cerrarPanel(); abrirGrabaciones(); }
            else decir('No se pudo eliminar', { tipo: 'salto' });
          }, 'peligro'));
      });
    });
  }

  function abrirHerramientas() {
    const X = function (n) { return function () { const x = window.EstudioExtras; if (x && x[n]) x[n](); else decir('Esta función no está disponible'); }; };
    abrirPanel('herramientas', 'Herramientas', function (sec) {
      [
        ['Ahora suena, pantalla grande', abrirAhora],
        ['Ecualizador', X('ecualizador')],
        ['Agregar a favoritas', agregarFavorita],
        ['Qué canción suena', queCancion],
        ['Temporizador para dormir', abrirTemporizador],
        ['Lista de la comunidad', X('comunidad')],
        ['Mi lista M3U', abrirM3U],
        ['Compartir canal', compartirCanal],
        ['Compartir mis favoritas', compartirFavoritas],
        ['Grabar la radio y ver grabaciones', abrirGrabaciones],
        ['Pluto TV, sitio oficial', X('pluto')],
      ].forEach(function (b) { sec.append(btn(b[0], b[1])); });
    });
  }

  // ---------- ajustes ----------
  function opciones(valores, actual) {
    return valores.map(function (v) { return el('option', { value: String(v[0]), texto: v[1], selected: String(v[0]) === String(actual) }); });
  }
  function abrirAjustes() {
    abrirPanel('ajustes', 'Ajustes', function (sec) {
      const X = function (n) { return function () { const x = window.EstudioExtras; if (x && x[n]) x[n](); else decir('Esta función no está disponible'); }; };
      const reint = el('select', { id: 'a-reint' }, opciones([1, 2, 3, 4, 5].map(function (n) { return [n, n + (n === 1 ? ' intento' : ' intentos')]; }), ajustes.reint));
      reint.addEventListener('change', function () { ajustes.reint = parseInt(reint.value, 10); guardarAjustes(); decir('Reintentos: ' + ajustes.reint); });
      const fuente = el('select', { id: 'a-fuente' }, opciones([['auto', 'Automática, Free-TV y iptv-org juntas'], ['iptv', 'Solo iptv-org, más canales'], ['free', 'Solo Free-TV, más estables']], ajustes.fuente));
      fuente.addEventListener('change', function () { ajustes.fuente = fuente.value; guardarAjustes(); decir('Fuente de televisión cambiada'); });
      const tema = el('select', { id: 'a-tema' }, opciones([['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro'], ['contraste', 'Alto contraste, negro y amarillo'], ['daltonico', 'Seguro para daltónicos, azul y naranja']], ajustes.tema));
      tema.addEventListener('change', function () { ajustes.tema = tema.value; guardarAjustes(); aplicarAjustes(); });
      const zoomTxt = el('p', { id: 'zoom-txt', texto: 'Tamaño de letra: ' + Math.round(ajustes.zoom * 100) + ' por ciento' });
      function zoom(d) {
        ajustes.zoom = Math.min(2, Math.max(0.8, Math.round((ajustes.zoom + d) * 10) / 10));
        guardarAjustes(); aplicarAjustes();
        zoomTxt.textContent = 'Tamaño de letra: ' + Math.round(ajustes.zoom * 100) + ' por ciento';
      }
      function casilla(id, txt, clave) {
        const c = el('input', { type: 'checkbox', id: id, checked: ajustes[clave] });
        c.addEventListener('change', function () { ajustes[clave] = c.checked; guardarAjustes(); if (clave === 'simple') pintarInicio(); decir(txt + (c.checked ? ': activado' : ': apagado')); });
        return el('label', { class: 'check', for: id }, c, el('span', { texto: txt }));
      }
      sec.append(
        el('p', { texto: 'País: ' + paisActual().nombre + '.' }),
        btn('Cambiar de país', X('paises')),
        el('label', { for: 'a-reint', texto: 'Reintentos por canal antes de pasar al siguiente' }), reint,
        el('label', { for: 'a-fuente', texto: 'Fuente de la televisión' }), fuente,
        el('label', { for: 'a-tema', texto: 'Tema de colores' }), tema,
        zoomTxt, btn('Letra más grande', function () { zoom(0.1); }), btn('Letra más pequeña', function () { zoom(-0.1); }),
        casilla('a-loc', 'Locutor con voz (para quien no usa lector de pantalla)', 'locutor'),
        casilla('a-vib', 'Vibrar cuando algo empieza, falla o se recupera', 'vibrar'),
        casilla('a-sim', 'Modo simple, menos botones en el inicio', 'simple'),
        casilla('a-vid', 'Mostrar el video de la televisión', 'video'),
        el('h3', { texto: 'Actualizaciones' }),
        btn('Actualizar todas las listas', X('actualizarListas'), 'principal'),
        btn('Buscar una versión nueva de la app', X('actualizarApp'), 'principal'),
        el('p', { class: 'suave', texto: 'Versión de la app: ' + VERSION + '.' }));
    });
  }

  // ---------- ayuda y bienvenida ----------
  const AYUDA = [
    ['Qué hace', 'Es un estudio de radio y televisión en tu teléfono. Escucha miles de radios de internet y canales de televisión de muchos países, de directorios públicos. Si no hay internet, te avisa que no hay conexión y espera a que vuelva. Si un canal no se puede reproducir, lo reintenta las veces que elijas, por defecto tres, y si sigue sin funcionar, pasa solo al siguiente canal. Sirve para personas que ven y para personas que usan lector de pantalla.'],
    ['Cómo se usa', '1. Abre Ajustes si quieres cambiar de país. Por defecto es México. 2. Toca Radios del país, Televisión del país o Deportes y fútbol, y elige un canal. 3. Usa los cuatro botones de abajo: Anterior, Pausar, Siguiente y Detener. 4. Si un canal falla, verás y oirás: este canal no se puede reproducir, reintentando; y después, paso al siguiente canal. 5. Si se cae el internet, verás y oirás sin conexión, y el estudio vuelve a sintonizar solo cuando regrese.'],
    ['Nuevo en esta versión', 'Fútbol de hoy, con los partidos del día y dónde verlos, incluido Zapping, LigaFUTVE, Pluto TV y los canales de deportes gratis. Mis emisoras, para agregar una radio y enviarla al grupo. Buscar por voz: di, por ejemplo, pon Radio Caracas. Recorrido guiado con voz. Mi resumen de escucha, con tu racha y lo que más oyes, para compartir. Invitar a un amigo. Y también: Películas gratis y canales de películas las 24 horas. Podcasts. Ecualizador con estilos listos y ajuste por bandas. Buscar por país con barra de búsqueda, de todos los países. Lista de la comunidad, que se actualiza sin reinstalar. Botón para actualizar las listas y para buscar una versión nueva de la app. Si un canal falla, la app prueba otra señal del mismo canal antes de pasar al siguiente. Cuando escuchas contenido grabado, como un podcast o una película, la app recuerda dónde te quedaste.'],
    ['Herramientas', 'Ahora suena, una pantalla grande con el canal actual. Favoritas, con acceso rápido en el inicio, y Recientes. Probar cuáles canales funcionan, dentro de cualquier lista. Temporizador para dormir, con el volumen bajando poco a poco. Mi lista M3U. Compartir canal y compartir tus favoritas por WhatsApp. Qué canción suena. Grabar la radio.'],
    ['Para todos', 'Los botones son grandes y tienen texto. Hay cinco temas de colores, incluidos alto contraste y uno seguro para daltónicos, y puedes agrandar la letra en Ajustes. Todos los avisos salen escritos en pantalla y también los leen los lectores de pantalla. Un indicador arriba dice si hay o no conexión. Si no usas lector de pantalla, puedes activar el locutor con voz. También puedes activar la vibración para sentir cuando algo empieza o falla. El modo simple deja solo lo básico, y la pantalla se mantiene encendida mientras ves televisión.'],
    ['Comunidad', 'Únete al grupo de WhatsApp para compartir canales, resolver dudas y proponer funciones.'],
    ['Avisos importantes', 'Necesitas internet. Las listas vienen de directorios públicos que mantiene la comunidad. Algunos canales cambian de dirección, están bloqueados en ciertos países o transmiten solo a ciertas horas, por eso a veces no funcionan. Cada canal se intenta hasta 20 segundos antes de contar un fallo. Solo se pueden grabar radios. Las listas se guardan unas horas para cargar más rápido. Respeta los derechos de autor: las grabaciones son para tu uso personal.'],
    ['Créditos', 'Aplicación con el sello del Poeta. Versión ' + VERSION + '.'],
  ];
  function abrirAyuda() {
    abrirPanel('ayuda', 'Ayuda', function (sec) {
      AYUDA.forEach(function (s) { sec.append(el('h3', { texto: s[0] }), el('p', { texto: s[1] })); });
      sec.append(btn('Unirme a la comunidad de WhatsApp', abrirComunidad, 'principal'));
    });
  }
  function bienvenida() {
    if (leer('presentacion', false)) return;
    abrirPanel('bienvenida', 'Bienvenido', function (sec) {
      sec.append(el('p', { texto: '¡Hola, qué tal! Le saluda el Poeta. Bienvenido a tu estudio de radio y televisión. Aquí puedes descubrir emisoras, explorar televisión, deportes, guardar favoritos y crear tu propia programación. Esta presentación se mostrará una sola vez. Puedes volver a consultar la ayuda desde el menú principal.' }),
        btn('Comenzar', function () { guardar('presentacion', true); cerrarPanel(); }, 'principal'),
        btn('Ver ayuda ahora', function () { guardar('presentacion', true); cerrarPanel(); abrirAyuda(); }),
        btn('Unirme a la comunidad de WhatsApp', function () { abrirComunidad(); }));
    });
  }

  // ---------- inicio ----------
  function mosaico(ico, texto, fn) {
    return el('button', { class: 'mosaico', type: 'button', onclick: fn },
      el('span', { class: 'ico', 'aria-hidden': 'true', texto: ico }), el('span', { texto: texto }));
  }
  function pintarInicio() {
    const X = function (n) { return function () { const x = window.EstudioExtras; if (x && x[n]) x[n](); else decir('Esta función no está disponible'); }; };
    inicio.textContent = '';
    inicio.append(el('p', { class: 'suave', texto: 'País: ' + paisActual().nombre + '. Puedes cambiarlo en Ajustes o con Buscar por país.' }));
    if (favs.length) {
      inicio.append(el('h2', { texto: 'Acceso rápido' }));
      favs.slice(0, 4).forEach(function (f, i) { inicio.append(botonCanal(f, function () { ctrl.elegir(favs, indicePreferido(favs, i)); })); });
    }
    const todos = [
      ['📻', 'Radios del país', function () { mostrarRadios(); }, true],
      ['📺', 'Televisión del país', function () { mostrarTV(paisActual().cod.toLowerCase(), paisActual().nombre); }, true],
      ['⚽', 'Fútbol de hoy', X('futbol'), false],
      ['🎤', 'Buscar por voz', X('voz'), true],
      ['🎬', 'Películas', X('peliculas'), false],
      ['🎙️', 'Podcasts', X('podcasts'), false],
      ['🎚️', 'Ecualizador', X('ecualizador'), true],
      ['🌍', 'Buscar por país', X('paises'), true],
      ['🌎', 'Televisión en español', function () { mostrarTV('spa', 'todo el mundo en español'); }, false],
      ['📺', 'Deportes y fútbol, canales', function () { mostrarTV('sports', 'deportes y fútbol'); }, false],
      ['🗂️', 'Televisión por categorías', abrirCategorias, false],
      ['👥', 'Lista de la comunidad', X('comunidad'), false],
      ['📡', 'Mis emisoras', X('misEmisoras'), false],
      ['🔍', 'Buscar emisora', abrirBusqueda, false],
      ['⭐', 'Mis favoritas', abrirFavoritas, true],
      ['🕘', 'Recientes', abrirRecientes, true],
      ['▶️', 'Continuar donde te quedaste', X('continuar'), false],
      ['🎧', 'Ahora suena', abrirAhora, true],
      ['🛠️', 'Herramientas', abrirHerramientas, false],
      ['🧭', 'Recorrido guiado', X('recorrido'), true],
      ['📊', 'Mi resumen de escucha', X('resumen'), false],
      ['📤', 'Invitar a un amigo', X('invitar'), false],
      ['💬', 'Comunidad de WhatsApp', abrirComunidad, true],
      ['⚙️', 'Ajustes', abrirAjustes, true],
      ['❓', 'Ayuda', abrirAyuda, true],
    ];
    inicio.append(el('div', { class: 'mosaicos' },
      todos.filter(function (t) { return !ajustes.simple || t[3]; }).map(function (t) { return mosaico(t[0], t[1], t[2]); })));
  }

  const abrirAjustesOriginal = abrirAjustes;
  // al volver al inicio se refresca el país mostrado
  const cerrarOriginal = cerrarPanel;
  cerrarPanel = function () { const r = cerrarOriginal(); if (!pila.length) pintarInicio(); return r; };
  void abrirAjustesOriginal;

  // ---------- arranque ----------
  $('#b-anterior').addEventListener('click', function () { ctrl.anterior(); });
  $('#b-siguiente').addEventListener('click', function () { ctrl.siguiente(); });
  $('#b-pausa').addEventListener('click', function () { ctrl.alternarPausa(); });
  $('#b-detener').addEventListener('click', function () { ctrl.detener(); decir('Detenido'); });

  const est = $('#estado');
  est.setAttribute('role', 'button');
  est.addEventListener('click', abrirAhora);
  est.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirAhora(); } });

  let ultimaRed = null;
  function pintarRed() {
    const hay = hayInternet();
    const p = $('#red');
    p.textContent = hay ? 'Con conexión' : 'Sin conexión';
    p.className = 'pastilla ' + (hay ? 'red-si' : 'red-no');
    if (ultimaRed !== null && ultimaRed !== hay && !ctrl.estado().item) {
      decir(hay ? 'Conexión recuperada' : 'Sin conexión a internet', { tipo: hay ? 'recuperada' : 'sinconexion', largo: true });
    }
    ultimaRed = hay;
  }
  window.addEventListener('online', pintarRed);
  window.addEventListener('offline', pintarRed);
  setInterval(pintarRed, 3000);

  aplicarAjustes();
  pintarInicio();
  pintarEstado('');
  pintarRed();
  setTimeout(bienvenida, 300);

  const TASAS = [1, 1.25, 1.5, 2, 0.75];
  $('#v-atras').addEventListener('click', function () { medio.buscar(medio.pos() - 15); decir('Atrás 15 segundos', { hablar: false }); });
  $('#v-adelante').addEventListener('click', function () { medio.buscar(medio.pos() + 15); decir('Adelante 15 segundos', { hablar: false }); });
  $('#v-vel').addEventListener('click', function () {
    tasaVod = TASAS[(TASAS.indexOf(tasaVod) + 1) % TASAS.length];
    medio.tasa(tasaVod);
    $('#t-vel').textContent = 'Velocidad ' + tasaVod;
    decir('Velocidad ' + tasaVod, { hablar: false });
  });
  setInterval(function () { guardarProgreso(false); }, 5000);

  window.EstudioApp = {
    ctrl: ctrl, abrirAjustes: abrirAjustes, abrirAyuda: abrirAyuda, abrirHerramientas: abrirHerramientas,
    abrirGrabaciones: abrirGrabaciones, abrirM3U: abrirM3U, abrirTemporizador: abrirTemporizador,
    abrirCategorias: abrirCategorias, abrirBusqueda: abrirBusqueda, abrirFavoritas: abrirFavoritas, abrirRecientes: abrirRecientes,
    abrirLista: abrirLista, abrirAhora: abrirAhora, abrirComunidad: abrirComunidad, compartirFavoritas: compartirFavoritas, decir: decir, bienvenida: bienvenida, pintarInicio: pintarInicio, motorHtml: motorHtml,
  };

  window.EstudioApp.api = {
    C: C, el: el, btn: btn, decir: decir, abrirPanel: abrirPanel, cerrarPanel: function () { return cerrarPanel(); },
    abrirLista: abrirLista, botonCanal: botonCanal, ctrl: ctrl, httpGet: httpGet, llamar: llamar, nat: nat, nativo: nativo,
    hayInternet: hayInternet, leer: leer, guardar: guardar, ajustes: ajustes, guardarAjustes: guardarAjustes,
    pintarInicio: pintarInicio, mostrarTV: mostrarTV, mostrarRadios: mostrarRadios, paisActual: paisActual,
    limpiarCache: limpiarCache, continuar: function () { return continuar; }, medio: medio,
    VERSION: VERSION, REPO: REPO, COMUNIDAD: COMUNIDAD,
  };
  if (window.EstudioExtras && window.EstudioExtras.iniciar) window.EstudioExtras.iniciar(window.EstudioApp.api);
})();
