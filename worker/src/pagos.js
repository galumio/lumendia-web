import { generarLectura } from './lectura.js';

export async function procesarPago(paymentId, env, ctx, mp, generar = generarLectura) {
  const pago = await mp.pago(String(paymentId));
  if (String(pago.id) !== String(paymentId)) throw new Error('ID de pago inesperado');
  const t = await env.DB.prepare('SELECT * FROM tiradas WHERE id = ?').bind(pago.external_reference ?? '').first();
  if (!t) { console.log({ payment_id: String(paymentId) }); return; }
  const importe = Number(pago.transaction_amount);
  const centavos = Number.isFinite(importe) && importe >= 0 && Number.isSafeInteger(Math.round(importe * 100))
    ? Math.round(importe * 100) : null;
  await env.DB.prepare(`INSERT INTO pagos (payment_id, tirada_id, estado_mp, monto_centavos, moneda)
    VALUES (?, ?, ?, ?, ?) ON CONFLICT(payment_id) DO UPDATE SET
    estado_mp = excluded.estado_mp, monto_centavos = excluded.monto_centavos,
    moneda = excluded.moneda, actualizado_en = datetime('now')`)
    .bind(String(paymentId), t.id, pago.status, centavos, pago.currency_id ?? null).run();
  if (pago.status === 'approved') {
    if (pago.currency_id !== 'ARS' || !t.precio_ars || centavos !== t.precio_ars * 100) {
      await env.DB.prepare("UPDATE pagos SET nota = 'monto_incorrecto' WHERE payment_id = ?").bind(String(paymentId)).run();
      console.log({ id: t.id, payment_id: String(paymentId) });
      return;
    }
    // D1 batch es transaccional. changes() enlaza el segundo UPDATE al primero:
    // ningún replay ni ejecución concurrente puede reclamar dos veces la lectura.
    const [p, tirada] = await env.DB.batch([
      env.DB.prepare(`UPDATE pagos SET procesado = 1, actualizado_en = datetime('now')
        WHERE payment_id = ? AND procesado = 0`).bind(String(paymentId)),
      env.DB.prepare(`UPDATE tiradas SET estado = 'generando', pago_id = ?, actualizada_en = datetime('now')
        WHERE id = ? AND estado IN ('pendiente_pago','confirmando','rechazado') AND pago_id IS NULL
        AND changes() = 1`).bind(String(paymentId), t.id)
    ]);
    if (!p.meta.changes) return;
    if (!tirada.meta.changes) {
      await env.DB.prepare("UPDATE pagos SET nota = 'duplicado' WHERE payment_id = ?").bind(String(paymentId)).run();
      return;
    }
    ctx.waitUntil(generar({ ...t, cartas: JSON.parse(t.cartas), estado: 'generando', pago_id: String(paymentId) }, env));
  } else if (['rejected', 'cancelled'].includes(pago.status)) {
    await env.DB.prepare(`UPDATE tiradas SET estado = 'rechazado', actualizada_en = datetime('now')
      WHERE id = ? AND estado = 'confirmando' AND pago_id IS NULL`).bind(t.id).run();
  } else {
    console.log({ id: t.id, payment_id: String(paymentId) });
  }
}
