# Tres cartas · backend de prueba

Worker para Checkout Pro (Preferences API), D1 y lecturas con Gemini mediante fetch, sin SDK ni dependencias de runtime. La rama `tarot-pedido-3` parte de `origin/tarot-pedido-2` (`874aebd`), en el worktree `C:\Desarrollo\Lumendia-pedido-3`; no se debe mergear ni publicar el sitio durante esta etapa. Gastón realiza el despliegue de prueba en `workers.dev` y la compra con sus cuentas de prueba.

## Requisitos y pruebas locales (PowerShell)

Node **22.13.0 o posterior**; recomendado **24**, como el workflow. En Node 23 se necesita 23.4.0 o posterior. `node:sqlite` puede mostrar un aviso experimental. Los tests verifican la versión antes de importarlo y usan `DatabaseSync` en memoria; no llaman a Mercado Pago, Gemini ni Cloudflare.

```powershell
cd C:\Desarrollo\Lumendia\worker
node -v
npm.cmd ci
npm.cmd test
npx.cmd wrangler deploy --dry-run
```

`--dry-run` solo genera el bundle. Si Wrangler avisa que hay varios entornos, el nivel superior corresponde a prueba; no seleccionar `produccion`. En entornos con escritura restringida se pueden mantener sus archivos auxiliares dentro del checkout:

```powershell
$env:XDG_CONFIG_HOME = "$PWD\.wrangler\config"
$env:WRANGLER_LOG_PATH = "$PWD\.wrangler\logs"
$env:WRANGLER_SEND_METRICS = "false"
npx.cmd wrangler deploy --dry-run
```

## Archivos

| Archivo | Función |
| --- | --- |
| `wrangler.jsonc` | Configuración de prueba y entorno de producción reservado; IDs de D1 sin completar. |
| `migrations/0001_inicial.sql` | Tiradas y pagos; permite vaciar pregunta y lectura sin cambiar el esquema. |
| `src/index.js` | Router, firma antes de procesar webhooks y respuestas de error sin datos privados. |
| `src/http.js` | JSON sin caché, CORS exacto, validación de precio y límites por IP. |
| `src/tiradas.js` | Validación compartida con el frontend, creación, preferencia y conciliación. |
| `src/mercadopago.js` | Fetch de preferencias, pagos y búsquedas paginadas; HMAC con Web Crypto. |
| `src/pagos.js` | Idempotencia por pago y por tirada, validación de moneda y monto. |
| `src/lectura.js` | `generarLectura(tirada, env, deps)`: hasta dos intentos por ejecución y cuatro acumulados. |
| `src/gemini.js`, `src/prompt.js`, `src/validar-lectura.js` | Cliente fetch, prompt y validación de las lecturas. |
| `src/limpieza.js`, `migrations/0002_motivo.sql` | Retención de 90 días, motivo y vencimiento. |
| `test/lectura.test.mjs` | Gemini falso, recuperación concurrente, validación y cron. |
| `test/helpers.mjs` | Adaptador de D1 sobre SQLite en memoria, con batch transaccional. |
| `test/worker.test.mjs` | Diez casos obligatorios más concurrencia, CORS, límites, errores y firma. |
| `scripts/reenviar-webhook.mjs` | Reenvío firmado desde la terminal, sin guardar la clave ni imprimir la firma. |

El Worker importa directamente `public/tarot/js/filtro.js` y los JSON públicos. No duplica listas ni cambia `cards.json`. Se conserva la exclusión de `worker` del análisis de Astro que ya tenía `tsconfig.json`. No se cambian workflows.

## Decisiones de integración

Se verificaron el 10/12/2026 la [configuración de Wrangler](https://developers.cloudflare.com/workers/wrangler/configuration/) y los [bindings de rate limiting](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/). La sintaxis `ratelimits` de la consigna sigue vigente. Variables y bindings se repiten en `env.produccion`; no hay rutas de producción en el nivel superior. Los límites de Cloudflare son aproximados y por ubicación, no contadores globales estrictos.

Checkout Pro usa `init_point` también con usuarios de prueba: así lo especifica el [material oficial de integración de Mercado Pago](https://http2.mlstatic.com/frontend-assets/dx-devsite/devprogram/2023-07-14/checkoutProES.pdf). La documentación vigente describe las [cuentas de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/test-accounts) y el [recorrido de compra de prueba](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases). El token de la cuenta vendedora de prueba puede empezar con `APP_USR`; no inferir si es de prueba solamente por su prefijo. Gastón debe seleccionar las credenciales de prueba de la aplicación.

La preferencia excluye ticket/atm, usa modo binario, vence a los 30 minutos y fija el precio de `PRECIO_ARS`. El retorno conserva exactamente el origen permitido. `auto_return` se incluye solo con HTTPS. Si MP exige HTTPS para los retornos, usar el túnel descrito más abajo.

La `notification_url` apunta al origen del Worker e incluye `?source_news=webhooks` para recibir solo webhooks firmados, sin IPN. El webhook usa únicamente `data.id` de la URL autenticada. Omite del manifest los pares ausentes y compara los 32 bytes del HMAC sin salida anticipada. Nunca confía en el estado, monto ni referencia enviados en el cuerpo. Consulta cada pago por su ID, también después de encontrarlo por búsqueda. Si ese pago devuelve 404, registra solo `{ payment_id }` y responde 200 sin modificar D1. Los errores de red o 5xx siguen produciendo HTTP 500 en el webhook para habilitar su reintento. Si falla la conciliación al leer una tirada, registra solo `{ id }` y devuelve el estado actual con HTTP 200.

Los dos UPDATE de reclamación del pago y la tirada se ejecutan en un batch transaccional. La condición `pago_id IS NULL` impide reclamar una tirada ya pagada, sin depender de `changes()` entre sentencias. La lectura se programa con `ctx.waitUntil` solo cuando ambos modifican una fila. La ventana de conciliación de 10 segundos se adquiere mediante un UPDATE condicional antes del fetch. Los tests envían webhooks simultáneos, además de repetirlos secuencialmente.

`waitUntil` no es una cola durable. Un GET reclama con UPDATE condicional las tiradas en `generando` sin actividad durante más de 90 segundos: solo el ganador vuelve a generar. Si ya acumulan cuatro intentos pasan a `error_ia`. Cada llamada se cuenta antes del fetch; un fallo de D1 deja el estado recuperable, sin inventar una lectura ni consumir un intento que no salió. Los duplicados del webhook no vuelven a generar. Las devoluciones siguen siendo manuales.

## Preparación de la prueba remota (solo Gastón, después de revisar el PR)

No ejecutar el entorno `produccion`. No commitear secrets, `.dev.vars`, IDs reales ni cambios locales a `database_id`.

Conservar el database_id de la copia local anterior antes de reemplazarla. La nueva copia agrega GEMINI_MODEL, RETENCION_DIAS y triggers en ambos entornos. Después del PR revisado, Gastón ejecuta desde su checkout de despliegue:

```powershell
cd C:\Desarrollo\Lumendia\worker
notepad wrangler.prueba.jsonc
# Anotar el database_id de prueba y cerrar el editor.
Copy-Item wrangler.jsonc wrangler.prueba.jsonc -Force
notepad wrangler.prueba.jsonc
# Reponer el database_id anotado en COMPLETAR_ID_D1_PRUEBA y guardar.
npx.cmd wrangler d1 migrations apply tarot-prueba --remote --config wrangler.prueba.jsonc
npx.cmd wrangler secret put GEMINI_API_KEY --config wrangler.prueba.jsonc
npx.cmd wrangler deploy --config wrangler.prueba.jsonc
```

La key de Gemini debe pertenecer al proyecto de prueba con facturación activada. MP_ACCESS_TOKEN y MP_WEBHOOK_SECRET siguen siendo secrets del mismo Worker; no se reemplazan si ya están cargados.

En Mercado Pago Developers, crear una aplicación Checkout Pro, usar la cuenta vendedora y credenciales de prueba de esa aplicación y una cuenta compradora de prueba diferente. Configurar el webhook de prueba para **Pagos** en `https://tarot-lumendia.TU-SUBDOMINIO.workers.dev/api/tarot/webhook/mercadopago`, y cargar la clave secreta que proporciona MP:

```powershell
npx.cmd wrangler secret put MP_WEBHOOK_SECRET --config wrangler.prueba.jsonc
$worker = "https://tarot-lumendia.TU-SUBDOMINIO.workers.dev"
curl.exe "$worker/api/tarot/config"
npx.cmd wrangler tail --config wrangler.prueba.jsonc
```

En otra ventana, iniciar Astro:

```powershell
cd C:\Desarrollo\Lumendia
$worker = "https://tarot-lumendia.TU-SUBDOMINIO.workers.dev"
$env:PUBLIC_TAROT_API = "$worker/api/tarot"
npm.cmd run dev
```

Abrir `/tarot/` en incógnito y completar una compra con las [tarjetas de prueba oficiales](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/integration-test/test-purchases). Probar aprobación, rechazo y posterior reintento. Repetir desde `http://localhost:4321` y `http://127.0.0.1:4321`, usando el mismo origen durante cada recorrido. Verificar que vuelve con `id`, muestra confirmación y finalmente una lectura real en voseo que nombre las tres cartas. El frontend no acepta como prueba de pago los parámetros de retorno.

Si MP no permite HTTP, ejecutar `cloudflared tunnel --url http://127.0.0.1:4321`, agregar el origen HTTPS obtenido a `CORS_ORIGIN`, usarlo como `FRONT_URL` y volver a desplegar el Worker de prueba. Abrir el frontend desde ese origen.

Consultar D1 y repetir una notificación ya procesada:

```powershell
cd C:\Desarrollo\Lumendia\worker
npx.cmd wrangler d1 execute tarot-prueba --remote --config wrangler.prueba.jsonc --command "SELECT id, estado, pago_id, intentos_ia FROM tiradas ORDER BY creada_en DESC LIMIT 5"
npx.cmd wrangler d1 execute tarot-prueba --remote --config wrangler.prueba.jsonc --command "SELECT payment_id, estado_mp, procesado, nota FROM pagos ORDER BY recibido_en DESC LIMIT 5"
$claveWebhook = Read-Host "Clave del webhook" -AsSecureString
$env:MP_WEBHOOK_SECRET = [System.Net.NetworkCredential]::new('', $claveWebhook).Password
node scripts\reenviar-webhook.mjs $worker ID_DEL_PAGO
Remove-Item Env:MP_WEBHOOK_SECRET
Remove-Variable claveWebhook
```

La repetición debe conservar una fila por pago, una lectura y el mismo contador `intentos_ia` (uno si Gemini respondió bien al primer intento). Un pago aprobado distinto para la misma tirada queda marcado como duplicado. No copiar claves a comandos versionados ni al PR.

## Frontend y alcance de la entrega

**Nunca compilar ni publicar la biblioteca con `PUBLIC_TAROT_API` cargada.** Astro incorpora su valor al HTML generado y la biblioteca podría quedar apuntando al Worker de prueba. Antes de compilar, quitarla de la sesión de PowerShell y de cualquier archivo `.env` que la defina:

```powershell
Remove-Item Env:PUBLIC_TAROT_API -ErrorAction SilentlyContinue
```

Si ya se compiló con esa variable, volver a generar el build sin ella antes de cualquier publicación autorizada.

`PUBLIC_TAROT_API` se inserta en un meta del head; sin variable usa `/api/tarot`. La simulación original solo se carga con `?simulado=1` en localhost o 127.0.0.1. En ese caso se conserva el parámetro en los links para permitir recargar el mock; en la API real la limpieza deja únicamente `id` y, si existía, `rapido`. El panel de escenarios solo aparece con el mock; el banner depende de `modo_prueba`.

`textos.json` conserva exactamente los valores entregados por Gastón, incluidos el banner y el texto que anticipa IA. `lectura_demo` solo se usa en la simulación local. Los teléfonos se renderizan desde objetos `{ texto, tel }`, sin extraerlos con expresiones regulares. `lineas_verificadas_para_publicar` sigue en `false`.

Las pruebas automatizadas no reemplazan la compra contra `workers.dev`: esa aceptación queda pendiente de las cuentas, secrets y despliegue manual de Gastón. Antes de publicar siguen pendientes la política de privacidad, verificar líneas de ayuda y revisar las políticas de Mercado Pago para este servicio.

## Gemini y retención (Pedido 3)

Verificado el 22/12/2026: [Gemini 3.8 Flash](https://aistudio.google.com/docs/models/gemini-3.8-flash) sigue siendo estable. Se conserva GEMINI_MODEL=gemini-3.8-flash, configurable en ambos entornos, con thinkingConfig.thinkingLevel=LOW, temperature=0.8 y maxOutputTokens=2048. La clave viaja exclusivamente en x-goog-api-key. Cada llamada tiene un timeout de 12 segundos; solo se acepta STOP con texto público no vacío. Hay una pausa de 2 segundos antes del segundo intento. Los logs de generación incluyen únicamente ID, número de intento y código corto de error.

MARCA_CRISIS termina sin reintento en error_ia con motivo=crisis. El frontend muestra la pantalla completa de ayuda y el aviso de devolución sin pedir que la persona escriba. Las otras lecturas se validan antes de guardarlas; copiar y descargar conservan el texto completo y los párrafos se renderizan con textContent.

El cron 17 6 * * * corre diariamente a las 06:17 UTC (03:17 Argentina). En un batch borra pregunta y lectura y marca vencida; elimina pendientes/rechazadas antiguas solo si no hay pagos asociados. Conserva cartas, estados y contabilidad. RETENCION_DIAS=90 debe ser un entero positivo. Los logs del cron solo contienen cantidades de filas. Una generación que estaba en vuelo no puede reponer una lectura vencida. La API no devuelve la lectura vencida y el frontend conserva las tres cartas sin botones de copiar/descargar. No se permite iniciar otro pago para una tirada vencida.

Revisión diaria para devoluciones manuales en Mercado Pago (también las crisis, sin esperar un pedido):

```sql
SELECT id, estado, motivo, pago_id FROM tiradas
WHERE estado = 'error_ia' AND pago_id IS NOT NULL;

SELECT payment_id, tirada_id, estado_mp, monto_centavos, moneda, nota FROM pagos
WHERE nota IN ('duplicado', 'monto_incorrecto');
```

```powershell
npx.cmd wrangler d1 execute tarot-prueba --remote --config wrangler.prueba.jsonc --command "SELECT id, estado, motivo, pago_id FROM tiradas WHERE estado = 'error_ia' AND pago_id IS NOT NULL"
npx.cmd wrangler d1 execute tarot-prueba --remote --config wrangler.prueba.jsonc --command "SELECT payment_id, tirada_id, estado_mp, monto_centavos, moneda, nota FROM pagos WHERE nota IN ('duplicado', 'monto_incorrecto')"
```

No se generaron muestras reales durante el desarrollo: no se dispone de una key propia de prueba de Gemini. Gastón debe probar tres intenciones distintas y adjuntar las cartas, la pregunta y la lectura de cada una para revisión. Los textos de fixtures están identificados como datos de test y no son ejemplos de Gemini.
