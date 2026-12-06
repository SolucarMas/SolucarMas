# Solucar Más V3.0 · Informe de la fase 1: estabilidad y seguridad

Fecha: 07-12-2026 · Base: `SolucarMas-completo-sitio-y-supabase-20261206.zip` (sitio + Supabase con webpay y enviar-cotizacion recuperadas).
Nada se desplegó y no se hizo ningún cobro. Guía de instalación: `docs/v3/GUIA_DESPLIEGUE_V3.md`.

## 1. Diagnóstico de la arquitectura

- **Sitio:** 14 páginas HTML estáticas en GitHub Pages (solucarmas.cl), 17 JS, 15 CSS. `app.js` (71 KB) concentra
  tienda y cotización; `solucar-v2.js` agrega vehículo, favoritos, comparador e historial. Hay acumulación de
  hojas de estilo de versiones anteriores (`tema-v13/14/15`, `mejoras-20261105`, `contraste-claro`, `solucar-consistente`…):
  se consolidarán en la fase 6, después del rediseño, para no romper lo que hoy se ve bien.
- **Supabase:** 4 Edge Functions (webpay, enviar-cotizacion, contacto, vehiculo-patente). Tablas conocidas por el
  repositorio: `webpay_orders`, `webpay_mail_outbox`, `customer_profiles`, `customer_vehicles`, `customer_orders`,
  `store_stock_reservations` (nueva). Buckets: `store-products`, `sm-delivery-proof`.
- **Lo que solo existe en producción** (el sitio lo usa, pero su SQL no está en el ZIP):
  `store_products` (definición completa y políticas), `store_admins`, `is_store_admin`, `sm_tracking_demo`,
  `sm_catalog_fitment_v3`, `sm_categories_public_v2`, `sm_quote_catalog`, `sm_catalog_page_v1`,
  `sm_ops_public_settings`, `sm_ops_coupon_quote`, `sm_ops_read`, `sm_ops_write`, `save_webpay_fulfillment_v2`,
  la versión vigente de `finalize_webpay_sale`, las columnas `tracking_key`, `discount_clp`, `coupon_code`,
  `fulfillment_updated_at`, y la restricción de estados de despacho (el código usa 6 estados; el SQL del ZIP admite 4).
  **Cómo obtenerlas:** `supabase/sql/20261207_recuperar_esquema_solo_lectura.sql` (solo lectura) o
  `supabase db dump --schema public`. Las fases 3 y 4 (CRM, cuentas de empresa, carrito) **necesitan** ese resultado
  para no reemplazar funciones que no conozco.

## 2. Errores corregidos

| # | Problema | Riesgo | Corrección |
|---|---|---|---|
| 1 | Una reserva de stock vencida se liberaba aunque el cliente ya estuviera pagando en Transbank. | Vender dos veces la misma unidad si el pago se confirmaba tarde. | La base ya no libera pedidos con pago en Transbank. La función webpay pregunta al banco: sin pago → anula y libera; autorizado → queda «en revisión» con la reserva; Transbank sin respuesta → no toca nada. |
| 2 | El límite de consultas por patente vivía en memoria (se reiniciaba con cada instancia) y cotización, contacto e inicio de pago no tenían límite. | Abuso de la cuota de AutoRiesgo, spam a contacto@, avalanchas de pedidos. | Límite persistente en Postgres por hash de conexión (sin guardar la IP). Patente 10/min y 60/h; cotización y contacto 5 cada 10 min y 20/día; inicio de pago 12 cada 10 min. Si la migración falta, no bloquea. |
| 3 | Al cerrar sesión o entrar otra persona en el mismo navegador quedaban carrito, vehículo, favoritos, historial, pedido pendiente y el borrador del checkout (nombre, dirección, teléfono). | Exposición de datos personales en computadores compartidos. | `sesion-privacidad.js`: borra esos datos al cerrar o cambiar de cuenta, también si ocurre en otra pestaña. Un visitante sin cuenta no pierde nada. |
| 4 | Toda la documentación interna, el SQL, las Edge Functions, una copia vieja del panel (`administracion (1).html`) y las plantillas de correo se publicaban en solucarmas.cl. | Mapa del sistema al alcance de cualquiera. | Repositorio ordenado (`docs/`, `supabase/`, `herramientas/`, `tests/`, `scripts/`) y flujo de GitHub Actions que publica solo lo público y bloquea si detecta una clave secreta o un enlace roto. |
| 5 | Mensajes de error de la cuenta mostraban a clientes rutas internas (`supabase/esquema.sql`, `supabase-config.js`). | Información interna y mensajes incomprensibles. | Mensajes claros para el cliente; el detalle técnico queda en la consola del navegador. |
| 6 | Correos de cotización y de Supabase Auth apuntaban a `/assets/logo-*.png`, carpeta que no está en el repositorio. | Logo roto en correos. | Apuntan a `/logo-claro.png` y `/logo-oscuro.png`, que el sitio ya usa. |

## 3. Funcionalidades nuevas de la fase

- Mantenimiento de pagos pendientes (`webpay?accion=mantenimiento`, protegido por secreto; programable con pg_cron).
- Publicación segura con validación automática (`.github/workflows/publicar-sitio.yml` + `scripts/construir-sitio.mjs`).
- Pruebas automatizadas nuevas y base de pruebas reproducible (`supabase/tests/preparar_bd.sh`).

## 4. Informe de seguridad (fase 1)

Revisado y correcto (sin cambios): precios, descuentos y montos se calculan en el servidor; `webpay_orders` sin acceso
desde el navegador; confirmación del pago validada contra Transbank (orden, sesión y monto); confirmación idempotente;
correos con clave de idempotencia; solo se guardan los últimos dígitos enmascarados de la tarjeta; funciones de
administración verifican `is_store_admin`; RLS de perfiles, vehículos y compras limita a cada cliente a sus filas;
CORS restringido a solucarmas.cl; honeypots en formularios.

Pendiente de revisar con el esquema real: políticas de `store_products`, `store_admins`, `sm_tracking_demo` y de los
buckets de Storage; `is_store_admin` (que no conceda acceso automático); `sm_ops_write`.
Observaciones: el seguimiento público usa una clave aleatoria (no enumerable); el estado de pago por id expone solo
productos y total, sin datos personales. `TURNSTILE_SECRET_KEY` no debe configurarse hasta agregar el widget.

## 5. Archivos

- **Nuevos:** `sesion-privacidad.js`, `.github/workflows/publicar-sitio.yml`, `scripts/construir-sitio.mjs`,
  `supabase/sql/20261207_*` (2 migraciones, 2 reversiones, 1 consulta de solo lectura), `supabase/tests/preparar_bd.sh`,
  `supabase/tests/fase1/test_fase1.sh`, `tests/navegador/fase1_sesion.js`, `docs/v3/*`.
- **Modificados:** `supabase/functions/{webpay,enviar-cotizacion,contacto,vehiculo-patente}/index.ts`,
  `cuenta.js`, `robots.txt`, y la línea del nuevo script en `index, tienda, pago, cuenta, pago-resultado, seguimiento,
  administracion, gestion, informacion-comercial` (.html). Plantillas de correo: ruta del logo.
- **Movidos (no eliminados):** LEEME/INSTRUCCIONES/README/CAMBIOS → `docs/historial/`; SQL de la raíz →
  `supabase/sql/historico/`; `index.ts`, `index (1).ts`, `administracion (1).html` → `docs/respaldos/obsoletos/`;
  `correo-*.html` → `supabase/plantillas-correo/`; `config.toml` → `supabase/config.toml`;
  `02_importador_catalogo.html`, `diagnostico-cotizaciones.html`, `plantilla_catalogo_refax.csv` → `herramientas/`.
- **Sin referencias en el sitio (no se tocaron; decidir en la fase 6):** `camion-*.jpg/webp`, `peugeot-*.webp`,
  `*-referencia.svg`, `producto-*.svg`, `catalogo-pago.json`, `cuenta-admin.js`, `tema-v13.css`, `tema-v14.css`,
  `contraste-claro-20261105.css`. Podrían estar enlazados desde fuera (redes, correos), por eso siguen publicados.

## 6. Pruebas realmente realizadas (detalle en `resultados_pruebas.txt`)

| Prueba | Tipo | Resultado |
|---|---|---|
| Reserva de stock (SQL) | PostgreSQL 16 real, roles simulados | 33/33 |
| Fase 1 SQL: pagos pendientes, límites, permisos, reversión | PostgreSQL 16 real | 27/27 |
| Función webpay completa | Deno + PostgreSQL real; Transbank y Resend **simulados** | 34/34 |
| Formulario de cotización contra la función real | Chrome real; AutoRiesgo, Resend y PostgREST **simulados** | 20/20 |
| Privacidad entre sesiones y carga de 11 páginas | Chrome real; Supabase **simulado** | 19/19 |
| Regresión de la revisión anterior | Chrome real; servicios **simulados** | 47/47 |

**Pendientes de credenciales o producción:** Transbank integración real, Resend real, AutoRiesgo real, pg_cron, RLS reales.

## 7. Configuraciones manuales pendientes

1. Aplicar migraciones y desplegar funciones (guía §3) en un proyecto de pruebas.
2. Crear `WEBPAY_MAINTENANCE_SECRET` y, si quieres, el cron (guía §3.5).
3. Cambiar GitHub Pages a «GitHub Actions» y crear la variable `PUBLICAR_CON_ACTIONS` (guía §3.7).
4. Pegar las plantillas de correo corregidas en Supabase Auth.
5. Ejecutar `20261207_recuperar_esquema_solo_lectura.sql` y enviarme los CSV (desbloquea fases 3 y 4).
6. Confirmar `finalize_webpay_sale` (incluido en el punto anterior).

## 8. Límites conocidos

- El límite usa ventanas fijas: en el cambio de ventana se pueden aceptar hasta el doble de intentos durante un instante (aceptable para anti-abuso).
- La anulación de pagos vencidos supone que Transbank no completa un cobro si el comercio nunca llama a `commit`
  (así funciona el flujo de Webpay Plus REST, pero no lo pude confirmar con documentación oficial en esta sesión).
  Por eso está en la validación de integración (guía §5.3) y debe comprobarse antes de producción.
- Prevención de doble clic al iniciar un pago (clave de idempotencia) queda para la fase 4 (carrito y compra).
