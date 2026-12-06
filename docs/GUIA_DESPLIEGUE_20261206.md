# SOLUCAR MÁS · Guía de despliegue (vigente) — 06-12-2026

Esta guía reemplaza las instrucciones de despliegue de funciones anteriores. En particular, **corrige el paso 3 de `LEEME_POSTVENTA_20261129.md`**, que pedía reemplazar la función `webpay` por el `index.ts` de la raíz.

> **Regla de oro:** la versión desplegada en Supabase es la fuente de verdad. Antes de cambiar una función, descárgala y guárdala en el repositorio. Nada de esta guía se activa solo con subir archivos a GitHub: GitHub Pages solo publica HTML, CSS y JS.

---

## 1. Qué es cada `index.ts` del ZIP (aclaración)

| Archivo en el ZIP | Qué es realmente | Qué hacer |
|---|---|---|
| `index.ts` (raíz) | Función **webpay**, versión **antigua**. **No consulta patentes.** Solo atiende `iniciar`, `retorno`, `estado` y `postventa-admin`. | **No desplegar.** Se conserva como respaldo con un aviso en su cabecera. |
| `index (1).ts` (raíz) | Función **contacto** (Resend). | Copiada sin cambios a `supabase/functions/contacto/index.ts`. Antes de desplegar, compárala con la versión publicada. |
| `supabase/functions/webpay/index.ts` | **La versión desplegada** (compartida por Alonso el 06-12-2026, con seguimiento, simuladores, cupones y outbox) + la reserva de stock (bloques `RESERVA-STOCK`). | Desplegar **solo después** de aplicar `20261206_reserva_stock.sql`. Respaldo literal de la versión desplegada: `docs/respaldos/webpay_index_desplegado_20261206.ts`. |
| `supabase/functions/vehiculo-patente/index.ts` | Función **nueva y opcional** (etapa 1) para consultar datos técnicos por patente. Lee AutoRiesgo igual que `enviar-cotizacion` (solo `vehicle_data`). | Desplegar solo si quieres la consulta previa en el formulario. |
| `supabase/functions/enviar-cotizacion/index.ts` | **Código RECUPERADO** (copia de la versión desplegada, compartida por Alonso el 06-12-2026). Hace su propia consulta a AutoRiesgo y envía los dos correos. Respaldo literal: `docs/respaldos/enviar-cotizacion_index_desplegado_20261206.ts`. | **No hace falta redesplegarla**: no se modificó. Ver `LEEME.md` de la carpeta. |

Por qué el `index.ts` de la raíz no sirve: el sitio actual llama a `webpay?accion=seguimiento-publico` (seguimiento.js), `seguimiento-admin` y `simular-postventa` (administracion.js), y el checkout aplica cupones. Esas rutas no existen en ese archivo. Desplegarlo rompería el seguimiento de pedidos, las herramientas de prueba y los cupones.

---

## 2. Mapa de funciones Supabase

| Función (nombre de despliegue) | Quién la llama (archivo → acción) | Código en el repositorio | Verify JWT | Secretos que necesita |
|---|---|---|---|---|
| `webpay` | `pago.js` → `?accion=iniciar` · Transbank → `?accion=retorno` · `pago-resultado.html` → `?accion=estado` · `administracion.js` → `postventa-admin`, `seguimiento-admin`, `simular-postventa` · `seguimiento.js` → `seguimiento-publico` | `supabase/functions/webpay/index.ts` (desplegada + reserva). Diferencias exactas: `docs/webpay_reserva_stock.patch` | **Desactivado** (Transbank vuelve sin JWT; el código valida tokens y permisos) | `WEBPAY_ENV`, `WEBPAY_COMMERCE_CODE`, `WEBPAY_API_KEY`, `WEBPAY_SITE_URL`, `WEBPAY_CATALOG_READY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `RESEND_API_KEY`, `SALES_FROM_EMAIL` (o `CONTACT_FROM_EMAIL` / `QUOTE_FROM_EMAIL`) |
| `enviar-cotizacion` | `app.js` (formulario de cotización) · `diagnostico-cotizaciones.html` | `supabase/functions/enviar-cotizacion/index.ts` (recuperado, sin cambios) | **Desactivado** | `RESEND_API_KEY`, `QUOTE_FROM_EMAIL`; `TURNSTILE_SECRET_KEY` solo si integras el widget |
| `contacto` | `contacto-directo.js` (formulario de contacto) | `supabase/functions/contacto/index.ts` (copia del ZIP) | **Desactivado** | `RESEND_API_KEY`, `CONTACT_FROM_EMAIL` (o `QUOTE_FROM_EMAIL`) |
| `vehiculo-patente` (recomendada, nueva) | `app.js` → identificación automática al escribir la patente en la cotización (sin ella, el formulario funciona igual y `enviar-cotizacion` identifica el vehículo en el servidor) | `supabase/functions/vehiculo-patente/index.ts` | **Desactivado** | Ninguno |

`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` y `SUPABASE_ANON_KEY` los inyecta Supabase automáticamente. **Nunca** copies la service role key al navegador ni a GitHub.

RPC y tablas públicas que usa el sitio (deben existir; su SQL no venía completo en el ZIP): `sm_catalog_fitment_v3`, `sm_categories_public_v2`, `sm_quote_catalog`, `sm_catalog_page_v1`, `sm_ops_public_settings`, `sm_ops_coupon_quote`, `sm_ops_read`, `sm_ops_write`, `is_store_admin`, `list_webpay_sales`, `update_webpay_fulfillment`, tabla `store_products`. Para recuperarlos sin riesgo ejecuta `supabase/sql/20261206_diagnostico_solo_lectura.sql` (solo lectura) y guarda el resultado, o usa `supabase db dump --schema public` (requiere CLI).

---

## 3. Orden de instalación

Haz todo primero en un **proyecto Supabase de pruebas** (o una rama de base de datos) y con `WEBPAY_ENV=integration`. No cambies el ambiente con pagos en curso.

1. **Respaldo.** Supabase → Database → Backups (o `supabase db dump`). Descarga el código de `contacto`:
   ```
   supabase functions download contacto --project-ref xbinmvvhaymmlykhtpda
   ```
   Guárdalo en `supabase/functions/contacto/index.ts` y haz commit **antes** de editar nada. (`webpay` y `enviar-cotizacion` ya están respaldadas en `docs/respaldos/`; confirma con el panel que siguen idénticas a lo publicado hoy.)
2. **Diagnóstico (solo lectura):** ejecuta `supabase/sql/20261206_diagnostico_solo_lectura.sql` y guarda el resultado.
3. **Migraciones SQL, en este orden** (las dos primeras ya deberían estar aplicadas; son idempotentes):
   1. `20261104_webpay_orders.sql`
   2. `20261129_postventa.sql`
   3. **`supabase/sql/20261206_reserva_stock.sql`** (nueva: reserva de stock). Aditiva. Reversión: `supabase/sql/20261206_reserva_stock_reversion.sql`.
4. **Función `webpay`:** despliega `supabase/functions/webpay/index.ts` (ya es tu versión publicada + la reserva): `supabase functions deploy webpay --no-verify-jwt`. Si en el panel la función cambió después del 06-12-2026, aplica en cambio `docs/webpay_reserva_stock.patch` sobre esa versión.
   - ⚠ Si despliegas la función nueva **sin** la migración del paso 3.3, los pagos fallan al iniciar (no se cobra nada, pero no se puede comprar). Si ejecutas la migración **sin** cambiar la función, todo sigue exactamente como antes: la migración **no modifica** `finalize_webpay_sale` (solo agrega tabla, columna y funciones nuevas).
5. **Funciones opcionales:** `supabase functions deploy vehiculo-patente --no-verify-jwt`. `contacto` solo si confirmaste que la copia es igual o mejor que la desplegada.
6. **Sitio web (GitHub Desktop):** copia los archivos del ZIP sobre el repositorio, revisa los cambios, commit y Push. Las versiones `?v=20261206…` (p. ej. `app.js?v=20261206d`) fuerzan a los navegadores a descargar los JS nuevos.
7. **Validación en integración** (§5). Solo después, y con tu autorización, producción.

---

## 4. Cambios en la función webpay (bloques `RESERVA-STOCK`)

Sobre tu versión publicada se cambiaron solo estos puntos (`docs/webpay_reserva_stock.patch`, 7 bloques). Todo lo demás (seguimiento, simuladores, cupones, outbox, plantillas, conciliación y bloqueo de producción) quedó idéntico.

1. Cabecera: aviso de que requiere la migración.
2. Nueva función auxiliar `releaseStock(id, reason)` → `sm_release_order_stock`.
3. `start()`, tras registrar el pedido y **antes** de Transbank: `sm_reserve_order_stock` (todo o nada). Falta stock → 409 sin cobro; error de base → 503 y pedido `failed`.
4. `start()`, si Transbank falla al crear la transacción → libera la reserva.
5. `finishResult()`, pago aprobado → `sm_finalize_reserved_sale` (en vez de llamar directo a `finalize_webpay_sale`; el envoltorio la llama por dentro, en la misma transacción).
6. `finishResult()`, pago rechazado → libera. Si queda `review` no se libera (el banco aún no confirma).
7. `callback()`, las dos vías de anulación (`TBK_TOKEN` y `TBK_ORDEN_COMPRA`) → liberan.

**Por qué un envoltorio y no reemplazar `finalize_webpay_sale`:** tu versión desplegada de esa función SQL probablemente es más nueva que la del ZIP (cupones, `tracking_key`, etapas nuevas). Reemplazarla podría borrar esa lógica. El envoltorio la conserva tal cual: devuelve las unidades reservadas y en la misma transacción `finalize_webpay_sale` las descuenta, con las filas bloqueadas (descuento neto: uno). Si faltara stock sin reserva vigente, devuelve lo que se haya descontado en las demás líneas (nunca parcial) y deja el pedido en revisión.

**Comprobación recomendada antes de migrar (solo lectura):**
```sql
select pg_get_functiondef('public.finalize_webpay_sale(uuid,jsonb)'::regprocedure);
```
Debe existir con esa firma y descontar `store_products.stock` al confirmar. Si su comportamiento es distinto, compártelo antes de desplegar.

---

## 5. Cómo validar antes de producción

**Base de datos (sin tocar Supabase):** `supabase/tests/reserva_stock/test_stock.sh` reproduce las pruebas en un PostgreSQL local (dos transacciones simultáneas por la última unidad, carrito con una línea sin stock, rechazo, vencimiento, confirmación repetida, permisos). Resultado en este entorno: 33/33 casos correctos. Además, `supabase/tests/webpay_e2e/` ejecuta la función webpay real (Deno) contra PostgreSQL local con Transbank y Resend simulados: 19/19 (la versión sin cambios reproduce el fallo: dos clientes llegan a Transbank por la última unidad).

**En el proyecto de pruebas, con `WEBPAY_ENV=integration`:** el modo integración **no reserva ni descuenta stock real** (a propósito). Para probar la reserva de punta a punta usa una base de pruebas donde puedas poner temporalmente `environment='production'` en pedidos simulados, igual que en el script, **sin credenciales de producción de Transbank**.

Lista de verificación:
- Compra de integración aprobada → resultado correcto, sin cobro real.
- Pago anulado o rechazado → el carrito se conserva y `store_stock_reservations` muestra la reserva `released`.
- Repetir el retorno de Transbank → una sola orden, el stock no baja dos veces.
- Catálogo caído (puedes simularlo cambiando temporalmente la URL en una copia local) → el checkout muestra «No pudimos cargar el catálogo» con «Reintentar».
- `select * from store_stock_reservations where state='held' and expires_at < now();` debe quedar vacío tras llamar `select public.sm_release_expired_stock();` (o programarlo con pg_cron, ver el final del SQL).

---

## 6. Reversión

1. Vuelve a desplegar el respaldo `docs/respaldos/webpay_index_desplegado_20261206.ts` (o el que descargaste) como función `webpay`.
2. Ejecuta `supabase/sql/20261206_reserva_stock_reversion.sql` (devuelve al stock las reservas vigentes y elimina las funciones nuevas; `finalize_webpay_sale` nunca se tocó; conserva la tabla como historial).
3. En GitHub, revierte el commit del sitio si hace falta.
