import { evaluarPregunta } from './filtro.js';
import { armarTextoGratis } from './motor.js';
import { configurarCartas, dibujarCarta } from './carta.js';

const root = document.querySelector('#tarot');
const pantallas = document.querySelector('#pantallas');
const vivo = document.querySelector('#estado-vivo');
let datos, textos, config, intencion = 'general', pregunta = '', seleccion = [], tirada, timer, epoch = 0;
const params = new URL(location.href).searchParams;
const simulado = params.get('simulado') === '1' && ['127.0.0.1', 'localhost'].includes(location.hostname);
const api = await import(simulado ? './api-simulada.js' : './api.js');
function urlLocal(id) {
  const url = new URL('/tarot/', location.origin);
  if (id) url.searchParams.set('id', id);
  if (params.get('rapido') === '1') url.searchParams.set('rapido', '1');
  if (simulado) url.searchParams.set('simulado', '1');
  return url;
}
// Ningún parámetro de retorno de Mercado Pago se utiliza para decidir el estado.
history.replaceState(null, '', urlLocal(params.get('id')));
const timeout = params.get('rapido') === '1' ? 15000 : 120000;
const nodo = (tag, texto, clase) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (clase) e.className = clase; return e; };
const sustituir = (s, valores) => s.replace(/\{(\w+)\}/g, (m, k) => valores[k] ?? m);
const precio = () => '$ ' + new Intl.NumberFormat('es-AR').format(config.precio_ars);
const anunciar = s => { vivo.textContent = s; };
function boton(texto, accion, secundario = false) {
  const b = nodo('button', texto, secundario ? 'tarot-boton secundario' : 'tarot-boton'); b.type = 'button';
  b.addEventListener('click', async () => {
    if (b.disabled) return;
    b.disabled = true;
    try { await accion(b); } catch (error) { fallo(error, () => accion(b)); } finally { if (b.isConnected && !b.dataset.bloqueado) b.disabled = false; }
  });
  return b;
}
function pantalla(nombre, titulo, bajada) {
  clearTimeout(timer); epoch++;
  for (const s of pantallas.children) s.hidden = true;
  let s = document.getElementById('pantalla-' + nombre);
  if (!s) { s = nodo('section'); s.id = 'pantalla-' + nombre; pantallas.append(s); }
  s.hidden = false; s.replaceChildren(); s.setAttribute('aria-labelledby', 'titulo-' + nombre);
  const h = nodo('h1', titulo); h.id = 'titulo-' + nombre; h.tabIndex = -1; s.append(h);
  if (bajada) s.append(nodo('p', bajada, 'bajada'));
  h.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: 'instant' }); anunciar(titulo);
  return s;
}
function inicio() {
  pregunta = ''; seleccion = []; tirada = null;
  history.replaceState(null, '', urlLocal());
  const s = pantalla('intencion', textos.intencion.titulo, textos.intencion.bajada);
  const opciones = nodo('div', null, 'intenciones');
  for (const [id, opcion] of Object.entries(textos.intencion.opciones)) {
    const b = boton('', () => { intencion = id; preguntar(); }, true);
    b.append(nodo('strong', opcion.titulo), nodo('span', opcion.texto)); opciones.append(b);
  }
  s.append(opciones);
}
function preguntar() {
  const t = textos.pregunta, s = pantalla('pregunta', t.titulo, t.bajada);
  const form = nodo('form');
  const input = nodo('input'); input.type = 'text'; input.maxLength = t.max_caracteres; input.value = pregunta; input.placeholder = t.placeholders[intencion]; input.setAttribute('aria-label', t.titulo); input.setAttribute('aria-describedby', 'contador-pregunta');
  const contador = nodo('p', '', 'contador'); contador.id = 'contador-pregunta';
  const actualizar = () => { pregunta = input.value; contador.textContent = `${pregunta.length} / ${t.max_caracteres}`; };
  input.addEventListener('input', actualizar); actualizar();
  const seguir = () => { const r = evaluarPregunta(pregunta); if (r.resultado === 'ok') ritual(); else bloqueo(r.resultado); };
  form.addEventListener('submit', e => { e.preventDefault(); seguir(); });
  form.append(input, contador, boton(t.boton, seguir)); s.append(form);
}
function telefonos(linea) {
  const p = nodo('p');
  if (linea.tel) { const a = nodo('a', linea.texto); a.href = 'tel:' + linea.tel; p.append(a); }
  else p.textContent = linea.texto;
  return p;
}
function bloqueo(tipo, despuesDelPago = false) {
  const t = textos['bloqueo_' + tipo], s = pantalla('bloqueo', t.titulo, t.texto);
  // Remove old card screens entirely for a crisis, including from the accessibility tree.
  if (tipo === 'crisis') {
    for (const other of [...pantallas.children]) if (other !== s) other.remove();
    for (const linea of t.lineas.length ? t.lineas : [{ texto: t.lineas_pendientes }]) s.append(telefonos(linea));
    s.append(telefonos(t.emergencia));
    if (despuesDelPago) s.append(nodo('p', textos.desenlace.crisis_pago_texto));
    s.append(boton(t.boton, inicio));
  } else s.append(boton(t.boton_cambiar, preguntar), boton(t.boton_inicio, inicio, true));
}
function entero(n) {
  let v; const limite = Math.floor(0x100000000 / n) * n;
  do { v = crypto.getRandomValues(new Uint32Array(1))[0]; } while (v >= limite);
  return v % n;
}
function ritual() {
  seleccion = [];
  const t = textos.ritual, s = pantalla('ritual', t.titulo, t.bajada);
  const pano = nodo('div', null, 'pano');
  const lugares = nodo('div', null, 'mesa');
  const huecos = t.lugares.map((label, i) => {
    const lugar = nodo('div', null, 'lugar'); lugar.append(nodo('p', `${i + 1} · ${label}`));
    const hueco = nodo('div', null, 'hueco'); lugar.append(hueco); lugares.append(lugar); return hueco;
  });
  const contador = nodo('p', sustituir(t.contador, { n: 1 }), 'contador'); contador.setAttribute('aria-live', 'polite');
  const mazo = nodo('div', null, 'mazo');
  let creada;
  const darVuelta = boton(t.boton, async () => {
    creada ??= await api.crearTirada({ intencion, pregunta, cartas: seleccion });
    history.replaceState(null, '', urlLocal(creada.id));
    tirada = await api.obtenerTirada(creada.id); revelacion();
  }); darVuelta.hidden = true;
  const cartas = [...datos.cartas];
  for (let i = cartas.length - 1; i > 0; i--) { const j = entero(i + 1); [cartas[i], cartas[j]] = [cartas[j], cartas[i]]; }
  for (const c of cartas) {
    const b = nodo('button', null, 'elegir-carta'); b.type = 'button'; b.setAttribute('aria-label', 'Carta boca abajo'); b.append(dibujarCarta(c, { bocaArriba: false }));
    b.addEventListener('click', () => {
      if (seleccion.length === 3 || b.disabled) return;
      const i = seleccion.length, rect = b.getBoundingClientRect(); seleccion.push(c.id); b.disabled = true; b.classList.add('seleccionada');
      const elegida = nodo('button', null, 'elegir-carta'); elegida.type = 'button'; elegida.setAttribute('aria-label', `Carta ${i + 1}, ${t.lugares[i]}`); elegida.append(dibujarCarta(c, { bocaArriba: false })); huecos[i].append(elegida);
      const destino = elegida.getBoundingClientRect();
      elegida.animate(matchMedia('(prefers-reduced-motion: reduce)').matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: `translate(${rect.x - destino.x}px,${rect.y - destino.y}px) scale(${rect.width / destino.width})` }, { transform: 'none' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 80 : 350, easing: 'ease-out' });
      contador.textContent = sustituir(t.contador, { n: Math.min(3, seleccion.length + 1) });
      if (seleccion.length === 3) { for (const b of mazo.children) b.disabled = true; darVuelta.hidden = false; darVuelta.focus({ preventScroll: true }); }
    }); mazo.append(b);
  }
  pano.append(lugares, contador, mazo); s.append(pano, darVuelta, boton(t.rebarajar, ritual, true));
}
const cartaPorId = id => datos.cartas.find(c => c.id === id);
const tituloTirada = () => tirada.pregunta ? `“${tirada.pregunta}”` : textos.intencion.opciones[tirada.intencion].titulo;
function cartaLectura(id, indice, revelar) {
  const c = cartaPorId(id), article = nodo('article', null, 'carta-lectura');
  article.append(nodo('p', textos.revelacion['etiqueta_' + (indice + 1)], 'etiqueta'));
  const carta = dibujarCarta(c, { bocaArriba: false }); carta.setAttribute('aria-hidden', 'true'); article.append(carta, nodo('h2', c.nombre), nodo('p', c.claves.join(' · '), 'claves'));
  if (revelar) requestAnimationFrame(() => requestAnimationFrame(() => carta.classList.add('arriba')));
  return article;
}
async function copiar(texto, mensaje, b) {
  try { await navigator.clipboard.writeText(texto); anunciar(mensaje); b.textContent = mensaje; }
  catch { const input = nodo('textarea'); input.value = texto; input.setAttribute('aria-label', textos.desenlace.copiar); b.after(input); input.focus(); input.select(); }
}
function linkGuardado(s, completo = false) {
  if (completo) { s.append(nodo('p', textos.desenlace.guardar_link)); const a = nodo('a', enlace()); a.href = enlace(); a.className = 'enlace-tirada'; s.append(a); }
  s.append(boton(completo ? textos.desenlace.copiar_link : textos.revelacion.guardar, b => copiar(enlace(), textos.revelacion.link_copiado, b), true));
}
function enlace() { return urlLocal(tirada.id).href; }
function revelacion() {
  const s = pantalla('revelacion', tituloTirada());
  const gratis = armarTextoGratis(tirada, datos), lecturas = nodo('div', null, 'lecturas');
  const a = cartaLectura(tirada.cartas[0], 0, true); a.append(nodo('p', gratis.carta1));
  const b = cartaLectura(tirada.cartas[1], 1, true); b.append(nodo('p', gratis.carta2));
  const c = cartaLectura(tirada.cartas[2], 2, false);
  const lock = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); lock.setAttribute('viewBox', '0 0 24 24'); lock.setAttribute('aria-hidden', 'true'); lock.classList.add('candado');
  const path = document.createElementNS(lock.namespaceURI, 'path'); path.setAttribute('d', 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3'); lock.append(path);
  c.append(lock, nodo('p', textos.revelacion.bloqueo_3));
  lecturas.append(a, nodo('p', gratis.conector, 'conector'), b, c); s.append(lecturas, boton(sustituir(textos.revelacion.boton, { precio: precio() }), pago)); linkGuardado(s);
}
function pago() {
  const t = textos.pago, s = pantalla('pago', t.titulo);
  s.append(nodo('h2', t.incluye_titulo)); const ul = nodo('ul'); t.incluye.forEach(x => ul.append(nodo('li', x))); s.append(ul, nodo('p', t.ia), nodo('p', sustituir(t.precio, { precio: precio() }), 'precio'), nodo('p', t.como), nodo('p', t.devolucion));
  const label = nodo('label', null, 'edad'), check = nodo('input'); check.type = 'checkbox'; label.append(check, document.createTextNode(t.edad));
  const pagar = boton(t.boton, async () => {
    if (!check.checked) return;
    const { url } = await api.iniciarPago(tirada.id);
    // Simulated navigation stays in-document so private/storage-blocked sessions also work.
    const destino = new URL(url, location.origin);
    if (simulado && destino.origin === location.origin && destino.pathname === '/tarot/') { history.replaceState(null, '', urlLocal(tirada.id)); await restaurar(tirada.id); }
    else location.assign(destino.href);
  }); pagar.disabled = true; check.addEventListener('change', () => { pagar.disabled = !check.checked; });
  s.append(label, pagar, boton(t.volver, revelacion, true));
}
function descarga() {
  const contenido = [tituloTirada(), ...tirada.cartas.map((id, i) => `${textos.revelacion['etiqueta_' + (i + 1)]}: ${cartaPorId(id).nombre}`), armarTextoGratis(tirada, datos).carta1, armarTextoGratis(tirada, datos).conector, armarTextoGratis(tirada, datos).carta2, tirada.lectura, textos.aviso_pie].join('\n\n');
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/plain;charset=utf-8' })), a = nodo('a'); a.href = url; a.download = `tres-cartas-${tirada.id}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function finalLista() {
  const t = textos.desenlace, s = pantalla('desenlace', tituloTirada());
  const mesa = nodo('div', null, 'resultado-cartas');
  tirada.cartas.forEach((id, i) => mesa.append(cartaLectura(id, i, true)));
  s.append(mesa);
  if (tirada.vencida) {
    s.append(nodo('h2', t.vencida_titulo), nodo('p', t.vencida_texto));
  } else {
    const lectura = nodo('div', null, 'lectura-final');
    for (const parrafo of tirada.lectura.split(/\r?\n\s*\r?\n/).filter(p => p.trim())) lectura.append(nodo('p', parrafo.trim()));
    s.append(nodo('h2', t.lista_etiqueta), lectura, boton(t.copiar, b => copiar(tirada.lectura, t.copiado, b)), boton(t.descargar, descarga, true));
    linkGuardado(s, true);
  }
  s.append(boton(t.otra, inicio, true));
}
function estado(tipo) {
  const t = textos.desenlace;
  const s = pantalla('desenlace', t[tipo + '_titulo'], sustituir(t[tipo + '_texto'] ?? '', { mail: t.mail, id: tirada?.id ?? '' }));
  if (tipo === 'rechazo') s.append(boton(t.rechazo_boton, pago));
  if (tipo === 'no_encontrada') s.append(boton(t.no_encontrada_boton, inicio));
  if (['demora', 'error'].includes(tipo)) linkGuardado(s, true);
  if (tipo === 'demora') s.append(nodo('p', t.demora_reintentar_texto), boton(t.demora_reintentar_boton, pago));
  return s;
}
async function restaurar(id) {
  const inicioConsulta = Date.now();
  let anterior;
  async function consultar() {
    const actualEpoch = epoch;
    const nueva = await api.obtenerTirada(id);
    if (actualEpoch !== epoch) return;
    tirada = nueva;
    if (!tirada) { estado('no_encontrada'); return; }
    if (tirada.vencida) { finalLista(); return; }
    if (tirada.estado === 'pendiente_pago') { revelacion(); return; }
    if (tirada.estado === 'lista') { finalLista(); return; }
    if (tirada.estado === 'rechazado') { estado('rechazo'); return; }
    if (tirada.estado === 'error_ia') { if (tirada.motivo === 'crisis') bloqueo('crisis', true); else estado('error'); return; }
    if (!['confirmando', 'generando'].includes(tirada.estado)) { estado('no_encontrada'); return; }
    if (Date.now() - inicioConsulta >= timeout) { estado('demora'); return; }
    if (anterior !== tirada.estado) { estado(tirada.estado); anterior = tirada.estado; }
    timer = setTimeout(() => consultar().catch(error => fallo(error, () => restaurar(id))), 3000);
  }
  await consultar();
}
function fallo(error, reintentar = () => restaurar(new URL(location.href).searchParams.get('id'))) {
  root.setAttribute('aria-busy', 'false');
  if (error?.status === 422 && ['tema', 'crisis'].includes(error.datos?.resultado)) { bloqueo(error.datos.resultado); return; }
  if (error?.status === 409 && tirada?.id) { restaurar(tirada.id).catch(e => fallo(e)); return; }
  const t = textos?.errores || { red_titulo: 'No pudimos conectarnos', red_texto: 'Revisá tu conexión y probá de nuevo.', red_boton: 'Probar de nuevo' };
  const s = pantalla('error-local', t.red_titulo, error?.status === 429 ? t.limite_texto : t.red_texto);
  s.append(boton(t.red_boton, reintentar));
}
async function iniciar() {
  const cargar = async ruta => { const r = await fetch(ruta); if (!r.ok) throw new Error('Datos'); return r.json(); };
  [datos, textos] = await Promise.all([cargar('/tarot/data/cards.json'), cargar('/tarot/data/textos.json')]);
  config = await api.obtenerConfig();
  configurarCartas(datos);
  const aviso = document.querySelector('#aviso');
  aviso.textContent = textos.aviso_pie;
  // Reserve the actual fixed notice height, including wrapping, zoom and font changes.
  const ajustarPie = () => root.style.setProperty('--aviso-altura', `${Math.ceil(aviso.getBoundingClientRect().height)}px`);
  ajustarPie();
  new ResizeObserver(ajustarPie).observe(aviso);
  const banner = document.querySelector('#prueba'); banner.textContent = textos.banner_prueba; banner.hidden = !config.modo_prueba;
  const credito = document.querySelector('#credito'); credito.textContent = textos.credito_ilustraciones; credito.hidden = !datos.imagenes_activas;
  const panel = document.querySelector('#panel-prueba'); panel.hidden = !simulado;
  panel.querySelector('summary').textContent = textos.banner_prueba;
  const select = panel.querySelector('select');
  for (const [valor, texto] of [['aprobado', textos.desenlace.lista_etiqueta], ['demora', textos.desenlace.demora_titulo], ['sin_confirmar', textos.desenlace.confirmando_titulo], ['rechazado', textos.desenlace.rechazo_titulo], ['error_ia', textos.desenlace.error_titulo]]) { const o = nodo('option', texto); o.value = valor; select.append(o); }
  select.addEventListener('change', () => api.configurarPrueba?.(select.value));
  root.setAttribute('aria-busy', 'false');
  if (params.has('id')) await restaurar(params.get('id')); else inicio();
}
iniciar().catch(error => fallo(error, iniciar));


