const API = 'https://api.mercadopago.com';
export function clienteMP(env, fetchImpl = fetch) {
  async function consultar(path, body, permitirAusente = false) {
    if (!env.MP_ACCESS_TOKEN) throw new Error('Falta configuración de Mercado Pago');
    const response = await fetchImpl(API + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${env.MP_ACCESS_TOKEN}`, 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000)
    });
    // Nunca incluir respuesta, headers ni credenciales en errores o logs.
    if (permitirAusente && response.status === 404) return null;
    if (!response.ok) throw new Error('Consulta a Mercado Pago fallida');
    return response.json();
  }
  return {
    preferencia: body => consultar('/checkout/preferences', body),
    pago: id => consultar('/v1/payments/' + encodeURIComponent(id), undefined, true),
    async buscar(id) {
      const pagos = [];
      let offset = 0;
      do {
        const data = await consultar('/v1/payments/search?' + new URLSearchParams({ external_reference: id, limit: '100', offset: String(offset), sort: 'date_created', criteria: 'asc' }));
        if (!Array.isArray(data.results)) throw new Error('Búsqueda inválida');
        pagos.push(...data.results);
        offset += data.results.length;
        if (!data.results.length || offset >= (data.paging?.total ?? offset)) break;
      } while (true);
      return pagos;
    }
  };
}
export function manifestFirma(id, requestId, ts) {
  return (id ? `id:${id.toLowerCase()};` : '') + (requestId ? `request-id:${requestId};` : '') + (ts ? `ts:${ts};` : '');
}
export async function firmar(manifest, secret) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(manifest)));
}
export async function validarFirma(request, secret) {
  if (!secret) return false;
  const partes = (request.headers.get('x-signature') || '').split(',').map(s => s.trim().split('='));
  if (partes.some(p => p.length !== 2) || new Set(partes.map(p => p[0])).size !== partes.length) return false;
  const { ts, v1 } = Object.fromEntries(partes);
  if (!v1 || !/^[a-fA-F0-9]{64}$/.test(v1)) return false;
  const id = new URL(request.url).searchParams.get('data.id');
  const esperado = await firmar(manifestFirma(id, request.headers.get('x-request-id'), ts), secret);
  const recibido = Uint8Array.from(v1.match(/../g), h => parseInt(h, 16));
  let diferencia = 0;
  for (let i = 0; i < esperado.length; i++) diferencia |= esperado[i] ^ recibido[i];
  return diferencia === 0;
}
