import { generarLectura } from './lectura.js';
import { evaluarPregunta } from '../../public/tarot/js/filtro.js';
import datos from '../../public/tarot/data/cards.json' with { type: 'json' };
import { ErrorHTTP, origenPermitido, precio } from './http.js';
import { procesarPago } from './pagos.js';

function entero(n) {
  let v;
  const limite = Math.floor(0x100000000 / n) * n;
  do { v = crypto.getRandomValues(new Uint32Array(1))[0]; } while (v >= limite);
  return v % n;
}
export function validarPregunta(pregunta) {
  if (typeof pregunta !== 'string' || pregunta.length > 140) throw new ErrorHTTP(400, { error: 'pregunta_invalida' });
  return evaluarPregunta(pregunta);
}
function filtrar(pregunta) {
  const resultado = validarPregunta(pregunta);
  if (resultado.resultado !== 'ok') throw new ErrorHTTP(422, resultado);
}
export async function crearTirada({ intencion, pregunta = '', cartas }, env) {
  filtrar(pregunta);
  if (!datos.intenciones.includes(intencion) || !Array.isArray(cartas) || cartas.length !== 3 ||
      new Set(cartas).size !== 3 || !cartas.every(id => datos.cartas.some(c => c.id === id))) {
    throw new ErrorHTTP(400, { error: 'tirada_invalida' });
  }
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let intento = 0; intento < 5; intento++) {
    const id = Array.from({ length: 12 }, () => abc[entero(abc.length)]).join('');
    const r = await env.DB.prepare(`INSERT INTO tiradas (id, intencion, pregunta, cartas, conector_idx)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`).bind(id, intencion, pregunta, JSON.stringify(cartas), entero(3)).run();
    if (r.meta.changes) return { id };
  }
  throw new Error('No se pudo crear la tirada');
}
async function buscar(id, env) {
  const t = await env.DB.prepare('SELECT * FROM tiradas WHERE id = ?').bind(id).first();
  if (!t) throw new ErrorHTTP(404, { error: 'no_encontrada' });
  return t;
}
export async function obtenerTirada(id, env, ctx, mp, generar = generarLectura) {
  let t = await buscar(id, env);
  if (t.estado === 'confirmando') {
    // Adquirir la ventana en SQL, antes del fetch y sin carrera entre lectores.
    const r = await env.DB.prepare(`UPDATE tiradas SET consulta_mp_en = datetime('now')
      WHERE id = ? AND estado = 'confirmando'
      AND (consulta_mp_en IS NULL OR consulta_mp_en < datetime('now', '-10 seconds'))`).bind(id).run();
    if (r.meta.changes) {
      try {
        for (const p of await mp.buscar(id)) await procesarPago(p.id, env, ctx, mp, generar);
      } catch { console.log({ id }); }
      t = await buscar(id, env);
    }
  }
  if (t.estado === 'generando' && !t.vencida) {
    const r = await env.DB.prepare(`UPDATE tiradas
      SET actualizada_en = datetime('now'),
          estado = CASE WHEN intentos_ia >= 4 THEN 'error_ia' ELSE 'generando' END
      WHERE id = ? AND estado = 'generando' AND vencida = 0
        AND actualizada_en < datetime('now', '-90 seconds')`).bind(id).run();
    if (r.meta.changes) {
      t = await buscar(id, env);
      if (t.estado === 'generando') ctx.waitUntil(generar({ ...t, cartas: JSON.parse(t.cartas) }, env));
    }
  }
  return { id: t.id, intencion: t.intencion, pregunta: t.pregunta, cartas: JSON.parse(t.cartas),
    conector_idx: t.conector_idx, estado: t.estado, vencida: Boolean(t.vencida),
    ...(t.motivo === 'crisis' ? { motivo: t.motivo } : {}), ...(t.estado === 'lista' && !t.vencida ? { lectura: t.lectura } : {}) };
}
export async function iniciarPago(id, request, env, mp) {
  const t = await buscar(id, env);
  if (t.vencida || !['pendiente_pago', 'rechazado', 'confirmando'].includes(t.estado)) throw new ErrorHTTP(409, { error: 'estado_invalido' });
  filtrar(t.pregunta);
  const monto = precio(env);
  const origin = origenPermitido(request, env) || env.FRONT_URL;
  const retorno = `${origin}/tarot/?id=${id}`;
  const preferencia = await mp.preferencia({
    items: [{ id: 'tres-cartas', title: 'Tres cartas · Lectura completa', quantity: 1, unit_price: monto, currency_id: 'ARS' }],
    external_reference: id,
    back_urls: { success: retorno, failure: retorno, pending: retorno },
    ...(origin.startsWith('https://') ? { auto_return: 'approved' } : {}),
    notification_url: `${new URL(request.url).origin}/api/tarot/webhook/mercadopago?source_news=webhooks`,
    binary_mode: true,
    payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }] },
    statement_descriptor: 'LUMENDIA',
    expires: true,
    expiration_date_to: new Date(Date.now() + 30 * 60 * 1000).toISOString()
  });
  if (!preferencia.id || typeof preferencia.init_point !== 'string' || !preferencia.init_point.startsWith('https://')) throw new Error('Preferencia inválida');
  const guardada = await env.DB.prepare(`UPDATE tiradas SET preference_id = ?, precio_ars = ?, estado = 'confirmando',
    actualizada_en = datetime('now') WHERE id = ? AND estado IN ('pendiente_pago','rechazado','confirmando') AND pago_id IS NULL`)
    .bind(preferencia.id, monto, id).run();
  if (!guardada.meta.changes) throw new ErrorHTTP(409, { error: 'estado_invalido' });
  return { url: preferencia.init_point };
}
