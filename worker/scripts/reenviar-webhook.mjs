import { firmar, manifestFirma } from '../src/mercadopago.js';

const [base, paymentId] = process.argv.slice(2);
const secret = process.env.MP_WEBHOOK_SECRET;
if (!base || !paymentId || !/^[a-zA-Z0-9]+$/.test(paymentId) || !secret) {
  console.error('Uso: node scripts/reenviar-webhook.mjs URL_WORKER PAYMENT_ID (requiere MP_WEBHOOK_SECRET en el entorno)');
  process.exit(1);
}
try {
  const url = new URL('/api/tarot/webhook/mercadopago', base);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname))) throw new Error();
  url.searchParams.set('data.id', paymentId);
  const ts = String(Date.now()), requestId = crypto.randomUUID();
  const bytes = await firmar(manifestFirma(paymentId, requestId, ts), secret);
  const v1 = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  const response = await fetch(url, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30000),
    headers: { 'Content-Type': 'application/json', 'x-request-id': requestId, 'x-signature': `ts=${ts},v1=${v1}` },
    body: JSON.stringify({ type: 'payment', data: { id: paymentId } })
  });
  console.log(`HTTP ${response.status}`);
  if (!response.ok) process.exitCode = 1;
} catch {
  console.error('No se pudo reenviar la notificación. Revisá la URL y la conexión.');
  process.exitCode = 1;
}
