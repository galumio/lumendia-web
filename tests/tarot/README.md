Tres cartas agrega `/tarot/` a Astro con seis pantallas y cartas tipográficas. El Pedido 2 usa la API del Worker por defecto; la simulación del Pedido 1 se conserva únicamente con `?simulado=1` en localhost o 127.0.0.1. Reutiliza `Base.astro` sin modificarlo. `_Head.astro` agrega título, `noindex` y el meta `tarot-api`, conservando los assets del layout. Ver [backend y prueba manual](../../worker/README.md).

Decisiones de implementación:

- Los assets están en `public/tarot/`; `cards.json` no cambia y `textos.json` contiene la nueva versión provista por Gastón.
- El sitemap enumera sus rutas explícitamente y ya excluye tarot.
- El pie mide su altura mediante `ResizeObserver`. El contenedor reserva esa altura más 40 px y los controles tienen margen de desplazamiento para el aviso fijo.
- El filtro excluye `embarazoso`, `embarazosa`, `embarazosos` y `embarazosas`, conservando el bloqueo de embarazo.
- `api-simulada.js` conserva la simulación original en localStorage y nunca acepta parámetros de retorno como comprobación de pago. Si el almacenamiento falla, usa memoria durante la sesión; en ese caso no persiste al recargar. `api.js` hace fetch al Worker y distingue 422, 429, errores HTTP y errores de red.
- La URL simulada se aplica con History; el checkout real navega con `location.assign`. Al volver de MP se eliminan sus parámetros y se consulta el estado al Worker.
- El panel aparece solo con el mock y reutiliza los textos provistos: `3 · Desenlace` = aprobado; `Todavía no tenemos la confirmación` = aprobado con demora; `Confirmando el pago…` = sin confirmar; las otras opciones indican rechazo y error. `configurarPrueba` es una extensión exclusiva del mock.
- Las contracciones de los conectores se resuelven en el motor sin modificar los datos.
- La medición del layout se deshabilita con su prop existente.

Pruebas manuales, sin cambios a workflows:

```sh
node tests/tarot/filtro.test.mjs
node tests/tarot/motor.test.mjs
node tests/tarot/api.test.mjs
node --test tests/tarot/api-real.test.mjs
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
node tests/tarot/browser-real.test.mjs
```

Se usa Playwright ya instalado en el repo (Edge en Windows; Chromium en otros sistemas). Las capturas y el resumen del navegador se generan en `.local/tarot/`, ignorado por Git. Las salidas y evidencias se conservan en el PR, no como archivos versionados.

El filtro comprueba 48 casos; el motor valida 22 cartas, ocho textos por carta, nueve combinaciones de tonos y 1.000 tiradas. La API prueba los cinco escenarios y almacenamiento bloqueado. El navegador recorre las seis pantallas a 360 px en ambos temas, verifica la reserva del pie y que cada texto, carta y control pueda desplazarse por encima del aviso. También comprueba pago, restauración, URL falsificada, bloqueo, descarga y portapapeles. Axe comprueba WCAG A/AA en las cinco pantallas previas al pago, teclado y escritorio a 1440 px; no reemplaza una auditoría manual completa.

`api-real.test.mjs` verifica la URL base, métodos, cuerpos, caché y errores. `browser-real.test.mjs` carga la implementación real de fetch con respuestas HTTP controladas por Playwright: prueba ambos hosts locales, checkout externo y retorno, estado confirmado por servidor, 422 tema/crisis, 429, 5xx, desconexión y reintento, demora y prohibición del mock en otro host. No realiza compras contra Mercado Pago. Para probar el Worker y D1 en memoria: `npm.cmd test --prefix worker` (32 tests). El recorrido real en workers.dev queda a cargo de Gastón tras el despliegue de prueba.

`npm run build` ejecuta la compilación institucional temporal del repo, no Astro. Para verificar `/tarot/`, se ejecuta también `node scripts/astro.mjs build`, que genera 65 páginas en `dist/`. No se modificaron los scripts ni la configuración.

El JSON mantiene `lineas_verificadas_para_publicar: false`; esa revisión editorial sigue pendiente antes de publicar. Esta rama no debe mergearse ni publicarse durante el modo prueba.

Pedido 3: el navegador de API real también verifica párrafos seguros, copia y descarga del texto completo, tres cartas sin lectura ni descarga al vencer, y crisis después del pago con todas las líneas tel: y el aviso de devolución. En Windows se normalizan CRLF del portapapeles al comparar.
