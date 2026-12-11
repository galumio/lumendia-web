// Pedido 3: reemplazar por Gemini manteniendo la firma generarLectura(tirada, env).
import textos from '../../public/tarot/data/textos.json' with { type: 'json' };

export async function generarLectura(tirada, env) {
  try {
    const lectura = 'LECTURA DE PRUEBA. ' + textos.lectura_demo;
    await env.DB.prepare(`UPDATE tiradas SET lectura = ?, intentos_ia = intentos_ia + 1,
      estado = 'lista', actualizada_en = datetime('now') WHERE id = ? AND estado = 'generando'`)
      .bind(lectura, tirada.id).run();
    return lectura;
  } catch {
    await env.DB.prepare(`UPDATE tiradas SET estado = 'error_ia', intentos_ia = intentos_ia + 1,
      actualizada_en = datetime('now') WHERE id = ? AND estado = 'generando'`).bind(tirada.id).run();
  }
}
