import { test } from 'node:test';
import assert from 'node:assert/strict';

test('API real: base configurable, métodos, cuerpo y errores distinguibles', async () => {
  const restore = { fetch: globalThis.fetch, document: globalThis.document };
  try {
    globalThis.document = { querySelector: () => ({ content: 'https://worker.example.test/api/tarot/' }) };
    const api = await import('../../public/tarot/js/api.js?real');
    const requests = [];
    let status = 200, body = {};
    globalThis.fetch = async (url, options) => { requests.push({ url, options }); return Response.json(body, { status }); };
    await api.obtenerConfig(); await api.validarPregunta('hola'); await api.crearTirada({ pregunta: '' });
    await api.obtenerTirada('id'); await api.iniciarPago('id');
    assert.deepEqual(requests.map(r => [r.url,r.options.method]), [
      ['https://worker.example.test/api/tarot/config','GET'], ['https://worker.example.test/api/tarot/validar','POST'],
      ['https://worker.example.test/api/tarot/tiradas','POST'], ['https://worker.example.test/api/tarot/tiradas/id','GET'],
      ['https://worker.example.test/api/tarot/tiradas/id/pago','POST']
    ]);
    assert.equal(requests[1].options.body, JSON.stringify({ pregunta: 'hola' }));
    assert.ok(requests.every(r => r.options.cache === 'no-store' && r.options.credentials === 'omit'));
    status = 404; assert.equal(await api.obtenerTirada('ausente'),null);
    for (status of [422,429,500,503]) {
      body = { resultado: 'crisis' };
      await assert.rejects(() => api.crearTirada({}), e => e.status === status && e.datos.resultado === 'crisis');
    }
    globalThis.fetch = async () => { throw new TypeError('network'); };
    await assert.rejects(() => api.obtenerConfig(), e => e.status === 0);
    globalThis.document = { querySelector: () => null };
    const defecto = await import('../../public/tarot/js/api.js?default');
    globalThis.fetch = async url => { assert.equal(url,'/api/tarot/config'); return Response.json({}); };
    await defecto.obtenerConfig();
  } finally { globalThis.fetch = restore.fetch; globalThis.document = restore.document; }
});
