import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined });
const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
const page = await context.newPage();
for (const theme of ['light', 'dark']) {
  await page.goto('http://127.0.0.1:4382/tarot/?simulado=1');
  await page.locator('.intenciones button').first().waitFor();
  if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('#theme').click();
  for (const step of ['intencion', 'pregunta', 'ritual', 'revelacion', 'pago']) {
    const result = await new AxeBuilder({ page }).include('#tarot').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
    assert.deepEqual(result.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })), [], `${theme} ${step}`);
    if (step === 'intencion') await page.locator('.intenciones button').first().click();
    if (step === 'pregunta') await page.getByRole('button', { name: 'Barajar', exact: true }).click();
    if (step === 'ritual') {
      const first = page.locator('.mazo button').first(); await first.focus(); await page.keyboard.press('Enter');
      for (let n = 0; n < 2; n++) await page.locator('.mazo button:not(:disabled)').first().click();
      await page.getByRole('button', { name: 'Dar vuelta', exact: true }).click();
    }
    if (step === 'revelacion') await page.getByRole('button', { name: /Leer el desenlace/ }).click();
  }
  console.log(`OK axe WCAG AA ${theme}, selección por teclado`);
}
await page.setViewportSize({ width: 1440, height: 900 });
assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
console.log('OK escritorio 1440px sin overflow');
await browser.close();


