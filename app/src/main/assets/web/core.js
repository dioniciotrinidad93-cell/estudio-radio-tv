/* Lógica del estudio, sin tocar la pantalla.
 * Se usa tanto en la app como en las pruebas (node tests/core.test.js). */
(function (root) {
  'use strict';

  const PAISES = [
    ['México', 'MX'], ['España', 'ES'], ['Argentina', 'AR'], ['Colombia', 'CO'], ['Chile', 'CL'],
    ['Perú', 'PE'], ['Venezuela', 'VE'], ['Ecuador', 'EC'], ['Uruguay', 'UY'], ['Bolivia', 'BO'],
    ['Paraguay', 'PY'], ['Guatemala', 'GT'], ['Costa Rica', 'CR'], ['Panamá', 'PA'],
    ['República Dominicana', 'DO'], ['El Salvador', 'SV'], ['Honduras', 'HN'], ['Nicaragua', 'NI'],
    ['Cuba', 'CU'], ['Puerto Rico', 'PR'], ['Estados Unidos', 'US'], ['Brasil', 'BR'],
    ['Francia', 'FR'], ['Alemania', 'DE'], ['Italia', 'IT'], ['Reino Unido', 'GB'], ['Japón', 'JP'],
    ['Corea del Sur', 'KR'], ['India', 'IN'], ['Canadá', 'CA'],
  ];

  const CATEGORIAS = [
    ['Noticias', 'news'], ['Música', 'music'], ['Películas', 'movies'], ['Documentales', 'documentary'],
    ['Infantil y familiar', 'kids'], ['Cultura y educación', 'education'],
    ['Entretenimiento', 'entertainment'], ['Deportes', 'sports'],
  ];

  const SERVIDORES_RADIO = [
    'https://all.api.radio-browser.info', 'https://de1.api.radio-browser.info',
    'https://at1.api.radio-browser.info', 'https://nl1.api.radio-browser.info',
  ];

  const BASE_IPTV = 'https://iptv-org.github.io/iptv/';

  function limpiar(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[\t\r\n]+/g, ' ').trim();
  }

  /* Direcciones de listas M3U según la clave: país (mx), spa, sports o cat_xxx */
  function urlsTV(clave) {
    const u = [];
    const a = (ruta, fuente) => u.push({ url: BASE_IPTV + ruta, fuente: fuente });
    if (clave === 'spa') {
      a('languages/spa.m3u', 'Español');
      a('regions/hispam.m3u', 'Hispanoamérica');
    } else if (clave === 'sports') {
      a('categories/sports.m3u', 'Deportes');
      a('regions/hispam.m3u', 'Hispanoamérica');
      a('languages/spa.m3u', 'Español');
    } else if (/^cat_/.test(clave)) {
      const cat = clave.slice(4);
      a('categories/' + cat + '.m3u', 'Categoría ' + cat);
      a('languages/spa.m3u', 'Canales en español');
    } else {
      a('countries/' + clave.toLowerCase() + '.m3u', 'País seleccionado');
      a('regions/hispam.m3u', 'Hispanoamérica');
      a('languages/spa.m3u', 'Canales en español');
      a('categories/news.m3u', 'Noticias');
      a('categories/music.m3u', 'Música');
      a('categories/sports.m3u', 'Deportes');
    }
    return u;
  }

  /* Lee un archivo M3U y devuelve los canales */
  function parseM3U(texto, fuente) {
    const items = [];
    let nombre = null, grupo = '', logo = '';
    const lineas = String(texto || '').split(/\r?\n/);
    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i].trim();
      if (l.indexOf('#EXTINF') === 0) {
        const m = l.match(/,([^,]*)$/);
        nombre = limpiar(m ? m[1] : '');
        const g = l.match(/group-title="(.*?)"/);
        grupo = limpiar(g ? g[1] : '');
        const lg = l.match(/tvg-logo="(.*?)"/);
        logo = lg ? lg[1] : '';
      } else if (nombre !== null && /^https?:\/\//i.test(l)) {
        if (nombre !== '') {
          items.push({ tipo: 'tv', nombre: nombre, url: l, grupo: grupo, logo: logo, fuente: fuente || '' });
        }
        nombre = null; grupo = ''; logo = '';
      }
    }
    return items;
  }

  /* Junta listas quitando las direcciones repetidas */
  function unirListas(listas) {
    const vistos = Object.create(null);
    const out = [];
    listas.forEach(function (lista) {
      lista.forEach(function (it) {
        if (!vistos[it.url]) { vistos[it.url] = true; out.push(it); }
      });
    });
    return out;
  }

  /* Si un mismo nombre tiene varias direcciones, las marca como señales alternativas */
  function marcarAlternativas(items) {
    const norm = function (s) { return String(s || '').toLowerCase().replace(/\s+/g, ' ').trim(); };
    const total = Object.create(null), usados = Object.create(null);
    items.forEach(function (it) { const k = norm(it.nombre); total[k] = (total[k] || 0) + 1; });
    return items.map(function (it) {
      const k = norm(it.nombre);
      usados[k] = (usados[k] || 0) + 1;
      const copia = Object.assign({}, it);
      if (total[k] > 1) copia.nombre = it.nombre + ' - señal alternativa ' + usados[k] + ' de ' + total[k];
      return copia;
    });
  }

  /* Respuesta JSON de Radio Browser a canales */
  function parseRadios(arr) {
    const vistos = Object.create(null), out = [];
    (arr || []).forEach(function (o) {
      let url = limpiar(o.url_resolved);
      if (!url) url = limpiar(o.url);
      const nombre = limpiar(o.name);
      if (!url || !nombre || vistos[url]) return;
      vistos[url] = true;
      const codec = limpiar(o.codec);
      const br = Number(o.bitrate) || 0;
      out.push({
        tipo: 'radio', nombre: nombre, url: url,
        grupo: limpiar(o.tags), logo: limpiar(o.favicon),
        detalle: (codec + (br > 0 ? ' ' + br + 'k' : '')).trim(),
      });
    });
    return out;
  }

  /* Controlador de reproducción: reintentos, paso al siguiente y espera sin conexión.
   * Todo lo que toca el teléfono se recibe en "d", así se puede probar. */
  function crearControlador(d) {
    const s = {
      lista: [], idx: -1, item: null, gen: 0, saltos: 0, sonando: false, pausado: false,
      cancelarMotor: null, enRed: false, tPausa: 0, texto: '',
    };

    function cambiar(t) { s.texto = t; if (d.alCambiar) d.alCambiar(t); }
    function limpiarMotor() {
      if (s.cancelarMotor) { try { s.cancelarMotor(); } catch (e) { /* nada */ } s.cancelarMotor = null; }
    }

    function esperarRed(item, gen) {
      if (s.gen !== gen) return;
      s.sonando = false;
      cambiar('Sin conexión a internet. Esperando para sintonizar ' + item.nombre + '.');
      if (!s.enRed) {
        s.enRed = true;
        d.avisar('Sin conexión a internet. Esperaré a que vuelva.', { tipo: 'sinconexion', largo: true });
      }
      d.esperar(4000, function () {
        if (s.gen !== gen) return;
        if (d.hayInternet()) {
          s.enRed = false;
          d.avisar('Conexión recuperada. Sintonizando ' + item.nombre, { tipo: 'recuperada' });
          conectar(item, 1, gen);
        } else {
          esperarRed(item, gen);
        }
      });
    }

    function conectar(item, intento, gen) {
      if (s.gen !== gen) return;
      if (!d.hayInternet()) { esperarRed(item, gen); return; }
      limpiarMotor();
      const max = function () { return d.reintentos(); };
      cambiar('Conectando a ' + item.nombre + (intento > 1 ? ', intento ' + intento + ' de ' + max() : '') + '.');
      let listo = false;
      let n = intento;

      function fallar(motivo) {
        if (s.gen !== gen) return;
        s.gen++;
        const g2 = s.gen;
        limpiarMotor();
        s.sonando = false;
        if (!d.hayInternet()) { esperarRed(item, g2); return; }
        if (listo) n = 0;
        if (n < max()) {
          d.avisar(item.nombre + '. Este canal no se puede reproducir. Reintentando, intento ' + (n + 1) + ' de ' + max() + '.',
            { tipo: 'reintento', largo: true, motivo: motivo });
          d.esperar(2500, function () { conectar(item, n + 1, g2); });
        } else {
          s.saltos++;
          d.avisar(item.nombre + ' no funciona después de ' + max() + ' intentos. Paso al siguiente canal.',
            { tipo: 'salto', largo: true, motivo: motivo });
          d.esperar(2500, function () { if (s.gen === g2) saltar(1, true); });
        }
      }

      const h = {
        onListo: function () {
          if (s.gen !== gen) return;
          listo = true;
          s.saltos = 0;
          s.enRed = false;
          s.sonando = true;
          s.pausado = false;
          s.item = item;
          cambiar('Escuchando ' + item.nombre + '.');
          if (d.alSintonizar) d.alSintonizar(item, gen);
        },
        onFallo: function (motivo) { fallar(motivo); },
      };

      const cancel = d.motor(item, h);
      if (s.gen === gen) s.cancelarMotor = cancel;
      else if (typeof cancel === 'function') { try { cancel(); } catch (e) { /* nada */ } }
      d.esperar(20000, function () { if (s.gen === gen && !listo) fallar('tiempo agotado'); });
    }

    function reproducirIdx(i) {
      const item = s.lista[i];
      if (!item) return;
      s.idx = i;
      s.gen++;
      const gen = s.gen;
      limpiarMotor();
      s.sonando = false;
      s.pausado = false;
      cambiar('Sintonizando ' + item.nombre + '.');
      if (d.alCambiarCanal) d.alCambiarCanal(item);
      d.esperar(700, function () { conectar(item, 1, gen); });
    }

    function saltar(delta, auto) {
      const n = s.lista.length;
      if (!n) { d.avisar('Primero elige una lista de canales', {}); return; }
      if (auto && s.saltos >= n) {
        s.gen++;
        limpiarMotor();
        s.item = null;
        s.sonando = false;
        cambiar('');
        if (d.alDetener) d.alDetener();
        d.avisar('Ningún canal de esta lista funciona ahora. Prueba más tarde o elige otra lista.',
          { tipo: 'todosfallan', largo: true });
        return;
      }
      const i = (((s.idx + delta) % n) + n) % n;
      reproducirIdx(i);
    }

    function elegir(lista, i) {
      s.lista = lista;
      s.saltos = 0;
      reproducirIdx(i);
    }

    function detener() {
      s.gen++;
      limpiarMotor();
      s.sonando = false;
      s.pausado = false;
      s.item = null;
      cambiar('');
      if (d.alDetener) d.alDetener();
    }

    function alternarPausa() {
      if (!s.item) { d.avisar('No hay nada sintonizado', {}); return; }
      if (s.sonando) {
        d.pausar();
        s.sonando = false;
        s.pausado = true;
        s.tPausa = d.ahora();
        cambiar('En pausa: ' + s.item.nombre + '.');
        d.avisar('Pausado', {});
      } else if (s.pausado) {
        if (d.ahora() - s.tPausa > 20000) {
          d.avisar('Volviendo a sintonizar en vivo', {});
          s.pausado = false;
          s.gen++;
          conectar(s.item, 1, s.gen);
        } else {
          d.seguir();
          s.sonando = true;
          s.pausado = false;
          cambiar('Escuchando ' + s.item.nombre + '.');
          d.avisar('Continúa', {});
        }
      }
    }

    return {
      elegir: elegir, siguiente: function () { saltar(1, false); }, anterior: function () { saltar(-1, false); },
      detener: detener, alternarPausa: alternarPausa,
      estado: function () { return s; },
    };
  }

  const api = {
    PAISES: PAISES, CATEGORIAS: CATEGORIAS, SERVIDORES_RADIO: SERVIDORES_RADIO,
    limpiar: limpiar, urlsTV: urlsTV, parseM3U: parseM3U, unirListas: unirListas,
    marcarAlternativas: marcarAlternativas, parseRadios: parseRadios, crearControlador: crearControlador,
  };
  root.EstudioCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
