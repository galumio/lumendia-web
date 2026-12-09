Tres cartas agrega `/tarot/` a Astro con seis pantallas, cartas tipográficas y pagos simulados. Reutiliza `Base.astro` sin modificarlo. `_Head.astro` agrega el título exacto y `noindex` conservando los assets del layout.

Decisiones de implementación:

- Los assets están en `public/tarot/`; los JSON provistos se conservan sin editar.
- El sitemap enumera sus rutas explícitamente y ya excluye tarot.
- El pie mide su altura mediante `ResizeObserver`. El contenedor reserva esa altura más 40 px y los controles tienen margen de desplazamiento para el aviso fijo.
- El filtro excluye `embarazoso`, `embarazosa`, `embarazosos` y `embarazosas`, conservando el bloqueo de embarazo.
- La simulación persiste en localStorage y nunca acepta parámetros de retorno como comprobación de pago. Si el almacenamiento falla, usa memoria durante la sesión; en ese caso no persiste al recargar.
- La URL simulada se aplica con History; una URL externa navega con `location.assign`, para permitir reemplazar `api.js` posteriormente.
- El panel reutiliza los textos provistos: `3 · Desenlace` = aprobado; `Todavía no tenemos la confirmación` = aprobado con demora; `Confirmando el pago…` = sin confirmar; las otras opciones indican rechazo y error. `configurarPrueba` es una extensión opcional del mock.
- Las contracciones de los conectores se resuelven en el motor sin modificar los datos.
- La medición del layout se deshabilita con su prop existente.

Pruebas manuales, sin cambios a workflows:

```sh
node tests/tarot/filtro.test.mjs
node tests/tarot/motor.test.mjs
node tests/tarot/api.test.mjs
```

Para las pruebas de navegador, primero compilar Astro y mantener el servidor local activo:

```sh
node scripts/astro.mjs build
node scripts/serve.mjs dist 4382
```

En otra terminal:

```sh
node tests/tarot/browser.test.mjs
node tests/tarot/a11y.test.mjs
```

Se usa Playwright ya instalado en el repo (Edge en Windows; Chromium en otros sistemas). Las capturas y el resumen del navegador se generan en `.local/tarot/`, ignorado por Git. Las salidas y evidencias se conservan en el PR, no como archivos versionados.

El filtro comprueba 48 casos; el motor valida 22 cartas, ocho textos por carta, nueve combinaciones de tonos y 1.000 tiradas. La API prueba los cinco escenarios y almacenamiento bloqueado. El navegador recorre las seis pantallas a 360 px en ambos temas, verifica la reserva del pie y que cada texto, carta y control pueda desplazarse por encima del aviso. También comprueba pago, restauración, URL falsificada, bloqueo, descarga y portapapeles. Axe comprueba WCAG A/AA en las cinco pantallas previas al pago, teclado y escritorio a 1440 px; no reemplaza una auditoría manual completa.

`npm run build` ejecuta la compilación institucional temporal del repo, no Astro. Para verificar `/tarot/`, se ejecuta también `node scripts/astro.mjs build`, que genera 65 páginas en `dist/`. No se modificaron los scripts ni la configuración.

El JSON mantiene `lineas_verificadas_para_publicar: false`; esa revisión editorial sigue pendiente antes de publicar. Esta rama no debe mergearse ni publicarse durante el modo prueba.
