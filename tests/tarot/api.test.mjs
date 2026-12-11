import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const storage = new Map();
globalThis.localStorage = { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v) };
globalThis.location = { origin: 'https://example.test', href: 'https://example.test/tarot/?rapido=1' };
globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(new URL('../../public' + url, import.meta.url), 'utf8')) });
let ahora = 1000000;
Date.now = () => ahora;
const api = await import('../../public/tarot/js/api-simulada.js');
const datos = { intencion: 'general', pregunta: '', cartas: ['loco', 'mago', 'sacerdotisa'] };
// IDs come from the fixture so this test follows the real catalog.
const cards = await fetch('/tarot/data/cards.json').then(r => r.json());
datos.cartas = cards.cartas.slice(0, 3).map(c => c.id);
assert.deepEqual(await api.obtenerConfig(), { precio_ars: 2500, modo_prueba: true });
for (const escenario of ['aprobado', 'demora', 'sin_confirmar', 'rechazado', 'error_ia']) {
  await api.configurarPrueba(escenario);
  const { id } = await api.crearTirada(datos); assert.match(id, /^[a-zA-Z0-9]{12}$/);
  const original = await api.obtenerTirada(id); assert.equal(original.estado, 'pendiente_pago');
  assert.deepEqual(await api.obtenerTirada(id), original);
  const { url } = await api.iniciarPago(id); assert.equal(new URL(url).searchParams.get('rapido'), '1');
  assert.equal((await api.obtenerTirada(id)).estado, escenario === 'rechazado' ? 'rechazado' : 'confirmando');
  ahora += escenario === 'demora' ? 20000 : 4000;
  assert.equal((await api.obtenerTirada(id)).estado, escenario === 'rechazado' ? 'rechazado' : escenario === 'sin_confirmar' ? 'confirmando' : 'generando');
  ahora += 4000;
  const final = await api.obtenerTirada(id);
  assert.equal(final.estado, escenario === 'rechazado' ? 'rechazado' : escenario === 'sin_confirmar' ? 'confirmando' : escenario === 'error_ia' ? 'error_ia' : 'lista');
  assert.equal(final.conector_idx, original.conector_idx); assert.deepEqual(final.cartas, datos.cartas);
  if (final.estado === 'lista') assert.match(final.lectura, /TEXTO DE PRUEBA/);
  console.log(`OK API ${escenario}`);
}
assert.equal(await api.obtenerTirada('ausente'), null);
await assert.rejects(() => api.crearTirada({ ...datos, pregunta: 'Tengo cáncer' }));
await assert.rejects(() => api.crearTirada({ ...datos, cartas: [datos.cartas[0], datos.cartas[0], datos.cartas[1]] }));
globalThis.localStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
const { id } = await api.crearTirada(datos); assert.equal((await api.obtenerTirada(id)).estado, 'pendiente_pago');
console.log('OK API validación, duplicados, inexistentes y almacenamiento bloqueado');
