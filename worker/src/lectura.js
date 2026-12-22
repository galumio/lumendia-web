import datos from '../../public/tarot/data/cards.json' with { type: 'json' };
import { pedirLectura, ErrorGemini } from './gemini.js';
import { validarLectura } from './validar-lectura.js';

export async function generarLectura(tirada, env, deps = {}) {
  const esperar = deps.esperar ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  // El contador actúa como versión: una tarea vieja no puede guardar resultados
  // después de que otra recuperación haya iniciado un intento.
  for (let intento = 0; intento < 2; intento++) {
    const fila = await env.DB.prepare(`UPDATE tiradas
      SET intentos_ia = intentos_ia + 1, actualizada_en = datetime('now')
      WHERE id = ? AND estado = 'generando' AND vencida = 0 AND intentos_ia < 4
      RETURNING intentos_ia`).bind(tirada.id).first();
    if (!fila) return;
    const numero = fila.intentos_ia;
    let lectura, motivo = null, errorCodigo;
    try {
      lectura = await pedirLectura(tirada, env, deps);
      if (lectura === 'MARCA_CRISIS') motivo = 'crisis';
      else if (!validarLectura(lectura, tirada.cartas.map(id => datos.cartas.find(c => c.id === id))).ok) throw new ErrorGemini('invalida');
    } catch (error) {
      errorCodigo = error instanceof ErrorGemini ? error.codigo : 'invalida';
      console.log({ id: tirada.id, intento: numero, error: errorCodigo });
    }
    if (!errorCodigo || intento === 1 || numero >= 4) {
      await env.DB.prepare(`UPDATE tiradas SET lectura = ?, motivo = ?, estado = ?, actualizada_en = datetime('now')
        WHERE id = ? AND estado = 'generando' AND vencida = 0 AND intentos_ia = ?`)
        .bind(errorCodigo || motivo ? null : lectura, motivo, errorCodigo || motivo ? 'error_ia' : 'lista', tirada.id, numero).run();
      return errorCodigo || motivo ? undefined : lectura;
    }
    await esperar(2000);
  }
}
