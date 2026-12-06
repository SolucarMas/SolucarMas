# enviar-cotizacion · base RECUPERADA + cambios V3.0 fase 1

`index.ts` parte de la función **desplegada** en Supabase (proyecto `xbinmvvhaymmlykhtpda`),
compartida por Alonso el 06-12-2026. Respaldo literal sin cambios:
`docs/respaldos/enviar-cotizacion_index_desplegado_20261206.ts`.

Cambios de la fase 1 (bloques marcados `FASE1`; diferencias exactas en `docs/v3/fase1/enviar-cotizacion.patch`):
1. Límite persistente de envíos por conexión: 5 cada 10 minutos y 20 por día. Necesita
   `supabase/sql/20261207_limite_solicitudes.sql`; sin esa migración, la función no limita (no falla).
2. Logos de los correos apuntan a `https://solucarmas.cl/logo-claro.png` y `logo-oscuro.png`, que sí
   existen en el sitio (antes `/assets/...`, carpeta que no está en el repositorio).

Lo demás no cambia: validaciones, consulta a AutoRiesgo, correo interno con CSV, confirmación al cliente
y respuesta al navegador.

- Solo lee `nombre`, `correo`, `telefono`, `patente`, `comuna` y `necesidad`. Cualquier otro campo se
  ignora sin error; por eso `app.js` mantiene `QUOTE_VEHICLE_FIELD = false` y la ficha del vehículo va
  al final de `necesidad`.
- Secretos: `RESEND_API_KEY`, `QUOTE_FROM_EMAIL` (y los automáticos `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`, que Supabase ya inyecta). `TURNSTILE_SECRET_KEY` **no** debe configurarse
  mientras el formulario no tenga el widget de Turnstile (rechazaría todas las cotizaciones).
- Pruebas: `supabase/tests/cotizacion_compat/harness.ts` + `tests/navegador/cotizacion_compat.js`.
- Despliegue: `supabase functions deploy enviar-cotizacion --no-verify-jwt` (después de la migración).
  Para volver atrás: desplegar el respaldo literal de `docs/respaldos/`.
