export async function scheduled(event, env, ctx) {
  const dias = Number(env.RETENCION_DIAS);
  if (!Number.isSafeInteger(dias) || dias <= 0) throw new Error('RETENCION_DIAS invalida');
  const resultados = await env.DB.batch([
    env.DB.prepare(`UPDATE tiradas
      SET pregunta = '', lectura = NULL, vencida = 1, actualizada_en = datetime('now')
      WHERE creada_en < datetime('now', '-' || ? || ' days') AND vencida = 0`).bind(dias),
    env.DB.prepare(`DELETE FROM tiradas
      WHERE creada_en < datetime('now', '-' || ? || ' days')
      AND estado IN ('pendiente_pago','rechazado')
      AND NOT EXISTS (SELECT 1 FROM pagos WHERE pagos.tirada_id = tiradas.id)`).bind(dias)
  ]);
  console.log({ anonimizadas: resultados[0].meta.changes, borradas: resultados[1].meta.changes });
}
