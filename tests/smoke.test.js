/* Prueba de humo: carga app.js con una pantalla falsa y abre todos los paneles,
 * para detectar errores de escritura (nombres mal puestos) antes de compilar. */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const raiz = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'web');

function nodoFalso() {
  const hijos = [];
  const n = {
    nodeType: 1, hidden: false, className: '', textContent: '', value: '', checked: false, style: { setProperty() {} }, children: hijos,
    classList: { add() {}, remove() {}, toggle() {} },
    append(...x) { x.forEach(h => hijos.push(h)); },
    appendChild(h) { hijos.push(h); return h; },
    remove() {}, focus() {}, blur() {}, scrollIntoView() {},
    setAttribute(k, v) { n['@' + k] = v; }, getAttribute(k) { return n['@' + k] || null; }, removeAttribute() {},
    addEventListener(tipo, fn) { (n._ev = n._ev || {})[tipo] = fn; }, removeEventListener() {},
    querySelector() { return nodoFalso(); }, querySelectorAll() { return []; },
    load() {}, pause() {}, play() { return Promise.resolve(); },
  };
  return n;
}

const nodos = {};
global.document = {
  body: nodoFalso(), documentElement: nodoFalso(),
  querySelector(sel) { return nodos[sel] || (nodos[sel] = nodoFalso()); },
  createElement() { return nodoFalso(); },
  createTextNode(t) { return { nodeType: 3, textContent: String(t) }; },
};
const almacen = {};
global.window = global;
global.window.scrollTo = () => {};
global.window.addEventListener = () => {};
global.window.open = () => {};
global.localStorage = { getItem: k => (k in almacen ? almacen[k] : null), setItem: (k, v) => { almacen[k] = String(v); }, removeItem: k => { delete almacen[k]; }, get length() { return Object.keys(almacen).length; }, key: i => Object.keys(almacen)[i] || null };
global.navigator = { onLine: true };
const temporizadores = [];
global.setTimeout = (fn, ms) => { temporizadores.push({ fn, ms }); return temporizadores.length; };
global.clearTimeout = () => {};
global.setInterval = () => 0;
global.fetch = () => Promise.reject(new Error('sin red en la prueba'));

process.on('unhandledRejection', e => { console.error('Promesa sin atender:', e); process.exitCode = 1; });
require(path.join(raiz, 'core.js'));
global.EstudioCore = global.window.EstudioCore;
require(path.join(raiz, 'extras.js'));
const codigo = fs.readFileSync(path.join(raiz, 'app.js'), 'utf8');
new Function(codigo)();

const App = global.window.EstudioApp;
assert.ok(App, 'la app no se inició');
const X = global.window.EstudioExtras;
assert.ok(X && App.api, 'las funciones extra no se conectaron');
['peliculas', 'archivo', 'podcasts', 'paises', 'pluto', 'ecualizador', 'actualizarListas', 'comunidad', 'actualizarApp', 'continuar', 'cambiarSenal', 'futbol', 'dondeVerlo', 'misEmisoras', 'recorrido', 'resumen', 'invitar', 'voz'].forEach(n => { X[n](); console.log('ok   - extras.' + n); });
const abrir = ['abrirAjustes', 'abrirAyuda', 'abrirHerramientas', 'abrirGrabaciones', 'abrirM3U', 'abrirTemporizador',
  'abrirCategorias', 'abrirBusqueda', 'abrirAhora', 'bienvenida', 'pintarInicio'];
abrir.forEach(n => { App[n](); console.log('ok   - ' + n); });
App.abrirLista('Prueba', [{ tipo: 'radio', nombre: 'Radio A', url: 'http://a', grupo: 'pop', detalle: 'MP3 128k' },
  { tipo: 'tv', nombre: 'Canal B', url: 'http://b', logo: 'http://logo' }]);
console.log('ok   - abrirLista');
App.decir('Mensaje de prueba', { tipo: 'reintento', largo: true });
console.log('ok   - decir');
assert.strictEqual(typeof global.window.atras, 'function');
let cerrados = 0;
while (global.window.atras() && cerrados < 50) cerrados++;
console.log('ok   - atrás cierra ' + cerrados + ' paneles');
App.abrirComunidad();
console.log('ok   - abrirComunidad');
console.log('\nPrueba de humo correcta');
