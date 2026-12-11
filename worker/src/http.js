export class ErrorHTTP extends Error {
  constructor(status, datos) { super(`HTTP ${status}`); this.status = status; this.datos = datos; }
}
export function origenPermitido(request, env) {
  const origin = request.headers.get('Origin');
  return env.MODO_PRUEBA === '1' && origin && env.CORS_ORIGIN?.split(',').map(s => s.trim()).includes(origin) ? origin : null;
}
export function json(request, env, datos, status = 200) {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin' });
  const origin = origenPermitido(request, env);
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  return new Response(JSON.stringify(datos), { status, headers });
}
export async function cuerpo(request) {
  try {
    const data = await request.json();
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
    return data;
  } catch { throw new ErrorHTTP(400, { error: 'body_invalido' }); }
}
export function precio(env) {
  const valor = Number(env.PRECIO_ARS);
  if (!Number.isSafeInteger(valor) || valor <= 0 || !Number.isSafeInteger(valor * 100)) throw new Error('Precio inválido');
  return valor;
}
export async function limitar(binding, request) {
  const { success } = await binding.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
  if (!success) throw new ErrorHTTP(429, { error: 'limite' });
}
