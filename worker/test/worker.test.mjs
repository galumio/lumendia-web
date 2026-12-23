import { respuesta, textoValido } from './fixtures.mjs';
import { baseMemoria } from './helpers.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { crearWorker } from '../src/index.js';
import { generarLectura } from '../src/lectura.js';
import { validarFirma } from '../src/mercadopago.js';
import cards from '../../public/tarot/data/cards.json' with { type: 'json' };

const datos = { intencion: 'general', pregunta: '', cartas: cards.cartas.slice(0, 3).map(c => c.id) };
function escenario(t) {
  const DB = baseMemoria(); t.after(() => DB.sqlite.close());
  const env = { DB, GEMINI_MODEL: 'gemini-3.8-flash', GEMINI_API_KEY: 'clave-ficticia-test', PRECIO_ARS: '2500', MODO_PRUEBA: '1', FRONT_URL: 'http://localhost:4321',
    CORS_ORIGIN: 'http://localhost:4321,http://127.0.0.1:4321',
    MP_ACCESS_TOKEN: randomBytes(20).toString('hex'), MP_WEBHOOK_SECRET: randomBytes(32).toString('hex'),
    LIMITE_CREAR: { limit: async () => ({ success: true }) }, LIMITE_LEER: { limit: async () => ({ success: true }) } };
  const pagos = new Map(), calls = [], tareas = [];
  let lecturas = 0, falloMP = false;
  const fetchImpl = async (url, options) => {
    const u = new URL(url); calls.push({ url: u, options });
    assert.equal(options.headers.Authorization, 'Bearer ' + env.MP_ACCESS_TOKEN);
    if (falloMP) return Response.json({}, { status: 503 });
    if (u.pathname === '/checkout/preferences') return Response.json({ id: 'preferencia-ficticia', init_point: 'https://www.mercadopago.com.ar/checkout/ficticio', sandbox_init_point: 'https://sandbox.example.test/no-usar' });
    if (u.pathname === '/v1/payments/search') {
      const results = [...pagos.values()].filter(p => p.external_reference === u.searchParams.get('external_reference'));
      return Response.json({ results, paging: { total: results.length } });
    }
    const p = pagos.get(decodeURIComponent(u.pathname.split('/').at(-1)));
    return Response.json(p ?? {}, { status: p ? 200 : 404 });
  };
  const worker = crearWorker({ fetchImpl, generar: async (...args) => { lecturas++; return generarLectura(...args, { fetchImpl: async () => respuesta() }); } });
  const ctx = { waitUntil(promise) { tareas.push(promise); } };
  const req = (path, method = 'GET', body, headers = {}) => worker.fetch(new Request('https://worker.example.test/api/tarot' + path, {
    method, headers: { 'CF-Connecting-IP': '192.0.2.1', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }), env, ctx);
  const fila = id => DB.prepare('SELECT * FROM tiradas WHERE id = ?').bind(id).first();
  const pagoFila = id => DB.prepare('SELECT * FROM pagos WHERE payment_id = ?').bind(id).first();
  async function crear() { const r = await req('/tiradas', 'POST', datos); assert.equal(r.status, 201); return (await r.json()).id; }
  async function preparar() { const id = await crear(); assert.equal((await req(`/tiradas/${id}/pago`, 'POST')).status, 200); return id; }
  function agregar(id, paymentId = '101', extra = {}) { pagos.set(paymentId, { id: paymentId, external_reference: id, transaction_amount: 2500, currency_id: 'ARS', status: 'approved', ...extra }); }
  async function webhook(paymentId = '101', body = { type: 'payment' }, valido = true) {
    const ts = String(Date.now()), requestId = 'request-ficticio';
    const firma = createHmac('sha256', env.MP_WEBHOOK_SECRET).update(`id:${paymentId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest('hex');
    return req('/webhook/mercadopago?data.id=' + paymentId, 'POST', body, { 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${valido ? firma : '0'.repeat(64)}` });
  }
  return { env, req, crear, preparar, agregar, webhook, fila, pagoFila, calls, tareas, DB,
    terminar: () => Promise.all(tareas), lecturas: () => lecturas, fallarMP: () => { falloMP = true; } };
}

test('1. crear, filtrar salud/crisis y rechazar cartas inválidas', async t => {
  const s = escenario(t), id = await s.crear();
  assert.match(id, /^[A-Za-z0-9]{12}$/);
  assert.ok((await s.fila(id)).conector_idx <= 2);
  for (const [pregunta, resultado] of [['Tengo cáncer', 'tema'], ['No quiero vivir', 'crisis']]) {
    const r = await s.req('/tiradas', 'POST', { ...datos, pregunta });
    assert.equal(r.status, 422); assert.equal((await r.json()).resultado, resultado);
  }
  for (const body of [{ ...datos, cartas: Array(3).fill(datos.cartas[0]) }, { ...datos, cartas: ['x','y','z'] }, { ...datos, intencion: 'salud' }, { ...datos, pregunta: 'a'.repeat(141) }, { ...datos, pregunta: {} }]) {
    assert.equal((await s.req('/tiradas', 'POST', body)).status, 400);
  }
});
test('2. preferencia usa precio del entorno y conserva ambos orígenes locales', async t => {
  const s = escenario(t); s.env.PRECIO_ARS = '3100';
  for (const origin of ['http://localhost:4321', 'http://127.0.0.1:4321', 'https://no-permitido.example']) {
    const id = await s.crear(), r = await s.req(`/tiradas/${id}/pago`, 'POST', { precio_ars: 1 }, { Origin: origin });
    assert.equal(r.status, 200); assert.match((await r.json()).url, /mercadopago/);
    const body = JSON.parse(s.calls.at(-1).options.body);
    assert.equal(body.external_reference, id); assert.equal(body.binary_mode, true);
    assert.deepEqual(body.payment_methods.excluded_payment_types, [{ id: 'ticket' }, { id: 'atm' }]);
    assert.deepEqual(body.items, [{ id: 'tres-cartas', title: 'Tres cartas · Lectura completa', quantity: 1, unit_price: 3100, currency_id: 'ARS' }]);
    const esperado = origin.startsWith('http:') ? origin : s.env.FRONT_URL;
    for (const url of Object.values(body.back_urls)) assert.equal(url, `${esperado}/tarot/?id=${id}`);
    assert.equal(body.auto_return, undefined); assert.equal(body.statement_descriptor, 'LUMENDIA');
    assert.equal(body.notification_url, 'https://worker.example.test/api/tarot/webhook/mercadopago?source_news=webhooks');
    assert.ok(Math.abs(Date.parse(body.expiration_date_to) - Date.now() - 1800000) < 2000);
    assert.equal(body.expires, true); assert.equal((await s.fila(id)).precio_ars, 3100);
  }
  s.env.MODO_PRUEBA = '0'; s.env.FRONT_URL = 'https://lumendia.com.ar';
  const id = await s.crear(); await s.req(`/tiradas/${id}/pago`, 'POST', {}, { Origin: 'http://localhost:4321' });
  assert.equal(JSON.parse(s.calls.at(-1).options.body).auto_return, 'approved');
  assert.equal(JSON.parse(s.calls.at(-1).options.body).back_urls.success, `https://lumendia.com.ar/tarot/?id=${id}`);
});
test('3. webhook firmado confirma el pago y genera una lectura', async t => {
  const s = escenario(t), id = await s.preparar(); s.agregar(id);
  assert.equal((await s.webhook()).status, 200); await s.terminar();
  assert.equal((await s.fila(id)).estado, 'lista'); assert.equal(s.lecturas(), 1);
  assert.equal((await s.fila(id)).intentos_ia, 1);
  assert.equal((await s.fila(id)).lectura, textoValido());
});
test('4. cinco webhooks concurrentes y cinco reenvíos generan una sola vez', async t => {
  const s = escenario(t), id = await s.preparar(); s.agregar(id);
  const respuestas = await Promise.all(Array.from({ length: 5 }, () => s.webhook()));
  assert.ok(respuestas.every(r => r.status === 200)); await s.terminar();
  for (let i = 0; i < 5; i++) assert.equal((await s.webhook()).status, 200);
  assert.equal(s.lecturas(), 1); assert.equal((await s.fila(id)).intentos_ia, 1);
  assert.equal((await s.DB.prepare('SELECT count(*) AS n FROM pagos').first()).n, 1);
});
test('5. firma inválida no consulta MP ni modifica D1', async t => {
  const s = escenario(t), id = await s.preparar(); s.agregar(id);
  const llamadas = s.calls.length;
  assert.equal((await s.webhook('101', { type: 'payment' }, false)).status, 401);
  assert.equal(s.calls.length, llamadas); assert.equal((await s.fila(id)).estado, 'confirmando');
  assert.equal(await s.pagoFila('101'), null);
});
test('6. rechazo y posterior aprobación', async t => {
  const s = escenario(t), id = await s.preparar(); s.agregar(id, '101', { status: 'rejected' });
  await s.webhook(); assert.equal((await s.fila(id)).estado, 'rechazado');
  s.agregar(id, '102'); await s.webhook('102'); await s.terminar();
  assert.equal((await s.fila(id)).estado, 'lista');
  await s.webhook('101'); assert.equal((await s.fila(id)).estado, 'lista');
});
test('7. monto o moneda incorrectos no desbloquean', async t => {
  const s = escenario(t), id = await s.preparar();
  for (const [paymentId, extra] of [['101', { transaction_amount: 1 }], ['102', { currency_id: 'USD' }]]) {
    s.agregar(id, paymentId, extra); await s.webhook(paymentId);
    assert.equal((await s.pagoFila(paymentId)).nota, 'monto_incorrecto');
    assert.equal((await s.pagoFila(paymentId)).procesado, 0);
  }
  assert.equal((await s.fila(id)).estado, 'confirmando'); assert.equal(s.lecturas(), 0);
});
test('8. dos pagos aprobados concurrentes: segundo duplicado, una lectura', async t => {
  const s = escenario(t), id = await s.preparar(); s.agregar(id); s.agregar(id, '102');
  await Promise.all([s.webhook(), s.webhook('102')]); await s.terminar();
  assert.equal(s.lecturas(), 1);
  const filas = (await s.DB.prepare('SELECT * FROM pagos').all()).results;
  assert.equal(filas.filter(p => p.nota === 'duplicado').length, 1);
  assert.equal(filas.filter(p => p.procesado === 1).length, 2);
});
test('9. conciliación antes del webhook y ventana de 10 segundos', async t => {
  const s = escenario(t), id = await s.preparar(); s.agregar(id);
  await Promise.all([s.req(`/tiradas/${id}`), s.req(`/tiradas/${id}`)]); await s.terminar();
  assert.equal((await s.fila(id)).estado, 'lista'); await s.req(`/tiradas/${id}`);
  assert.equal(s.calls.filter(c => c.url.pathname.endsWith('/search')).length, 1);
  const pendiente = await s.preparar();
  await s.req(`/tiradas/${pendiente}`); await s.req(`/tiradas/${pendiente}`);
  assert.equal(s.calls.filter(c => c.url.searchParams.get('external_reference') === pendiente).length, 1);
  await s.DB.prepare("UPDATE tiradas SET consulta_mp_en = datetime('now', '-11 seconds') WHERE id = ?").bind(pendiente).run();
  await s.req(`/tiradas/${pendiente}`);
  assert.equal(s.calls.filter(c => c.url.searchParams.get('external_reference') === pendiente).length, 2);
});
test('10. URL y cuerpo del webhook no acreditan ni cambian el ID firmado', async t => {
  const s = escenario(t), id = await s.crear();
  const r = await s.req(`/tiradas/${id}?payment_id=101&status=approved&collection_status=approved`);
  assert.equal((await r.json()).estado, 'pendiente_pago'); assert.equal(s.calls.length, 0);
  await s.req(`/tiradas/${id}/pago`, 'POST'); s.agregar(id, '101', { status: 'pending' });
  await s.webhook('101', { type: 'payment', status: 'approved', transaction_amount: 2500, external_reference: id, data: { id: '999' } });
  assert.equal((await s.fila(id)).estado, 'confirmando'); assert.equal((await s.pagoFila('101')).estado_mp, 'pending');
  assert.equal(await s.pagoFila('999'), null); assert.equal(s.lecturas(), 0);
});
test('CORS exacto, preflight, no-store, configuración y límites por IP', async t => {
  const s = escenario(t);
  for (const origin of ['http://localhost:4321','http://127.0.0.1:4321']) {
    for (const method of ['GET','OPTIONS']) {
      const r = await s.req('/config', method, undefined, { Origin: origin });
      assert.equal(r.headers.get('Access-Control-Allow-Origin'), origin);
      assert.equal(r.headers.get('Cache-Control'), 'no-store');
      assert.equal(r.headers.get('Vary'), 'Origin');
    }
  }
  assert.equal((await s.req('/config', 'GET', undefined, { Origin: 'http://localhost:4321.evil.test' })).headers.get('Access-Control-Allow-Origin'), null);
  s.env.MODO_PRUEBA = '0';
  const config = await s.req('/config', 'GET', undefined, { Origin: 'http://localhost:4321' });
  assert.equal(config.headers.get('Access-Control-Allow-Origin'), null);
  assert.deepEqual(await config.json(), { precio_ars: 2500, modo_prueba: false });
  const id = await s.crear();
  const denegar = { limit: async ({ key }) => { assert.equal(key, '192.0.2.1'); return { success: false }; } };
  s.env.LIMITE_CREAR = denegar; s.env.LIMITE_LEER = denegar;
  assert.equal((await s.req('/tiradas','POST',datos)).status, 429);
  assert.equal((await s.req(`/tiradas/${id}`)).status, 429);
});
test('pago revalida pregunta, permite reintentar y protege estados terminales', async t => {
  const s = escenario(t), id = await s.crear();
  await s.DB.prepare('UPDATE tiradas SET pregunta = ? WHERE id = ?').bind('Tengo cáncer', id).run();
  assert.equal((await s.req(`/tiradas/${id}/pago`, 'POST')).status, 422); assert.equal(s.calls.length, 0);
  await s.DB.prepare("UPDATE tiradas SET pregunta = '' WHERE id = ?").bind(id).run();
  for (const estado of ['pendiente_pago','rechazado','confirmando','generando','lista','error_ia']) {
    await s.DB.prepare('UPDATE tiradas SET estado = ? WHERE id = ?').bind(estado,id).run();
    assert.equal((await s.req(`/tiradas/${id}/pago`, 'POST')).status, ['generando','lista','error_ia'].includes(estado) ? 409 : 200);
  }
  assert.equal((await s.req('/tiradas/aaaaaaaaaaaa/pago','POST')).status, 404);
});
test('estados informativos y pagos ajenos no desbloquean; fallo MP devuelve 500', async t => {
  const s = escenario(t), id = await s.preparar();
  for (const status of ['in_process','refunded','charged_back']) { s.agregar(id, '101', { status }); await s.webhook(); assert.equal((await s.fila(id)).estado,'confirmando'); }
  s.agregar('no-existe', '102'); assert.equal((await s.webhook('102')).status,200); assert.equal(await s.pagoFila('102'),null);
  const n = s.calls.length; assert.equal((await s.webhook('103', { type: 'merchant_order' })).status,200); assert.equal(s.calls.length,n);
  s.fallarMP(); assert.equal((await s.webhook()).status,500);
});
test('webhook firmado con pago desconocido en MP responde 200 sin cambios', async t => {
  const s = escenario(t), id = await s.preparar();
  const antes = await s.fila(id);
  const log = t.mock.method(console, 'log', () => {});
  assert.equal((await s.webhook('999')).status, 200);
  await s.terminar();
  assert.deepEqual(await s.fila(id), antes);
  assert.equal((await s.DB.prepare('SELECT count(*) AS n FROM pagos').first()).n, 0);
  assert.equal(s.lecturas(), 0);
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [[{ payment_id: '999' }]]);
});
test('fallo de búsqueda en conciliación devuelve 200 y conserva confirmando', async t => {
  const s = escenario(t), id = await s.preparar();
  const log = t.mock.method(console, 'log', () => {});
  s.fallarMP();
  const r = await s.req(`/tiradas/${id}`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).estado, 'confirmando');
  assert.equal((await s.fila(id)).estado, 'confirmando');
  assert.ok((await s.fila(id)).consulta_mp_en);
  assert.equal((await s.DB.prepare('SELECT count(*) AS n FROM pagos').first()).n, 0);
  assert.equal(s.lecturas(), 0);
  assert.deepEqual(log.mock.calls.map(c => c.arguments), [[{ id }]]);
  await s.req(`/tiradas/${id}`);
  assert.equal(s.calls.filter(c => c.url.pathname.endsWith('/search')).length, 1);
});
test('firma: mayúsculas, pares ausentes y formato inválido', async () => {
  const secret = randomBytes(32).toString('hex');
  for (const [query, requestId, ts, manifest] of [['ABC123','r','123','id:abc123;request-id:r;ts:123;'],['ABC123',null,null,'id:abc123;'],['',null,'123','ts:123;']]) {
    const firma = createHmac('sha256',secret).update(manifest).digest('hex');
    const headers = { 'x-signature': `${ts ? `ts=${ts},` : ''}v1=${firma}`, ...(requestId ? { 'x-request-id': requestId } : {}) };
    assert.equal(await validarFirma(new Request(`https://example.test/?data.id=${query}`,{headers}),secret),true);
  }
  assert.equal(await validarFirma(new Request('https://example.test',{headers:{'x-signature':'ts=1,v1=xyz'}}),secret),false);
});
test('fallo de persistencia no consume un intento y permite recuperar la tirada', async t => {
  const s = escenario(t), id = await s.crear();
  await s.DB.prepare("UPDATE tiradas SET estado = 'generando' WHERE id = ?").bind(id).run();
  const DB = { prepare() { throw new Error('fallo D1'); } };
  await assert.rejects(generarLectura({ id }, { DB }), /fallo D1/);
  assert.equal((await s.fila(id)).estado, 'generando');
  assert.equal((await s.fila(id)).intentos_ia, 0);
});
