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

console.log('\n' + hechas + ' pruebas correctas');
