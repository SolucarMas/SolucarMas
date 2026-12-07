# Solucar Más V3.0 · Guía de despliegue (vigente)

Actualizada: 07-12-2026, al cierre de las **fases 5 y 6** (asistente, SEO, rendimiento, accesibilidad, analítica, pruebas).
Hechas: 1, 2, 5 y 6. Pendientes: 3 y 4 (esperan el resultado del SQL de esquema de solo lectura).
Reemplaza a `docs/GUIA_DESPLIEGUE_20261206.md`, que se conserva como historial.
Se irá ampliando al cierre de cada fase.

> Regla de oro: todo primero en un **proyecto Supabase de pruebas** (o rama de base de datos) y con
> `WEBPAY_ENV=integration`. Nada de esto se ha desplegado ni se ha cobrado nada.

---

## 1. Qué archivo corresponde a cada Edge Function

| Función en Supabase | Archivo en el repositorio | Estado | Verify JWT |
|---|---|---|---|
| `webpay` | `supabase/functions/webpay/index.ts` | Tu versión desplegada + reserva de stock (06-12) + pagos pendientes y límite de intentos (fase 1). Diferencias: `docs/webpay_reserva_stock.patch` y `docs/v3/fase1/webpay.patch`. Respaldo literal de lo publicado: `docs/respaldos/webpay_index_desplegado_20261206.ts`. | Desactivado |
| `enviar-cotizacion` | `supabase/functions/enviar-cotizacion/index.ts` | Tu versión desplegada + límite de envíos y logos corregidos (fase 1). Diferencias: `docs/v3/fase1/enviar-cotizacion.patch`. Respaldo literal: `docs/respaldos/enviar-cotizacion_index_desplegado_20261206.ts`. | Desactivado |
| `contacto` | `supabase/functions/contacto/index.ts` | Copia del ZIP + límite de envíos. **Compárala con la publicada antes de desplegar** (su código publicado no se ha visto). | Desactivado |
| `vehiculo-patente` (opcional, nueva) | `supabase/functions/vehiculo-patente/index.ts` | Lee AutoRiesgo igual que `enviar-cotizacion` + límite persistente. | Desactivado |

**No despliegues nunca** los archivos de `docs/respaldos/obsoletos/` (`index.ts` y `index (1).ts` antiguos de la raíz).

## 2. Migraciones SQL, en este orden

| # | Archivo | Qué hace | Depende de | Reversión |
|---|---|---|---|---|
| 0 | `supabase/sql/historico/*.sql` | Ya aplicadas en producción (esquema, webpay_orders, postventa). **No volver a ejecutarlas.** | – | – |
| 1 | `supabase/sql/20261206_reserva_stock.sql` | Reserva de stock todo o nada. | 0 | `20261206_reserva_stock_reversion.sql` |
| 2 | `supabase/sql/20261207_limite_solicitudes.sql` | Contadores anti-abuso (sin IP, solo hash). | nada | `20261207_limite_solicitudes_reversion.sql` |
| 3 | `supabase/sql/20261207_reserva_pagos_pendientes.sql` | Una reserva vencida con pago en Transbank ya no se libera sola. | 1 | `20261207_reserva_pagos_pendientes_reversion.sql` |

Todas son aditivas: no borran tablas, columnas ni datos. La 3 se niega a ejecutarse si falta la 1.

Consultas de **solo lectura** (no cambian nada, ejecútalas cuando quieras y envíame los resultados):
`supabase/sql/20261206_diagnostico_solo_lectura.sql` y `supabase/sql/20261207_recuperar_esquema_solo_lectura.sql`.

## 3. Orden de instalación

1. **Respaldo.** Supabase → Database → Backups (o `supabase db dump`). Guarda también el código publicado de `contacto`
   (`supabase functions download contacto --project-ref xbinmvvhaymmlykhtpda`).
2. **Esquema real (solo lectura):** ejecuta `20261207_recuperar_esquema_solo_lectura.sql` y guarda los CSV.
3. **Migraciones** 1 → 2 → 3 de la tabla anterior, en el SQL Editor.
4. **Funciones**, en este orden (cada una funciona aunque la siguiente aún no esté):
   ```
   supabase functions deploy webpay --no-verify-jwt
   supabase functions deploy enviar-cotizacion --no-verify-jwt
   supabase functions deploy vehiculo-patente --no-verify-jwt   (opcional)
   supabase functions deploy contacto --no-verify-jwt           (solo tras compararla)
   ```
   - Si despliegas `webpay` **sin** la migración 1, los pagos no pueden iniciarse (no se cobra nada). Sin las migraciones 2 y 3 sí funciona: no limita intentos y avisa en los registros.
5. **Mantenimiento de pagos pendientes (recomendado):** crea el secreto `WEBPAY_MAINTENANCE_SECRET`
   (texto aleatorio de 32+ caracteres) en Edge Functions → Secrets. Luego, si tienes `pg_cron` y `pg_net` activos:
   ```sql
   select cron.schedule('sm-pagos-pendientes', '*/10 * * * *', $$
     select net.http_post(
       url := 'https://xbinmvvhaymmlykhtpda.supabase.co/functions/v1/webpay?accion=mantenimiento',
       headers := jsonb_build_object('x-sm-mantenimiento', '<EL MISMO SECRETO>')
     ) $$);
   ```
   Sin esto igual funciona: la revisión también corre al iniciar cada pago y al abrir el panel de postventa.
6. **Sitio web (GitHub Desktop):** copia el contenido de la carpeta de la última fase (`SolucarMas-V3-fase2/`) sobre tu repositorio.
   La fase 2 solo cambia archivos públicos (`index.html`, `tienda.html`, `informacion-comercial.html`, `app.js`, `inicio-v2.js`,
   `solucar-v2.js` y el nuevo `solucar-v3.css`): no requiere SQL, funciones ni secretos nuevos.
   Las fases 5 y 6 tampoco requieren SQL, funciones ni secretos. Agregan archivos nuevos en la raíz (`estilos-portada.css`,
   `estilos-tienda.css`, `repuestos*.html`, `asistente-reglas.js`, `analitica*.js`, `paginas-seo.css`, carpeta `css-extraido/`).
   Si más adelante editas un CSS original, ejecuta `node scripts/unir-css.mjs` antes de publicar (Actions lo verifica).
   **Importante:** como varios archivos se movieron de carpeta, en GitHub Desktop verás archivos «borrados» en la raíz
   (los LEEME, INSTRUCCIONES, SQL antiguos, `index.ts`, `index (1).ts`, `administracion (1).html`, `config.toml`,
   `correo-*.html`, `02_importador_catalogo.html`, `diagnostico-cotizaciones.html`, `plantilla_catalogo_refax.csv`).
   Es correcto: están en `docs/`, `supabase/` y `herramientas/`. La lista completa está en `docs/v3/fase1/INFORME_FASE1.md`.
7. **Publicación solo de archivos públicos (recomendado):** GitHub → Settings → Pages → Source: **GitHub Actions**, y
   Settings → Secrets and variables → Actions → Variables → `PUBLICAR_CON_ACTIONS` = `true`.
   Desde ahí, `.github/workflows/publicar-sitio.yml` publica solo la carpeta pública y bloquea la publicación si
   encuentra una clave secreta o un enlace roto. El dominio solucarmas.cl se mantiene (archivo `CNAME`).
   Para volver atrás: Source → «Deploy from a branch» (main, /root).
8. **Plantillas de correo de Supabase Auth:** pega `supabase/plantillas-correo/correo-confirmacion.html` y
   `correo-recuperacion.html` en Authentication → Email Templates (ahora con la ruta de logo correcta).
9. **Validación en integración** (sección 5). Producción solo con tu autorización.

## 4. Secretos (Edge Functions → Secrets)

| Secreto | Quién lo usa | Nuevo en V3 |
|---|---|---|
| `WEBPAY_ENV`, `WEBPAY_COMMERCE_CODE`, `WEBPAY_API_KEY`, `WEBPAY_SITE_URL`, `WEBPAY_CATALOG_READY` | webpay | no |
| `RESEND_API_KEY`, `SALES_FROM_EMAIL` / `CONTACT_FROM_EMAIL` / `QUOTE_FROM_EMAIL` | webpay, contacto, enviar-cotizacion | no |
| `WEBPAY_MAINTENANCE_SECRET` | webpay `?accion=mantenimiento` (opcional) | **sí** |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY` | todas (las inyecta Supabase) | no |

La clave de `supabase-config.js` es la **publicable** (diseñada para el navegador). Nunca pongas allí la service_role.

## 5. Validación en integración (manual, con tus credenciales de prueba)

1. Compra de prueba aprobada → pedido `authorized`, stock descontado una vez, 2 correos.
2. Anular en el formulario de Transbank → `aborted`, stock devuelto.
3. Iniciar un pago, cerrar la pestaña y esperar 30 min + una pasada de mantenimiento → `aborted` y stock devuelto.
4. 13 intentos de pago seguidos desde la misma conexión → el 13.º responde «Demasiados intentos».
5. 6 cotizaciones seguidas desde la misma conexión → la 6.ª pide esperar. Revisa que el logo se vea en ambos correos.
6. Iniciar sesión, agregar productos, cerrar sesión → carrito, vehículo, favoritos y datos de pago se borran.
7. (Fase 2) En la portada, escribir una patente real tuya → si `vehiculo-patente` está desplegada aparece marca y modelo
   y «Ver repuestos para mi vehículo» abre la tienda filtrada. Sin esa función, la portada guarda la patente y ofrece cotizar.
8. (Fase 2) Buscar «batreia» o «amortiguadr» en la tienda → muestra resultados de «bateria» / «amortiguador» con aviso.
9. (Fase 5) En el asistente de la portada, escribir «ruido al frenar» → sugiere Frenos con aviso de seguridad.
10. (Fase 6) Abrir https://solucarmas.cl/repuestos.html y una página por sistema; en Google Search Console → Sitemaps,
    enviar `https://solucarmas.cl/sitemap.xml`. Medir con https://pagespeed.web.dev/ la portada y la tienda.
11. (Fase 6, opcional) Analítica: crear el sitio en Umami, poner `activa: true` y el Website ID en `analitica-config.js`,
    y antes mencionarla en la sección de privacidad de `informacion-comercial.html`.

## 6. Reversión

- SQL: ejecutar las reversiones en orden inverso (3 → 2 → 1). No borran pedidos ni productos.
- Funciones: volver a desplegar los respaldos de `docs/respaldos/` (webpay y enviar-cotizacion).
- Sitio: en GitHub Desktop, «Revert» del commit; o volver Pages a «Deploy from a branch».
- Fases 5 y 6: restaura `index.html`, `tienda.html`, `informacion-comercial.html`, `pago.html`, `app.js`, `pago.js`,
  `inicio-v2.js`, `whatsapp-flotante.css` y `sitemap.xml` desde el ZIP de la fase 2; los archivos nuevos pueden quedarse (nadie los carga).
- Solo la fase 2: restaura los 7 archivos públicos listados en el paso 6 desde el ZIP de la fase 1 y borra `solucar-v3.css`.
