import { scheduled } from './limpieza.js';
export { scheduled };
import { cuerpo, ErrorHTTP, json, limitar, precio } from './http.js';
import { clienteMP, validarFirma } from './mercadopago.js';
import { crearTirada, obtenerTirada, iniciarPago, validarPregunta } from './tiradas.js';
import { procesarPago } from './pagos.js';

// Inyección explícita únicamente para tests: el runtime usa fetch y generarLectura reales.
export function crearWorker({ fetchImpl, generar } = {}) {
  return {
    scheduled,
    async fetch(request, env, ctx) {
      try {
        const url = new URL(request.url), path = url.pathname, method = request.method;
        const mp = clienteMP(env, fetchImpl);
        if (method === 'OPTIONS' && path.startsWith('/api/tarot/')) return json(request, env, {});
        if (method === 'POST' && path === '/api/tarot/webhook/mercadopago') {
          if (!await validarFirma(request, env.MP_WEBHOOK_SECRET)) return json(request, env, { error: 'firma_invalida' }, 401);
          const data = await cuerpo(request);
          const tipo = url.searchParams.get('type') || url.searchParams.get('topic') || data.type || data.topic;
          if (tipo === 'payment') {
            const id = url.searchParams.get('data.id');
            // Solo el ID de la URL está autenticado por la firma; no usar data.id del body.
            if (!id) throw new ErrorHTTP(400, { error: 'pago_invalido' });
            await procesarPago(id, env, ctx, mp, generar);
          }
          return json(request, env, { ok: true });
        }
        if (method === 'GET' && path === '/api/tarot/config') return json(request, env, { precio_ars: precio(env), modo_prueba: env.MODO_PRUEBA === '1' });
        if (method === 'POST' && path === '/api/tarot/validar') return json(request, env, validarPregunta((await cuerpo(request)).pregunta));
        if (method === 'POST' && path === '/api/tarot/tiradas') {
          await limitar(env.LIMITE_CREAR, request);
          return json(request, env, await crearTirada(await cuerpo(request), env), 201);
        }
        const match = path.match(/^\/api\/tarot\/tiradas\/([a-zA-Z0-9]{12})(\/pago)?$/);
        if (match && method === 'GET' && !match[2]) {
          await limitar(env.LIMITE_LEER, request);
          return json(request, env, await obtenerTirada(match[1], env, ctx, mp, generar));
        }
        if (match && method === 'POST' && match[2]) return json(request, env, await iniciarPago(match[1], request, env, mp));
        return json(request, env, { error: 'no_encontrada' }, 404);
      } catch (error) {
        if (error instanceof ErrorHTTP) return json(request, env, error.datos, error.status);
        return json(request, env, { error: 'servidor' }, 500);
      }
    }
  };
}
export default crearWorker();
