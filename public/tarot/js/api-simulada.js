import { evaluarPregunta } from './filtro.js';
// Único módulo que conoce la persistencia y el ciclo de pagos simulados.
const memoria = new Map();
const prefijo = 'tarot:tirada:';
let escenario = 'aprobado';
let textos;
const leer = id => {
  try { return JSON.parse(localStorage.getItem(prefijo + id)) ?? memoria.get(id) ?? null; }
  catch { return memoria.get(id) ?? null; }
};
const guardar = t => {
  memoria.set(t.id, t);
  try { localStorage.setItem(prefijo + t.id, JSON.stringify(t)); } catch { /* sesión en memoria */ }
};
function azar(n) {
  const limite = Math.floor(0x100000000 / n) * n;
  let v;
  do { v = crypto.getRandomValues(new Uint32Array(1))[0]; } while (v >= limite);
  return v % n;
}
export async function obtenerConfig() { return { precio_ars: 2500, modo_prueba: true }; }
export async function validarPregunta(texto) { return evaluarPregunta(texto); }
export async function crearTirada({ intencion, pregunta, cartas }) {
  const datos = await fetch('/tarot/data/cards.json').then(r => { if (!r.ok) throw new Error('Datos'); return r.json(); });
  if (evaluarPregunta(pregunta).resultado !== 'ok' || pregunta.length > 140 || !datos.intenciones.includes(intencion) || cartas.length !== 3 || new Set(cartas).size !== 3 || !cartas.every(id => datos.cartas.some(c => c.id === id))) throw new Error('Tirada inválida');
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id;
  do { id = Array.from({ length: 12 }, () => abc[azar(abc.length)]).join(''); } while (leer(id));
  guardar({ id, intencion, pregunta, cartas, conector_idx: azar(3), estado: 'pendiente_pago' });
  return { id };
}
export async function obtenerTirada(id) {
  const t = leer(id);
  if (!t) return null;
  if (t.pago && !['lista', 'error_ia', 'rechazado'].includes(t.estado)) {
    const segundos = (Date.now() - t.pago.inicio) / 1000;
    const espera = t.pago.escenario === 'demora' ? 20 : 4;
    t.estado = t.pago.escenario === 'rechazado' ? 'rechazado' : t.pago.escenario === 'sin_confirmar' || segundos < espera ? 'confirmando' : segundos < espera + 4 ? 'generando' : t.pago.escenario === 'error_ia' ? 'error_ia' : 'lista';
    if (t.estado === 'lista') {
      textos ??= await fetch('/tarot/data/textos.json').then(r => { if (!r.ok) throw new Error('Datos'); return r.json(); });
      t.lectura = textos.lectura_demo;
    }
    guardar(t);
  }
  return structuredClone(t);
}
// Extensión exclusiva de la simulación; el frontend no interpreta parámetros de pago.
export async function configurarPrueba(valor) {
  if (['aprobado', 'demora', 'sin_confirmar', 'rechazado', 'error_ia'].includes(valor)) escenario = valor;
}
export async function iniciarPago(id) {
  const t = leer(id);
  if (!t) throw new Error('Tirada inexistente');
  if (!['lista', 'error_ia', 'confirmando', 'generando'].includes(t.estado)) {
    t.pago = { inicio: Date.now(), escenario };
    t.estado = escenario === 'rechazado' ? 'rechazado' : 'confirmando';
    guardar(t);
  }
  const url = new URL('/tarot/', location.origin);
  url.search = new URLSearchParams({ id, payment_id: 'simulado', status: escenario === 'rechazado' ? 'rejected' : 'approved', collection_status: escenario === 'rechazado' ? 'rejected' : 'approved' }).toString();
  if (new URL(location.href).searchParams.get('rapido') === '1') url.searchParams.set('rapido', '1');
  return { url: url.href };
}
