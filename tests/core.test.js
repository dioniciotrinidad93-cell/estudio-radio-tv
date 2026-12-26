/* Pruebas de la lógica: node tests/core.test.js */
const assert = require('assert');
const C = require('../app/src/main/assets/web/core.js');

let hechas = 0;
function prueba(nombre, fn) {
  try { fn(); hechas++; console.log('ok   - ' + nombre); }
  catch (e) { console.error('FALLA - ' + nombre + '\n' + e.stack); process.exitCode = 1; }
}

prueba('urlsTV para un país incluye país, español, noticias, música y deportes', () => {
  const u = C.urlsTV('mx').map(x => x.url.replace('https://iptv-org.github.io/iptv/', ''));
  assert.deepStrictEqual(u, ['countries/mx.m3u', 'regions/hispam.m3u', 'languages/spa.m3u',
    'categories/news.m3u', 'categories/music.m3u', 'categories/sports.m3u']);
});
prueba('urlsTV para categorías y deportes', () => {
  assert.strictEqual(C.urlsTV('cat_kids')[0].url.endsWith('categories/kids.m3u'), true);
  assert.strictEqual(C.urlsTV('sports').length, 3);
  assert.strictEqual(C.urlsTV('spa').length, 2);
});
prueba('parseM3U lee nombre, grupo, logo y dirección', () => {
  const t = '#EXTM3U\n#EXTINF:-1 tvg-id="A" tvg-logo="https://x/logo.png" group-title="Noticias",Canal Uno\n#EXTVLCOPT:http-referrer=x\nhttps://a.com/uno.m3u8\n#EXTINF:-1 group-title="Música",Canal Dos\nhttp://b.com/dos.m3u8\n#EXTINF:-1,\nhttps://c.com/sin-nombre.m3u8\n';
  const r = C.parseM3U(t, 'Prueba');
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].nombre, 'Canal Uno');
  assert.strictEqual(r[0].grupo, 'Noticias');
  assert.strictEqual(r[0].logo, 'https://x/logo.png');
  assert.strictEqual(r[1].url, 'http://b.com/dos.m3u8');
  assert.strictEqual(r[1].fuente, 'Prueba');
});
prueba('unirListas quita repetidos y marcarAlternativas numera', () => {
  const a = [{ nombre: 'Canal A', url: 'u1' }, { nombre: 'Canal B', url: 'u2' }];
  const b = [{ nombre: 'canal a', url: 'u3' }, { nombre: 'Canal B', url: 'u2' }];
  const j = C.unirListas([a, b]);
  assert.strictEqual(j.length, 3);
  const m = C.marcarAlternativas(j);
  assert.strictEqual(m[0].nombre, 'Canal A - señal alternativa 1 de 2');
  assert.strictEqual(m[2].nombre, 'canal a - señal alternativa 2 de 2');
  assert.strictEqual(m[1].nombre, 'Canal B');
});
prueba('parseRadios quita repetidos y vacíos', () => {
  const r = C.parseRadios([
    { name: ' Radio 1 ', url_resolved: 'http://r1', codec: 'MP3', bitrate: 128, tags: 'pop', favicon: 'f' },
    { name: 'Radio 1 copia', url_resolved: 'http://r1' },
    { name: '', url: 'http://vacio' },
    { name: 'Radio 2', url: 'http://r2', codec: 'AAC', bitrate: 0 },
  ]);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].detalle, 'MP3 128k');
  assert.strictEqual(r[1].detalle, 'AAC');
});

/* ---- Simulador de tiempo y de motor para el controlador ---- */
function armar(config) {
  let ahora = 0;
  const cola = [];
  const avisos = [];
  const motorLlamadas = [];
  const manejadores = [];
  const red = { hay: true };
  const d = {
    hayInternet: () => red.hay,
    reintentos: () => config.reint || 3,
    ahora: () => ahora,
    avisar: (t, o) => avisos.push({ t, tipo: (o || {}).tipo }),
    esperar: (ms, fn) => { const x = { cuando: ahora + ms, fn, vivo: true }; cola.push(x); return () => { x.vivo = false; }; },
    pausar: () => {}, seguir: () => {},
    motor: (item, h) => {
      motorLlamadas.push(item.nombre);
      manejadores.push(h);
      const comp = config.canales[item.nombre] || 'falla';
      let vivo = true;
      if (comp === 'ok') setTimeout0(() => vivo && h.onListo());
      else if (comp === 'falla') setTimeout0(() => vivo && h.onFallo('error'));
      else if (comp === 'colgado') { /* no responde nunca */ }
      return () => { vivo = false; };
    },
  };
  // el motor responde "enseguida" (al siguiente paso de tiempo de 1 ms)
  function setTimeout0(fn) { cola.push({ cuando: ahora + 1, fn, vivo: true }); }
  function avanzar(ms) {
    const limite = ahora + ms;
    for (;;) {
      cola.sort((a, b) => a.cuando - b.cuando);
      const sig = cola.find(x => x.vivo && x.cuando <= limite);
      if (!sig) break;
      sig.vivo = false;
      ahora = Math.max(ahora, sig.cuando);
      sig.fn();
    }
    ahora = limite;
  }
  const ctrl = C.crearControlador(d);
  return { ctrl, avanzar, avisos, motorLlamadas, red, manejadores };
}
const lista = (...n) => n.map(x => ({ tipo: 'radio', nombre: x, url: 'http://' + x }));

prueba('un canal que funciona se sintoniza sin reintentos', () => {
  const t = armar({ canales: { A: 'ok' } });
  t.ctrl.elegir(lista('A'), 0);
  t.avanzar(2000);
  assert.strictEqual(t.ctrl.estado().sonando, true);
  assert.deepStrictEqual(t.motorLlamadas, ['A']);
});
prueba('un canal que falla se reintenta 3 veces y luego pasa al siguiente', () => {
  const t = armar({ reint: 3, canales: { A: 'falla', B: 'ok' } });
  t.ctrl.elegir(lista('A', 'B'), 0);
  t.avanzar(60000);
  assert.deepStrictEqual(t.motorLlamadas, ['A', 'A', 'A', 'B']);
  assert.strictEqual(t.ctrl.estado().item.nombre, 'B');
  assert.strictEqual(t.avisos.filter(a => a.tipo === 'reintento').length, 2);
  assert.strictEqual(t.avisos.filter(a => a.tipo === 'salto').length, 1);
});
prueba('con 1 reintento pasa al siguiente enseguida', () => {
  const t = armar({ reint: 1, canales: { A: 'falla', B: 'ok' } });
  t.ctrl.elegir(lista('A', 'B'), 0);
  t.avanzar(30000);
  assert.deepStrictEqual(t.motorLlamadas, ['A', 'B']);
});
prueba('un canal colgado se descarta por tiempo agotado', () => {
  const t = armar({ reint: 2, canales: { A: 'colgado', B: 'ok' } });
  t.ctrl.elegir(lista('A', 'B'), 0);
  t.avanzar(120000);
  assert.deepStrictEqual(t.motorLlamadas, ['A', 'A', 'B']);
  assert.strictEqual(t.ctrl.estado().item.nombre, 'B');
});
prueba('si ningún canal funciona se detiene y lo avisa', () => {
  const t = armar({ reint: 2, canales: { A: 'falla', B: 'falla', C: 'falla' } });
  t.ctrl.elegir(lista('A', 'B', 'C'), 0);
  t.avanzar(300000);
  assert.strictEqual(t.avisos.some(a => a.tipo === 'todosfallan'), true);
  assert.strictEqual(t.ctrl.estado().sonando, false);
  const antes = t.motorLlamadas.length;
  t.avanzar(300000);
  assert.strictEqual(t.motorLlamadas.length, antes);
});
prueba('sin conexión espera y no cuenta fallos; al volver sintoniza el mismo canal', () => {
  const t = armar({ reint: 3, canales: { A: 'ok', B: 'ok' } });
  t.red.hay = false;
  t.ctrl.elegir(lista('A', 'B'), 0);
  t.avanzar(30000);
  assert.strictEqual(t.motorLlamadas.length, 0);
  assert.strictEqual(t.avisos.filter(a => a.tipo === 'sinconexion').length, 1);
  t.red.hay = true;
  t.avanzar(10000);
  assert.deepStrictEqual(t.motorLlamadas, ['A']);
  assert.strictEqual(t.avisos.some(a => a.tipo === 'recuperada'), true);
  assert.strictEqual(t.ctrl.estado().sonando, true);
});
prueba('si se cae el internet con el canal sonando, espera y reconecta sin saltar', () => {
  const t = armar({ reint: 3, canales: { A: 'ok', B: 'ok' } });
  t.ctrl.elegir(lista('A', 'B'), 0);
  t.avanzar(2000);
  assert.strictEqual(t.ctrl.estado().sonando, true);
  t.red.hay = false;
  t.manejadores[t.manejadores.length - 1].onFallo('error');   // el motor se queja por la caída
  t.avanzar(20000);
  assert.deepStrictEqual(t.motorLlamadas, ['A']);              // no reintenta ni salta sin red
  assert.strictEqual(t.avisos.filter(a => a.tipo === 'sinconexion').length, 1);
  assert.strictEqual(t.avisos.some(a => a.tipo === 'salto' || a.tipo === 'reintento'), false);
  t.red.hay = true;
  t.avanzar(10000);
  assert.deepStrictEqual(t.motorLlamadas, ['A', 'A']);         // vuelve al mismo canal
  assert.strictEqual(t.ctrl.estado().item.nombre, 'A');
  assert.strictEqual(t.ctrl.estado().sonando, true);
});
prueba('un fallo a mitad de reproducción reinicia los reintentos del mismo canal', () => {
  const t = armar({ reint: 3, canales: { A: 'ok' } });
  t.ctrl.elegir(lista('A'), 0);
  t.avanzar(2000);
  t.manejadores[t.manejadores.length - 1].onFallo('sin datos');
  t.avanzar(10000);
  assert.deepStrictEqual(t.motorLlamadas, ['A', 'A']);
  assert.strictEqual(t.ctrl.estado().sonando, true);
});
prueba('siguiente y anterior dan la vuelta a la lista', () => {
  const t = armar({ canales: { A: 'ok', B: 'ok', C: 'ok' } });
  t.ctrl.elegir(lista('A', 'B', 'C'), 0);
  t.avanzar(2000);
  t.ctrl.anterior();
  t.avanzar(2000);
  assert.strictEqual(t.ctrl.estado().item.nombre, 'C');
  t.ctrl.siguiente();
  t.avanzar(2000);
  assert.strictEqual(t.ctrl.estado().item.nombre, 'A');
});
prueba('pausar y seguir; después de 20 s vuelve a sintonizar en vivo', () => {
  const t = armar({ canales: { A: 'ok' } });
  t.ctrl.elegir(lista('A'), 0);
  t.avanzar(2000);
  t.ctrl.alternarPausa();
  assert.strictEqual(t.ctrl.estado().sonando, false);
  t.avanzar(5000);
  t.ctrl.alternarPausa();
  assert.strictEqual(t.ctrl.estado().sonando, true);
  assert.deepStrictEqual(t.motorLlamadas, ['A']);
  t.ctrl.alternarPausa();
  t.avanzar(25000);
  t.ctrl.alternarPausa();
  t.avanzar(2000);
  assert.deepStrictEqual(t.motorLlamadas, ['A', 'A']);
});


/* ---------- pruebas nuevas ---------- */
prueba('claveCanal ignora calidad, paréntesis y señal alternativa', () => {
  assert.strictEqual(C.claveCanal('Televen HD (720p) - señal alternativa 2 de 3'), 'televen');
  assert.strictEqual(C.claveCanal('Globovisión [Not 24/7]'), 'globovision');
});
prueba('marcarAlternativas agrupa por clave y guarda clave en cada canal', () => {
  const r = C.marcarAlternativas([{ nombre: 'Venevisión HD', url: 'a' }, { nombre: 'Venevisión', url: 'b' }, { nombre: 'VTV', url: 'c' }]);
  assert.strictEqual(r[0].clave, 'venevision');
  assert.strictEqual(r[0].clave, r[1].clave);
  assert.strictEqual(r[2].nombre, 'VTV');
});
prueba('parseM3U puede detectar radios en listas mezcladas', () => {
  const t = '#EXTM3U\n#EXTINF:-1 group-title="Radio",Radio Uno\nhttp://x.com/stream.mp3\n#EXTINF:-1 group-title="TV",Canal Dos\nhttp://x.com/dos.m3u8\n';
  const r = C.parseM3U(t, 'Comunidad', { detectarRadio: true });
  assert.deepStrictEqual(r.map(x => x.tipo), ['radio', 'tv']);
});
prueba('si un canal falla, prueba otra señal del mismo canal antes de pasar al siguiente', () => {
  const t = armar({ reint: 2, canales: { 'A uno': 'falla', 'A dos': 'ok', B: 'ok' } });
  const l = [{ tipo: 'tv', nombre: 'A uno', url: 'u1', clave: 'a' }, { tipo: 'tv', nombre: 'A dos', url: 'u2', clave: 'a' }, { tipo: 'tv', nombre: 'B', url: 'u3', clave: 'b' }];
  t.ctrl.elegir(l, 0);
  t.avanzar(60000);
  assert.deepStrictEqual(t.motorLlamadas, ['A uno', 'A uno', 'A dos']);
  assert.strictEqual(t.avisos.filter(a => a.tipo === 'alterna').length, 1);
  assert.strictEqual(t.avisos.some(a => a.tipo === 'salto'), false);
  assert.strictEqual(t.ctrl.estado().item.nombre, 'A dos');
});
prueba('si fallan todas las señales del canal, pasa al siguiente canal', () => {
  const t = armar({ reint: 1, canales: { 'A uno': 'falla', 'A dos': 'falla', B: 'ok' } });
  const l = [{ tipo: 'tv', nombre: 'A uno', url: 'u1', clave: 'a' }, { tipo: 'tv', nombre: 'A dos', url: 'u2', clave: 'a' }, { tipo: 'tv', nombre: 'B', url: 'u3', clave: 'b' }];
  t.ctrl.elegir(l, 0);
  t.avanzar(60000);
  assert.deepStrictEqual(t.motorLlamadas, ['A uno', 'A dos', 'B']);
  assert.strictEqual(t.avisos.filter(a => a.tipo === 'salto').length, 1);
});
prueba('contenido grabado: al terminar no reintenta y avisa con alTerminar', () => {
  let terminado = null;
  let ahora = 0;
  const cola = [];
  const manejadores = [];
  const ctrl = C.crearControlador({
    hayInternet: () => true, reintentos: () => 3, ahora: () => ahora, avisar: () => {},
    esperar: (ms, fn) => { cola.push({ c: ahora + ms, fn }); return () => {}; },
    pausar() {}, seguir() {}, motor: (it, h) => { manejadores.push(h); setTimeout0(() => h.onListo()); return () => {}; },
    alTerminar: it => { terminado = it.nombre; },
  });
  function setTimeout0(fn) { cola.push({ c: ahora + 1, fn }); }
  function avanzar(ms) { const lim = ahora + ms; for (;;) { cola.sort((a, b) => a.c - b.c); const i = cola.findIndex(x => x.c <= lim); if (i < 0) break; const x = cola.splice(i, 1)[0]; ahora = Math.max(ahora, x.c); x.fn(); } ahora = lim; }
  ctrl.elegir([{ tipo: 'pelicula', vod: true, nombre: 'Peli', url: 'u' }], 0);
  avanzar(2000);
  assert.strictEqual(ctrl.estado().sonando, true);
  ctrl.alternarPausa();
  avanzar(60000);
  ctrl.alternarPausa();                          // pasado más de 20 s: no vuelve a conectar, solo sigue
  assert.strictEqual(manejadores.length, 1);
  assert.strictEqual(ctrl.estado().sonando, true);
  manejadores[0].onFin();
  assert.strictEqual(terminado, 'Peli');
  assert.strictEqual(manejadores.length, 1);
});
prueba('archivoQuery y archivoUrl arman la búsqueda', () => {
  const q = C.archivoQuery(C.ARCHIVO_CATEGORIAS[0], 'El "gran" (viaje)', true);
  assert.ok(q.indexOf('language:Spanish') > 0);
  assert.ok(q.indexOf('title:(El gran viaje)') > 0);
  assert.ok(C.archivoUrl(q, 2).indexOf('page=2') > 0);
});
prueba('parseArchivo y archivosDe eligen archivos reproducibles', () => {
  const r = C.parseArchivo({ response: { docs: [{ identifier: 'peli1', title: 'Una peli', year: 1950 }, { title: 'sin id' }] } }, 'video');
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].tipo, 'pelicula');
  const a = C.archivosDe({ files: [
    { name: 'peli1.mp4', format: 'h.264', size: '1000' }, { name: 'peli1_512kb.mp4', format: '512Kb MPEG4' }, { name: 'peli1_thumb.mp4', format: 'x' },
    { name: 'peli1.ogv', format: 'Ogg Video' }] }, 'peli1', 'video');
  assert.strictEqual(a.length, 1);
  assert.strictEqual(a[0].url, 'https://archive.org/download/peli1/peli1.mp4');
  const au = C.archivosDe({ files: [{ name: 'cap 2.mp3' }, { name: 'cap 1.mp3' }] }, 'radio1', 'audio');
  assert.deepStrictEqual(au.map(x => x.nombre), ['cap 1', 'cap 2']);
  assert.strictEqual(au[0].url, 'https://archive.org/download/radio1/cap%201.mp3');
});
prueba('parseITunes y parseRSS leen podcasts', () => {
  const p = C.parseITunes({ results: [{ collectionName: 'Mi podcast', artistName: 'Ana', feedUrl: 'https://f/rss', artworkUrl100: 'x' }, { collectionName: 'sin feed' }] });
  assert.strictEqual(p.length, 1);
  const xml = '<rss><channel><item><title><![CDATA[Episodio &amp; uno]]></title><pubDate>Mon, 02 Feb 2026 10:00:00 +0000</pubDate>' +
    '<enclosure type="audio/mpeg" url="https://a.com/1.mp3?x=1&amp;y=2" length="1"/><itunes:duration>12:30</itunes:duration></item>' +
    '<item><title>Sin audio</title></item></channel></rss>';
  const e = C.parseRSS(xml);
  assert.strictEqual(e.length, 1);
  assert.strictEqual(e[0].url, 'https://a.com/1.mp3?x=1&y=2');
  assert.strictEqual(e[0].nombre, 'Episodio & uno');
  assert.strictEqual(e[0].detalle, '02 Feb 2026 · 12:30');
});
prueba('países: hay más de 240, se busca sin acentos y por código', () => {
  const l = C.listaPaises();
  assert.ok(l.length > 240);
  assert.deepStrictEqual(C.buscarPaises(l, 'VENEZ').map(p => p.cod), ['VE']);
  assert.deepStrictEqual(C.buscarPaises(l, 'panama').map(p => p.cod), ['PA']);
  assert.ok(C.buscarPaises(l, 'mx').some(p => p.cod === 'MX'));
});
prueba('filtrarFreeTV elige por nombre de país en inglés', () => {
  const items = [{ nombre: 'A', grupo: 'Venezuela' }, { nombre: 'B', grupo: 'Mexico' }, { nombre: 'C', grupo: 'USA' }];
  assert.deepStrictEqual(C.filtrarFreeTV(items, ['VE']).map(x => x.nombre), ['A']);
  assert.deepStrictEqual(C.filtrarFreeTV(items, ['US', 'MX']).map(x => x.nombre), ['B', 'C']);
});
prueba('ecualizador: los niveles respetan los límites de la banda', () => {
  C.EQ_PRESETS.forEach(p => {
    const n = C.nivelesEq(p[0], [60, 230, 910, 3600, 14000], -1500, 1500);
    n.forEach(v => assert.ok(v >= -1500 && v <= 1500));
  });
  assert.deepStrictEqual(C.nivelesEq('normal', [60, 230], -1500, 1500), [0, 0]);
  assert.ok(C.nivelesEq('graves', [60, 14000], -1500, 1500)[0] > 0);
});
prueba('versiones: compara y lee la publicación de GitHub', () => {
  assert.ok(C.compararVersiones('v1.10', '1.9') > 0);
  assert.ok(C.compararVersiones('1.2', '1.2.0') === 0);
  assert.ok(C.compararVersiones('1.1', 'v1.2') < 0);
  const r = C.parseRelease({ tag_name: 'v1.3', body: ' Novedades ', html_url: 'h', assets: [{ name: 'x.zip', browser_download_url: 'z' }, { name: 'a.apk', browser_download_url: 'https://d/a.apk' }] });
  assert.deepStrictEqual([r.version, r.notas, r.url], ['1.3', 'Novedades', 'https://d/a.apk']);
});


prueba('partidos de hoy: se ordenan por hora y se leen en español', () => {
  const j = { events: [
    { strHomeTeam: 'Caracas FC', strAwayTeam: 'La Guaira', strLeague: 'Liga FUTVE', strTimestamp: '2026-12-23T21:30:00', strStatus: 'Not Started' },
    { strHomeTeam: 'A', strAwayTeam: 'B', strLeague: 'Liga X', strTimestamp: '2026-12-23T15:00:00', strStatus: 'Match Finished' },
    { strHomeTeam: 'Sin visita', strAwayTeam: '' }] };
  const r = C.parseEventosDia(j);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].local, 'A');
  assert.ok(C.textoPartido(r[0]).indexOf('A contra B, Liga X, terminado') > 0);
  assert.ok(C.textoPartido(r[1]).indexOf('Caracas FC contra La Guaira') > 0);
  assert.strictEqual(C.parseEventosDia({ events: null }).length, 0);
  assert.ok(C.urlPartidos('2026-12-23').indexOf('eventsday.php?d=2026-12-23&s=Soccer') > 0);
  assert.ok(/^\d{4}-\d\d-\d\d$/.test(C.fechaLocalISO()));
});
prueba('emisoras propias: formato M3U y validación del enlace', () => {
  assert.strictEqual(C.emisoraM3U('Radio, Caracas', 'http://x.com/s.mp3', 'radio'), '#EXTINF:-1 group-title="Radio",Radio  Caracas\nhttp://x.com/s.mp3');
  assert.ok(C.urlValida('https://radio.ve/stream'));
  assert.ok(!C.urlValida('radio.ve'));
  assert.ok(!C.urlValida('http://sin espacios así'));
  const back = C.parseM3U(C.emisoraM3U('Mi radio', 'http://x.com/s.mp3', 'radio'), 'Comunidad', { detectarRadio: true });
  assert.strictEqual(back[0].tipo, 'radio');
});
prueba('resumen de escucha: hoy, semana, racha y lo más escuchado', () => {
  const st = {};
  C.acumularTiempo(st, 'a', 'Radio A', 30, '2026-12-21');
  C.acumularTiempo(st, 'a', 'Radio A', 45, '2026-12-22');
  C.acumularTiempo(st, 'b', 'Canal B', 20, '2026-12-23');
  C.acumularTiempo(st, 'a', 'Radio A', 10, '2026-12-23');
  const r = C.resumenStats(st, '2026-12-23');
  assert.strictEqual(r.hoy, 30);
  assert.strictEqual(r.semana, 105);
  assert.strictEqual(r.racha, 3);
  assert.strictEqual(r.top[0].nombre, 'Radio A');
  assert.ok(C.textoResumen(r).indexOf('Racha: 3 días seguidos') > 0);
  assert.strictEqual(C.resumenStats({}, '2026-12-23').racha, 0);
});
prueba('el recorrido guiado tiene pasos con texto', () => {
  assert.ok(C.PASOS_RECORRIDO.length >= 8);
  C.PASOS_RECORRIDO.forEach(x => assert.ok(x.length > 30));
});

console.log('\n' + hechas + ' pruebas correctas');
