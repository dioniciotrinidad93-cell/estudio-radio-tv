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

  const CODIGOS_PAISES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'.split(' ');
  const HISPANOS = ['MX', 'ES', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'UY', 'BO', 'PY', 'GT', 'CR', 'PA', 'DO', 'SV', 'HN', 'NI', 'CU', 'PR', 'GQ'];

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
  const URL_FREETV = 'https://raw.githubusercontent.com/Free-TV/IPTV/master/playlist.m3u8';

  function limpiar(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[\t\r\n]+/g, ' ').trim();
  }
  function normalizar(s) {
    return String(s === null || s === undefined ? '' : s).toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  }

  /* ---------- países con barra de búsqueda ---------- */
  const _dn = {};
  function nombrePais(cod, idioma) {
    const id = idioma || 'es';
    try {
      if (!_dn[id]) _dn[id] = new Intl.DisplayNames([id], { type: 'region' });
      return _dn[id].of(cod) || cod;
    } catch (e) { return cod; }
  }
  let _lista = null;
  function listaPaises() {
    if (_lista) return _lista;
    _lista = CODIGOS_PAISES.map(function (c) {
      const n = nombrePais(c, 'es');
      return { cod: c, nombre: n, norm: normalizar(n) };
    }).sort(function (a, b) { return a.nombre.localeCompare(b.nombre, 'es'); });
    return _lista;
  }
  function buscarPaises(lista, texto) {
    const t = normalizar(texto);
    if (!t) return lista;
    return lista.filter(function (p) { return p.norm.indexOf(t) >= 0 || p.cod.toLowerCase() === t; });
  }

  /* ---------- listas de televisión ---------- */
  function urlsTV(clave) {
    const u = [];
    const a = function (ruta, fuente) { u.push({ url: BASE_IPTV + ruta, fuente: fuente }); };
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

  function parseM3U(texto, fuente, opciones) {
    const op = opciones || {};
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
          let tipo = 'tv';
          if (op.detectarRadio && (/radio/i.test(grupo) || /\.(mp3|aac|ogg)(\?|$)/i.test(l) || /;stream|icecast|shoutcast/i.test(l))) tipo = 'radio';
          items.push({ tipo: tipo, nombre: nombre, url: l, grupo: grupo, logo: logo, fuente: fuente || '' });
        }
        nombre = null; grupo = ''; logo = '';
      }
    }
    return items;
  }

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

  /* Nombre sin calidad, paréntesis ni señal alternativa, para reconocer el mismo canal */
  function claveCanal(nombre) {
    let n = normalizar(nombre);
    n = n.replace(/\s*-\s*senal alternativa \d+ de \d+$/, '');
    n = n.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ');
    n = n.replace(/\b(hd|fhd|uhd|4k|sd|1080p|720p|480p|360p|576p)\b/g, ' ');
    return n.replace(/[^a-z0-9]+/g, ' ').trim();
  }

  /* Si un mismo canal tiene varias direcciones, las marca como señales alternativas */
  function marcarAlternativas(items) {
    const total = Object.create(null), usados = Object.create(null);
    const clave = function (it) { return claveCanal(it.nombre) || ('url:' + it.url); };
    items.forEach(function (it) { const k = clave(it); total[k] = (total[k] || 0) + 1; });
    return items.map(function (it) {
      const k = clave(it);
      usados[k] = (usados[k] || 0) + 1;
      const copia = Object.assign({}, it);
      copia.clave = k;
      if (total[k] > 1) copia.nombre = it.nombre + ' - señal alternativa ' + usados[k] + ' de ' + total[k];
      return copia;
    });
  }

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

  /* Free-TV agrupa por país con el nombre en inglés */
  const ALIAS_FREETV = {
    US: ['usa', 'united states', 'united states of america'], GB: ['uk', 'united kingdom', 'great britain'],
    KR: ['south korea', 'korea'], CZ: ['czech republic', 'czechia'], DO: ['dominican republic'],
    VE: ['venezuela', 'venezuela, bolivarian republic of'], BO: ['bolivia', 'bolivia, plurinational state of'],
  };
  function nombresFreeTV(cod) {
    const base = [normalizar(nombrePais(cod, 'en'))];
    return base.concat(ALIAS_FREETV[cod] || []);
  }
  function filtrarFreeTV(items, cods) {
    const set = Object.create(null);
    cods.forEach(function (c) { nombresFreeTV(c).forEach(function (n) { set[n] = true; }); });
    return items.filter(function (it) { return set[normalizar(it.grupo)]; })
      .map(function (it) { return Object.assign({}, it, { fuente: 'Free-TV' }); });
  }

  /* ---------- Archivo de Internet: películas y audio de uso libre ---------- */
  const ARCHIVO_CATEGORIAS = [
    ['Películas completas', 'mediatype:movies AND collection:feature_films', 'video'],
    ['Cine mudo', 'mediatype:movies AND collection:silent_films', 'video'],
    ['Ciencia ficción', 'mediatype:movies AND collection:feature_films AND subject:("science fiction")', 'video'],
    ['Terror clásico', 'mediatype:movies AND collection:feature_films AND subject:horror', 'video'],
    ['Dibujos animados clásicos', 'mediatype:movies AND collection:classic_cartoons', 'video'],
    ['Documentales', 'mediatype:movies AND subject:documentary', 'video'],
    ['Noticieros y archivo histórico', 'mediatype:movies AND collection:newsandpublicaffairs', 'video'],
    ['Radioteatro y radionovelas', 'mediatype:audio AND collection:oldtimeradio', 'audio'],
  ];
  function consultaLimpia(t) { return limpiar(t).replace(/["():\[\]{}^~*?\\\/]/g, ' ').replace(/\s+/g, ' ').trim(); }
  function archivoQuery(cat, texto, espanol) {
    let q = '(' + cat[1] + ')';
    if (espanol) q += ' AND (language:Spanish OR language:spa OR language:es)';
    const t = consultaLimpia(texto);
    if (t) q += ' AND (title:(' + t + ') OR subject:(' + t + '))';
    return q;
  }
  function archivoUrl(q, pagina) {
    return 'https://archive.org/advancedsearch.php?q=' + encodeURIComponent(q) +
      '&fl%5B%5D=identifier&fl%5B%5D=title&fl%5B%5D=year&sort%5B%5D=downloads+desc&rows=60&page=' + (pagina || 1) + '&output=json';
  }
  function parseArchivo(json, tipo) {
    const docs = (json && json.response && json.response.docs) || [];
    return docs.filter(function (d) { return d.identifier; }).map(function (d) {
      const t = Array.isArray(d.title) ? d.title[0] : d.title;
      return {
        tipo: tipo === 'audio' ? 'audio' : 'pelicula', vod: true, id: d.identifier, kind: tipo,
        nombre: limpiar(t) || d.identifier, detalle: d.year ? String(d.year) : '', grupo: '', fuente: 'Archivo de Internet',
      };
    });
  }
  function archivosDe(meta, id, tipo) {
    const files = (meta && meta.files) || [];
    let cand;
    if (tipo === 'audio') {
      cand = files.filter(function (f) { return /\.mp3$/i.test(f.name) && !/_64kb|sample/i.test(f.name); });
    } else {
      const mp4 = files.filter(function (f) { return /\.mp4$/i.test(f.name) && !/_thumb/i.test(f.name); });
      const h264 = mp4.filter(function (f) { return /h\.?264/i.test(f.format || ''); });
      cand = h264.length ? h264 : mp4;
      if (!cand.length) cand = files.filter(function (f) { return /\.ogv$/i.test(f.name); });
    }
    cand.sort(function (a, b) { return a.name.localeCompare(b.name); });
    return cand.map(function (f) {
      return {
        nombre: f.name.replace(/\.[^.]+$/, ''), tam: Number(f.size) || 0,
        url: 'https://archive.org/download/' + encodeURIComponent(id) + '/' + f.name.split('/').map(encodeURIComponent).join('/'),
      };
    });
  }

  /* ---------- podcasts ---------- */
  function itunesUrl(texto, cc) {
    return 'https://itunes.apple.com/search?media=podcast&entity=podcast&limit=40&country=' + (cc || 'MX') + '&term=' + encodeURIComponent(texto);
  }
  function parseITunes(json) {
    return ((json && json.results) || []).filter(function (r) { return r.feedUrl; }).map(function (r) {
      return { tipo: 'podcast', nombre: limpiar(r.collectionName), grupo: limpiar(r.artistName), logo: r.artworkUrl100 || '', feed: r.feedUrl, url: r.feedUrl };
    });
  }
  function decodificarXml(s) {
    return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'")
      .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(Number(n)); }).replace(/&amp;/g, '&');
  }
  function etiqueta(bloque, nombre) {
    const m = bloque.match(new RegExp('<' + nombre + '[^>]*>([\\s\\S]*?)</' + nombre + '>', 'i'));
    return m ? limpiar(decodificarXml(m[1])) : '';
  }
  function parseRSS(xml) {
    const out = [];
    const bloques = String(xml || '').split(/<item[\s>]/i).slice(1);
    bloques.forEach(function (b) {
      const m = b.match(/<enclosure\b[^>]*?\burl=["']([^"']+)["']/i);
      if (!m) return;
      const url = decodificarXml(m[1]);
      const titulo = etiqueta(b, 'title') || 'Episodio';
      const fecha = etiqueta(b, 'pubDate').replace(/^\w+,\s*/, '').replace(/\s+\d\d:\d\d:\d\d.*$/, '');
      const dur = etiqueta(b, 'itunes:duration');
      out.push({
        tipo: 'audio', vod: true, nombre: titulo, url: url, clave: 'pod:' + url,
        detalle: [fecha, dur].filter(Boolean).join(' · '), grupo: '', orden: 'nuevo-primero',
      });
    });
    return out;
  }

  /* ---------- ecualizador ---------- */
  const EQ_PRESETS = [
    ['normal', 'Normal'], ['voz', 'Voz clara, para noticias'], ['graves', 'Graves potentes'],
    ['brillante', 'Brillante'], ['noche', 'Noche suave'], ['am', 'Radio AM, solo voz'], ['musica', 'Música, en forma de V'],
  ];
  function curvaEq(id, f) {
    switch (id) {
      case 'voz': return f < 150 ? -0.5 : f < 500 ? -0.1 : f < 4500 ? 0.6 : 0;
      case 'graves': return f < 250 ? 0.8 : f < 1000 ? 0.2 : -0.2;
      case 'brillante': return f < 500 ? -0.2 : f < 3000 ? 0.1 : 0.7;
      case 'noche': return f < 100 ? -0.2 : f < 3000 ? 0 : -0.6;
      case 'am': return f < 200 ? -0.8 : f < 400 ? -0.2 : f < 3500 ? 0.5 : -0.7;
      case 'musica': return f < 250 ? 0.6 : f < 1500 ? -0.3 : f < 4000 ? 0 : 0.6;
      default: return 0;
    }
  }
  function nivelesEq(id, freqs, min, max) {
    return freqs.map(function (f) {
      const c = curvaEq(id, f);
      return Math.round(c * (c >= 0 ? max : -min));
    });
  }

  /* ---------- actualizaciones de la app ---------- */
  function versionTexto(v) { return String(v || '').replace(/^v/i, '').trim(); }
  function compararVersiones(a, b) {
    const pa = versionTexto(a).split('.').map(function (n) { return parseInt(n, 10) || 0; });
    const pb = versionTexto(b).split('.').map(function (n) { return parseInt(n, 10) || 0; });
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const d = (pa[i] || 0) - (pb[i] || 0);
      if (d) return d;
    }
    return 0;
  }
  function parseRelease(json) {
    const apk = ((json && json.assets) || []).filter(function (a) { return /\.apk$/i.test(a.name || ''); })[0];
    return {
      version: versionTexto(json && json.tag_name), notas: String((json && json.body) || '').trim(),
      url: apk ? apk.browser_download_url : '', pagina: (json && json.html_url) || '',
    };
  }


  /* ---------- fútbol de hoy (TheSportsDB) ---------- */
  function dosDigitos(n) { return (n < 10 ? '0' : '') + n; }
  function fechaLocalISO(d) {
    const x = d || new Date();
    return x.getFullYear() + '-' + dosDigitos(x.getMonth() + 1) + '-' + dosDigitos(x.getDate());
  }
  function horaLocal(ts) {
    const d = new Date(ts);
    return dosDigitos(d.getHours()) + ':' + dosDigitos(d.getMinutes());
  }
  function urlPartidos(fecha) {
    return 'https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d=' + fecha + '&s=Soccer';
  }
  function parseEventosDia(json) {
    const ev = (json && json.events) || [];
    const out = ev.map(function (e) {
      let ts = NaN;
      if (e.strTimestamp) ts = Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(e.strTimestamp) ? e.strTimestamp : e.strTimestamp + 'Z');
      if (isNaN(ts) && e.dateEvent && e.strTime) ts = Date.parse(e.dateEvent + 'T' + e.strTime + 'Z');
      return {
        liga: limpiar(e.strLeague), local: limpiar(e.strHomeTeam), visita: limpiar(e.strAwayTeam),
        estado: limpiar(e.strStatus), ts: isNaN(ts) ? null : ts,
      };
    }).filter(function (e) { return e.local && e.visita; });
    out.sort(function (a, b) { return (a.ts || 0) - (b.ts || 0); });
    return out;
  }
  function textoPartido(p) {
    let est = '';
    if (/finished|^ft$|full time/i.test(p.estado)) est = ', terminado';
    else if (/postponed|cancel|abandon/i.test(p.estado)) est = ', aplazado o cancelado';
    return (p.ts ? horaLocal(p.ts) : 'sin hora') + ', ' + p.local + ' contra ' + p.visita + (p.liga ? ', ' + p.liga : '') + est;
  }

  /* ---------- emisoras propias y resumen de escucha ---------- */
  function emisoraM3U(nombre, url, tipo) {
    const n = limpiar(nombre).replace(/,/g, ' ');
    return '#EXTINF:-1 group-title="' + (tipo === 'tv' ? 'TV' : 'Radio') + '",' + n + '\n' + limpiar(url);
  }
  function urlValida(u) { return /^https?:\/\/[^\s]+\.[^\s]+$/i.test(String(u || '').trim()); }

  function acumularTiempo(stats, clave, nombre, minutos, fecha) {
    stats.dias = stats.dias || {};
    stats.canales = stats.canales || {};
    stats.dias[fecha] = (stats.dias[fecha] || 0) + minutos;
    const c = stats.canales[clave] || (stats.canales[clave] = { nombre: nombre, min: 0 });
    c.nombre = nombre;
    c.min += minutos;
    return stats;
  }
  function resumenStats(stats, hoy) {
    const dias = (stats && stats.dias) || {};
    const d0 = Date.parse(hoy + 'T12:00:00Z');
    const dia = function (k) { return new Date(d0 - k * 86400000).toISOString().slice(0, 10); };
    let semana = 0;
    for (let k = 0; k < 7; k++) semana += dias[dia(k)] || 0;
    let racha = 0;
    let k = dias[dia(0)] > 0 ? 0 : 1;
    while (dias[dia(k)] > 0) { racha++; k++; }
    let total = 0;
    Object.keys(dias).forEach(function (f) { total += dias[f]; });
    const top = Object.keys((stats && stats.canales) || {}).map(function (c) { return stats.canales[c]; })
      .sort(function (a, b) { return b.min - a.min; }).slice(0, 5);
    return { hoy: dias[hoy] || 0, semana: semana, total: total, racha: racha, top: top };
  }
  function duracionTexto(min) {
    if (min < 60) return Math.round(min) + ' minutos';
    return (Math.round(min / 6) / 10) + ' horas';
  }
  function textoResumen(r) {
    const l = ['Mi resumen en Estudio Radio y TV',
      'Hoy: ' + duracionTexto(r.hoy), 'Esta semana: ' + duracionTexto(r.semana), 'En total: ' + duracionTexto(r.total),
      'Racha: ' + r.racha + (r.racha === 1 ? ' día' : ' días') + ' seguidos'];
    if (r.top.length) {
      l.push('Lo que más escucho:');
      r.top.forEach(function (c, i) { l.push((i + 1) + '. ' + c.nombre + ', ' + duracionTexto(c.min)); });
    }
    return l.join('\n');
  }

  const PASOS_RECORRIDO = [
    'Bienvenido. La pantalla tiene tres zonas. Arriba, lo que suena y si hay conexión. En el centro, el menú. Abajo, los controles Anterior, Pausar, Siguiente y Detener.',
    'Para escuchar una radio, toca Radios del país, elige una y espera. Si no funciona, la app reintenta y pasa sola a la siguiente.',
    'Para ver televisión, toca Televisión del país o Deportes y fútbol. En Ahora suena puedes ocultar el video y quedarte solo con el audio.',
    'Para cambiar de país, toca Buscar por país, escribe el nombre y elige radios o televisión de ese país.',
    'Guarda lo que te guste con Agregar a favoritas. Las primeras cuatro aparecen en el inicio como acceso rápido.',
    'Ajusta el sonido en Ecualizador. Hay estilos listos, como voz clara para noticias o graves potentes.',
    'Si falta una emisora, agrégala en Mis emisoras y envíala al grupo de WhatsApp para que todos la reciban.',
    'En Ajustes puedes agrandar la letra, cambiar los colores, activar el modo simple y buscar actualizaciones. Fin del recorrido.',
  ];

  /* ---------- controlador de reproducción ---------- */
  function crearControlador(d) {
    const s = {
      lista: [], idx: -1, item: null, gen: 0, saltos: 0, sonando: false, pausado: false,
      cancelarMotor: null, enRed: false, tPausa: 0, texto: '', probadas: {},
    };

    function cambiar(t) { s.texto = t; if (d.alCambiar) d.alCambiar(t); }
    function limpiarMotor() {
      if (s.cancelarMotor) { try { s.cancelarMotor(); } catch (e) { /* nada */ } s.cancelarMotor = null; }
    }

    function buscarAlterna(item) {
      if (!item.clave) return -1;
      const mapa = s.probadas[item.clave] || (s.probadas[item.clave] = {});
      mapa[s.idx] = true;
      for (let i = 0; i < s.lista.length; i++) {
        const x = s.lista[i];
        if (i !== s.idx && x.clave === item.clave && !mapa[i]) return i;
      }
      return -1;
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
          return;
        }
        const alt = buscarAlterna(item);
        if (alt >= 0) {
          d.avisar(item.nombre + ' no responde. Probando otra señal del mismo canal.', { tipo: 'alterna', largo: true, motivo: motivo });
          d.esperar(1500, function () { if (s.gen === g2) reproducirIdx(alt, true); });
          return;
        }
        s.saltos++;
        d.avisar(item.nombre + ' no funciona después de ' + max() + ' intentos. Paso al siguiente canal.',
          { tipo: 'salto', largo: true, motivo: motivo });
        d.esperar(2500, function () { if (s.gen === g2) saltar(1, true); });
      }

      const h = {
        onListo: function () {
          if (s.gen !== gen) return;
          listo = true;
          s.saltos = 0;
          s.enRed = false;
          s.probadas = {};
          s.sonando = true;
          s.pausado = false;
          s.item = item;
          cambiar('Escuchando ' + item.nombre + '.');
          if (d.alSintonizar) d.alSintonizar(item, gen);
        },
        onFallo: function (motivo) { fallar(motivo); },
        onFin: function () {
          if (s.gen !== gen) return;
          s.sonando = false;
          cambiar('Terminó ' + item.nombre + '.');
          if (d.alTerminar) d.alTerminar(item);
        },
      };

      const cancel = d.motor(item, h);
      if (s.gen === gen) s.cancelarMotor = cancel;
      else if (typeof cancel === 'function') { try { cancel(); } catch (e) { /* nada */ } }
      d.esperar(20000, function () { if (s.gen === gen && !listo) fallar('tiempo agotado'); });
    }

    function reproducirIdx(i, auto) {
      const item = s.lista[i];
      if (!item) return;
      s.idx = i;
      if (!auto) s.probadas = {};
      s.gen++;
      const gen = s.gen;
      limpiarMotor();
      s.sonando = false;
      s.pausado = false;
      cambiar('Sintonizando ' + item.nombre + '.');
      if (d.alCambiarCanal && !item.vod) d.alCambiarCanal(item);
      d.esperar(item.vod ? 50 : 700, function () { conectar(item, 1, gen); });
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
      reproducirIdx(i, false);
    }

    function elegir(lista, i) {
      s.lista = lista;
      s.saltos = 0;
      s.probadas = {};
      reproducirIdx(i, false);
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
        if (!s.item.vod && d.ahora() - s.tPausa > 20000) {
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
    PAISES: PAISES, CODIGOS_PAISES: CODIGOS_PAISES, HISPANOS: HISPANOS, CATEGORIAS: CATEGORIAS,
    SERVIDORES_RADIO: SERVIDORES_RADIO, URL_FREETV: URL_FREETV, ARCHIVO_CATEGORIAS: ARCHIVO_CATEGORIAS, EQ_PRESETS: EQ_PRESETS,
    limpiar: limpiar, normalizar: normalizar, nombrePais: nombrePais, listaPaises: listaPaises, buscarPaises: buscarPaises,
    urlsTV: urlsTV, parseM3U: parseM3U, unirListas: unirListas, claveCanal: claveCanal, marcarAlternativas: marcarAlternativas,
    parseRadios: parseRadios, filtrarFreeTV: filtrarFreeTV, nombresFreeTV: nombresFreeTV,
    archivoQuery: archivoQuery, archivoUrl: archivoUrl, parseArchivo: parseArchivo, archivosDe: archivosDe,
    itunesUrl: itunesUrl, parseITunes: parseITunes, parseRSS: parseRSS,
    curvaEq: curvaEq, nivelesEq: nivelesEq,
    fechaLocalISO: fechaLocalISO, horaLocal: horaLocal, urlPartidos: urlPartidos, parseEventosDia: parseEventosDia, textoPartido: textoPartido,
    emisoraM3U: emisoraM3U, urlValida: urlValida, acumularTiempo: acumularTiempo, resumenStats: resumenStats, textoResumen: textoResumen,
    PASOS_RECORRIDO: PASOS_RECORRIDO,
    versionTexto: versionTexto, compararVersiones: compararVersiones, parseRelease: parseRelease,
    crearControlador: crearControlador,
  };
  root.EstudioCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
