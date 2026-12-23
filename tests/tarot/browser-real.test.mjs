import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import textos from '../../public/tarot/data/textos.json' with { type: 'json' };
import datos from '../../public/tarot/data/cards.json' with { type: 'json' };

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined, headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  let status = 'pendiente_pago', errorCrear = 0, resultado = 'tema', errorLeer = 0, errorConfig = false, lecturas = 0;
  let consultas = 0, vencida = false, motivo;
  const lecturaReal = 'Primer párrafo con <b>texto literal</b>.\n\nSegundo párrafo.\n\n¿Con qué te quedás?';
  const tirada = { id: 'Prueba123456', intencion: 'general', pregunta: '', cartas: datos.cartas.slice(0,3).map(c => c.id), conector_idx: 0 };
  await context.route('**/api/tarot/**', async route => {
    consultas++;
    const path = new URL(route.request().url()).pathname;
    let code = 200, body;
    if (path.endsWith('/config')) {
      if (errorConfig) { errorConfig = false; await route.abort('failed'); return; }
      body = { precio_ars: 2500, modo_prueba: true };
    } else if (path.endsWith('/pago')) {
      status = 'confirmando'; body = { url: 'https://checkout.example.test/pagar' };
    } else if (path.endsWith('/tiradas') && route.request().method() === 'POST') {
      code = errorCrear || 201; body = errorCrear === 422 ? { resultado } : errorCrear ? {} : { id: tirada.id };
    } else {
      lecturas++; code = errorLeer || 200;
      body = { ...tirada, estado: status, vencida, motivo, ...(status === 'lista' && !vencida ? { lectura: lecturaReal } : {}) };
    }
    await route.fulfill({ status: code, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await context.route('https://checkout.example.test/**', route => route.fulfill({ contentType: 'text/html', body: '<p>Checkout de prueba</p>' }));
  const visible = id => page.locator('#pantalla-' + id).waitFor({ state: 'visible' });
  async function elegir(base) {
    await page.goto(base + '/tarot/'); await visible('intencion');
    assert.equal(await page.locator('#prueba').isVisible(),true);
    assert.equal(await page.locator('#panel-prueba').isVisible(),false);
    assert.equal(await page.locator('head meta[name="tarot-api"]').getAttribute('content'),'/api/tarot');
    await page.locator('.intenciones button').first().click();
    await page.getByRole('button',{ name:'Barajar',exact:true }).click();
    for (let i=0;i<3;i++) await page.locator('.mazo button:not(:disabled)').first().click();
    await page.getByRole('button',{name:'Dar vuelta',exact:true}).click();
  }
  for (const base of ['http://127.0.0.1:4382','http://localhost:4382']) {
    status = 'pendiente_pago'; await elegir(base); await visible('revelacion');
    await page.getByRole('button',{name:/Leer el desenlace/}).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button',{name:'Pagar con Mercado Pago',exact:true}).click();
    await page.waitForURL('https://checkout.example.test/pagar');
    await page.goto(`${base}/tarot/?id=${tirada.id}&payment_id=999&status=approved&collection_status=approved&merchant_order_id=22&preference_id=33&external_reference=44`);
    await page.getByRole('heading',{name:textos.desenlace.confirmando_titulo,exact:true}).waitFor();
    assert.equal(new URL(page.url()).search, '?id=' + tirada.id);
    assert.equal(await page.getByRole('button',{name:'Descargar',exact:true}).count(),0);
    status = 'lista'; await page.getByRole('button',{name:'Descargar',exact:true}).waitFor({timeout:10000});
    console.log(`OK API real ${base}: retorno limpio, confirmación del servidor y lectura`);
  }
  const base = 'http://127.0.0.1:4382';
  for (resultado of ['tema','crisis']) {
    errorCrear = 422; await elegir(base); await visible('bloqueo');
    assert.equal(await page.locator('#pantalla-bloqueo h1').innerText(),textos['bloqueo_' + resultado].titulo);
    if (resultado === 'crisis') assert.equal(await page.locator('#pantallas .carta').count(),0);
  }
  // El texto del servidor se muestra en párrafos sin interpretar HTML.
  errorCrear = 0; status = 'lista';
  await page.goto(base + '/tarot/?id=' + tirada.id); await visible('desenlace');
  assert.equal(await page.locator('.lectura-final p').count(), 3);
  assert.equal(await page.locator('.lectura-final b').count(), 0);
  assert.equal(await page.locator('.lectura-final p').first().textContent(), 'Primer párrafo con <b>texto literal</b>.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: textos.desenlace.copiar, exact: true }).click();
  assert.equal((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n'), lecturaReal);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: textos.desenlace.descargar, exact: true }).click()]);
  const { readFile } = await import('node:fs/promises');
  assert.ok((await readFile(await download.path(), 'utf8')).includes(lecturaReal));
  vencida = true;
  await page.reload(); await visible('desenlace');
  assert.equal(await page.locator('.resultado-cartas article').count(), 3);
  assert.equal(await page.getByText(textos.desenlace.vencida_titulo, { exact: true }).isVisible(), true);
  assert.equal(await page.locator('.lectura-final').count(), 0);
  assert.equal(await page.getByRole('button', { name: textos.desenlace.descargar, exact: true }).count(), 0);
  vencida = false; status = 'error_ia'; motivo = 'crisis';
  await page.reload(); await visible('bloqueo');
  assert.equal(await page.getByText(textos.desenlace.crisis_pago_texto, { exact: true }).isVisible(), true);
  for (const linea of [...textos.bloqueo_crisis.lineas, textos.bloqueo_crisis.emergencia]) {
    assert.equal(await page.locator('#pantalla-bloqueo a[href="tel:' + linea.tel + '"]').isVisible(), true);
  }
  assert.equal(await page.locator('#pantallas .carta').count(), 0);
  motivo = undefined;
  await page.reload(); await visible('desenlace');
  assert.equal(await page.getByRole('heading', { name: textos.desenlace.error_titulo }).isVisible(), true);
  console.log('OK párrafos seguros, copia/descarga, vencimiento, crisis pagada y error común');
  status = 'pendiente_pago';
  for (errorCrear of [429,500]) {
    await elegir(base); await visible('error-local');
    assert.ok((await page.locator('#pantalla-error-local').innerText()).includes(errorCrear === 429 ? textos.errores.limite_texto : textos.errores.red_texto));
    errorCrear = 0; await page.getByRole('button',{name:'Probar de nuevo',exact:true}).click(); await visible('revelacion');
  }
  errorConfig = true; await page.goto(base + '/tarot/'); await visible('error-local');
  await page.getByRole('button',{name:'Probar de nuevo',exact:true}).click(); await visible('intencion');
  status = 'confirmando';
  await page.goto(`${base}/tarot/?id=${tirada.id}&rapido=1`);
  await page.getByRole('heading',{name:textos.desenlace.confirmando_titulo,exact:true}).waitFor();
  errorLeer = 503; await visible('error-local'); errorLeer = 0;
  await page.getByRole('button',{name:'Probar de nuevo',exact:true}).click();
  await page.getByRole('heading',{name:textos.desenlace.demora_titulo,exact:true}).waitFor({timeout:22000});
  await page.getByRole('button',{name:textos.desenlace.demora_reintentar_boton,exact:true}).click(); await visible('pago');
  // Un host no local nunca puede activar el mock con parámetros de URL.
  await context.route('https://publico.example.test/**', async route => {
    const u = new URL(route.request().url());
    const local = await context.request.get(base + u.pathname + u.search);
    await route.fulfill({ response: local });
  });
  // La ruta API debe registrarse después de la ruta genérica (precedencia de Playwright).
  await context.route('https://publico.example.test/api/tarot/config', async route => {
    consultas++; await route.fulfill({ contentType:'application/json',body:JSON.stringify({precio_ars:2500,modo_prueba:false}) });
  });
  const antes = consultas;
  await page.goto('https://publico.example.test/tarot/?simulado=1'); await visible('intencion');
  assert.ok(consultas > antes); assert.equal(await page.locator('#panel-prueba').isVisible(),false);
  assert.equal(await page.locator('#prueba').isVisible(),false); assert.equal(new URL(page.url()).search,'');
  assert.deepEqual(errors,[]); assert.ok(lecturas > 0);
  console.log('OK 422 tema/crisis, 429, 5xx, desconexión, reintento, demora y simulación bloqueada fuera de localhost');
} finally { await browser.close(); }
