const base = (document.querySelector('meta[name="tarot-api"]')?.content || '/api/tarot').replace(/\/$/, '');
export class ErrorAPI extends Error {
  constructor(status, datos = {}) { super(`API ${status}`); this.status = status; this.datos = datos; }
}
async function consultar(path, body) {
  let response;
  try {
    response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(20000)
    });
  } catch { throw new ErrorAPI(0); }
  let datos;
  try { datos = await response.json(); } catch { throw new ErrorAPI(response.ok ? 502 : response.status); }
  if (!response.ok) throw new ErrorAPI(response.status, datos);
  return datos;
}
export const obtenerConfig = () => consultar('/config');
export const validarPregunta = pregunta => consultar('/validar', { pregunta });
export const crearTirada = datos => consultar('/tiradas', datos);
export async function obtenerTirada(id) {
  try { return await consultar('/tiradas/' + encodeURIComponent(id)); }
  catch (error) { if (error.status === 404) return null; throw error; }
}
export const iniciarPago = id => consultar('/tiradas/' + encodeURIComponent(id) + '/pago', {});
