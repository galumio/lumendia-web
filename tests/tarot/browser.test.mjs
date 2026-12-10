import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined, headless: true });
const context = await browser.newContext({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
const page = await context.newPage();
const errores = [], imagenes = [];
page.on('pageerror', e => errores.push(e.message));
page.on('console', m => { if (m.type() === 'error') errores.push(m.text()); });
page.on('request', r => { if (r.url().includes('/tarot/img/')) imagenes.push(r.url()); });
const base = 'http://127.0.0.1:4382';
const capturas = new URL('../../.local/tarot/capturas/', import.meta.url);
await mkdir(capturas, { recursive: true });
async function visible(id) { await page.locator('#pantalla-' + id).waitFor({ state: 'visible' }); }
async function capture(n, theme) {
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.screenshot({ path: new URL(`${theme}-${n}.png`, capturas).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `overflow ${n}`);
  assert.equal(await page.locator('#aviso').isVisible(), true);
  const reserva = await page.locator('#tarot').evaluate(e => ({ padding: parseFloat(getComputedStyle(e).paddingBottom), aviso: document.querySelector('#aviso').getBoundingClientRect().height }));
  assert.ok(reserva.padding >= reserva.aviso, `reserva del pie ${n}`);
  // Every text/card/control can be scrolled fully above the fixed notice.
  const elementos = page.locator('#pantallas section:not([hidden])').locator('h1,h2,p,button,input,li,.carta');
  for (const e of await elementos.all()) {
    if (!(await e.isVisible())) continue;
    await e.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const libre = await e.evaluate(el => ({ bottom: el.getBoundingClientRect().bottom, top: el.getBoundingClientRect().top, limite: document.querySelector('#aviso').getBoundingClientRect().top }));
    assert.ok(libre.bottom <= libre.limite + 1 && libre.top >= 0, `contenido accesible ${n}: ${JSON.stringify(libre)}`);
  }
  console.log(`OK pie dinámico 360px ${theme} ${n}: reserva ${reserva.padding}px, aviso ${reserva.aviso}px`);
}
async function start() { await page.goto(base + '/tarot/?rapido=1&simulado=1'); await visible('intencion'); }
async function choose() {
  await page.locator('.intenciones button').first().click(); await visible('pregunta');
  await page.locator('#pantalla-pregunta input').fill('¿Qué necesito mirar de esta relación?');
  await page.getByRole('button', { name: 'Barajar', exact: true }).click(); await visible('ritual');
}
async function draw() {
  for (let n = 0; n < 3; n++) await page.locator('.mazo button:not(:disabled)').first().click();
  assert.equal(await page.locator('.hueco button').count(), 3);
  assert.equal(await page.locator('.mazo button:not(:disabled)').count(), 0);
  await page.getByRole('button', { name: 'Dar vuelta', exact: true }).click(); await visible('revelacion');
}
async function pay(escenario) {
  await page.locator('#panel-prueba').evaluate(e => e.open = true);
  await page.locator('#panel-prueba select').selectOption(escenario);
  await page.getByRole('button', { name: /Leer el desenlace/ }).click(); await visible('pago');
  assert.equal(await page.getByRole('button', { name: 'Pagar con Mercado Pago', exact: true }).isDisabled(), true);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Pagar con Mercado Pago', exact: true }).click();
}
for (const theme of ['light', 'dark']) {
  await start();
  if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('#theme').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
  assert.equal(await page.title(), 'Tres cartas · Lumendia');
  assert.equal(await page.locator('head meta[name="robots"]').getAttribute('content'), 'noindex');
  await capture('1-intencion', theme);
  await page.locator('.intenciones button').first().click(); await capture('2-pregunta', theme);
  await page.getByRole('button', { name: 'Barajar', exact: true }).click(); await capture('3-ritual', theme);
  await draw(); await capture('4-revelacion', theme);
  const id = new URL(page.url()).searchParams.get('id');
  const before = await page.locator('#pantalla-revelacion').innerText();
  await page.goto(base + '/tarot/?simulado=1&id=' + id + '&status=approved&collection_status=approved'); await visible('revelacion');
  assert.equal(await page.locator('#pantalla-revelacion').innerText(), before);
  await page.getByRole('button', { name: /Leer el desenlace/ }).click(); await capture('5-pago', theme);
  assert.equal(await page.getByRole('button', { name: 'Pagar con Mercado Pago', exact: true }).isDisabled(), true);
  await page.getByRole('checkbox').check(); await page.getByRole('button', { name: 'Pagar con Mercado Pago', exact: true }).click();
  await page.getByRole('button', { name: 'Descargar', exact: true }).waitFor({ timeout: 20000 });
  await capture('6-desenlace', theme);
  const downloadWait = page.waitForEvent('download'); await page.getByRole('button', { name: 'Descargar', exact: true }).click();
  const download = await downloadWait; assert.equal(download.suggestedFilename(), `tres-cartas-${id}.txt`);
  await page.getByRole('button', { name: 'Copiar', exact: true }).click();
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /TEXTO DE PRUEBA/);
  await page.reload(); await page.getByRole('button', { name: 'Descargar', exact: true }).waitFor();
  console.log(`OK recorrido 360px ${theme}, restauración, URL falsificada, descarga y portapapeles`);
}
for (const escenario of ['demora', 'sin_confirmar', 'rechazado', 'error_ia']) {
  await start(); await choose(); await draw(); await pay(escenario);
  if (escenario === 'rechazado') {
    await page.getByRole('heading', { name: 'Mercado Pago no aprobó el pago' }).waitFor();
    await page.getByRole('button', { name: 'Intentar de nuevo' }).click(); await visible('pago');
  } else if (escenario === 'error_ia') {
    await page.getByRole('heading', { name: 'No pudimos escribir tu lectura' }).waitFor({ timeout: 20000 });
    assert.match(await page.locator('#pantalla-desenlace').innerText(), /tarot@lumendia.com.ar/);
  } else {
    await page.getByRole('heading', { name: 'Todavía no tenemos la confirmación' }).waitFor({ timeout: 22000 });
    if (escenario === 'demora') {
      await page.waitForTimeout(11000); await page.reload();
      await page.getByRole('button', { name: 'Descargar', exact: true }).waitFor({ timeout: 10000 });
    }
  }
  console.log(`OK pago ${escenario}`);
}
await start(); await page.locator('.intenciones button').first().click();
await page.locator('#pantalla-pregunta input').fill('¿Tengo cáncer?'); await page.getByRole('button', { name: 'Barajar', exact: true }).click();
await page.getByRole('button', { name: 'Cambiar la pregunta' }).click(); assert.equal(await page.locator('#pantalla-pregunta input').inputValue(), '¿Tengo cáncer?');
await page.locator('#pantalla-pregunta input').fill('No quiero vivir más.'); await page.getByRole('button', { name: 'Barajar', exact: true }).click();
assert.equal(await page.locator('#pantallas .carta').count(), 0);
assert.equal(await page.locator('#pantalla-bloqueo a[href^="tel:"]').count(), 5);
await page.getByRole('button', { name: 'Volver', exact: true }).click(); await visible('intencion');
await page.goto(base + '/tarot/?simulado=1&id=no-existe'); await page.getByRole('heading', { name: 'No encontramos esta tirada' }).waitFor();
assert.deepEqual(imagenes, []); assert.deepEqual(errores, []);
console.log('OK bloqueos, teléfonos, ID inexistente, cero peticiones de láminas y cero errores de consola');
await writeFile(new URL('../../.local/tarot/browser-result.txt', import.meta.url), 'OK: 2 temas a 360px, 12 capturas, 5 resultados de pago, restauración, URL falsificada, checkbox, descarga, portapapeles, bloqueos, teléfonos, noindex, sin overflow, sin errores de consola ni peticiones de láminas.\n');
await browser.close();


