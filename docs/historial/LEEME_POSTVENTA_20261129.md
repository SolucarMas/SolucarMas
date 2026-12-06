# SOLUCAR MÁS · Actualización de postventa — 29/11/2026

> **Aviso 06-12-2026:** el paso 3 de este documento estaba equivocado y fue corregido. La guía vigente es `docs/GUIA_DESPLIEGUE_20261206.md`. La parte de stock («No hay reserva de unidades…») quedó reemplazada por `supabase/sql/20261206_reserva_stock.sql`.

## Qué cambia

- El resultado de pago muestra productos, cantidades, subtotales, total, número de orden, estado de entrega y confirmación del envío de correo cuando Resend lo acepta.
- El servidor conserva la comprobación de Webpay (orden, sesión, importe y autorización). Una transacción SQL protege la finalización contra repeticiones. No se descuenta stock ni se crea una compra por un pago rechazado, abortado o incierto.
- Las compras reales hechas con una sesión de usuario válida y correo de cuenta confirmado se insertan en `customer_orders` utilizando el ID autenticado (no el correo escrito en checkout). Los invitados conservan su número de orden.
- Dos correos por pago real: confirmación al comprador y aviso `[SOLUCAR MÁS] NUEVA VENTA` a contacto@solucarmas.cl. Resend debe aceptar cada envío; ello no garantiza la entrega final. El outbox guarda cada estado y admite reintentos desde el panel dentro de 23 horas desde el primer intento, con claves de idempotencia. Después, verificar en Resend y contactar manualmente. No hay un proceso programado de reenvío.
- Administración: últimos 100 pedidos (incluye pendientes y pruebas), filtro, datos del comprador, productos, alertas de stock, estado de correo, conciliación de pagos inciertos y seguimiento manual. La autorización depende de `is_store_admin()` y las funciones SQL, no del navegador.
- Stock: botón Stock por producto. Un número entero activa el control; vacío significa control manual. Al iniciar un pago real se comprueba el stock numérico. Al confirmarlo, se descuentan los artículos disponibles una sola vez. Si faltan unidades, se eliminó el producto o no tiene stock registrado, se alerta al administrador sin producir stock negativo. No hay reserva de unidades durante Webpay: dos clientes simultáneos pueden pagar el último producto; resolver manualmente la falta de inventario, el despacho o la devolución. La alerta de inventario es histórica y no se elimina al reponer stock.
- Estados de entrega: Pago recibido → En preparación → Despachado → Entregado. Se actualizan desde administración y se reflejan en Mi cuenta. El campo de seguimiento es manual; no hay integración con transportistas ni emisión tributaria automática. Despacho no incluido.
- Modo integración: prueba la autorización, el resultado y el registro administrativo; no envía correos comerciales, no modifica stock real ni crea historial real. Las ventas anteriores se conservan sin inventar identidades, reenviar correos o descontar stock retroactivamente.

## Instalación (en este orden)

1. Respalda la base de datos y los archivos actuales. Haz el despliegue en un proyecto de pruebas o durante una ventana sin compras activas; no cambies el ambiente mientras haya pagos en curso. No borres `webpay_orders` ni `customer_orders`.
2. Supabase → SQL Editor → New query. Copia y ejecuta `20261129_postventa.sql`. Requiere las tablas `store_products`, `webpay_orders`, `customer_orders` y la función `is_store_admin()` ya existentes. En caso de faltar las tablas de cuenta o Webpay, revisar `esquema.sql` y `20261104_webpay_orders.sql`; el catálogo y permisos deben existir en el proyecto. Si falla la nueva migración, no despliegues aún el código.
3. **[CORREGIDO 06-12-2026 — NO seguir la instrucción original.]** No sustituyas el código de la función `webpay` por el `index.ts` de la raíz de este ZIP. Ese archivo es una versión **antigua** de `webpay` (no consulta patentes): solo atiende `iniciar`, `retorno`, `estado` y `postventa-admin`, pero el sitio actual también llama a `seguimiento-publico` (seguimiento.js), `seguimiento-admin` y `simular-postventa` (administracion.js). Desplegarlo rompería el seguimiento de pedidos y las herramientas de prueba. La función desplegada en Supabase es la fuente de verdad: descárgala (`supabase functions download webpay --project-ref xbinmvvhaymmlykhtpda`) antes de cualquier cambio. Sigue `docs/GUIA_DESPLIEGUE_20261206.md`, que contiene el mapa completo de funciones, rutas y variables.
4. En Edge Functions → Secrets verifica `RESEND_API_KEY` y un remitente verificado en Resend: `SALES_FROM_EMAIL` (opcional; si falta, se utiliza `CONTACT_FROM_EMAIL` o `QUOTE_FROM_EMAIL`). No copies claves secretas a GitHub ni al navegador. Mantén las credenciales Webpay existentes y `WEBPAY_SITE_URL`. Usa `WEBPAY_ENV=integration` con credenciales de integración en el entorno de pruebas. La función conserva el bloqueo de producción mediante `WEBPAY_CATALOG_READY=true`.
5. GitHub Desktop → abre el repositorio local de Solucar Más. Copia los archivos HTML/JS de este ZIP sobre los existentes: `pago.html`, `pago.js`, `pago-resultado.html`, `cuenta.html`, `cuenta.js`, `administracion.html`, `administracion.js`. El SQL y el TypeScript de backend no se activan simplemente con subirlos a GitHub. Haz commit y Push origin. Si el repositorio tiene modificaciones más recientes que el ZIP de origen, combina los cambios en vez de sobrescribirlas.
6. Entra a `administracion.html` con la cuenta autorizada y configura los stocks reales; prueba el listado de pedidos. Conserva el sistema de precios y productos actual. En Gmail puedes crear un filtro con el asunto `NUEVA VENTA`, distinto del marcador de cotizaciones.

## Verificación antes de activar cobros reales

- Compra aprobada de integración: ver resultado, carrito vacío cuando corresponda, orden autorizada en administración, sin correo ni stock real.
- Pago cancelado/rechazado: conservar carrito, no crear compra pagada, no enviar correo.
- Recargar resultado y repetir retorno de prueba: una orden, sin duplicados.
- Verificar que usuarios normales no pueden llamar las funciones administrativas ni consultar los datos privados de `webpay_orders`.
- En una base de datos aislada, simular finalización de una orden de producción y repetir la llamada SQL para comprobar historial, stock y outbox. Probar compra invitada, dos órdenes que superen stock y cambios de estado. No usar una orden real para la simulación. Probar Resend con una cuenta de prueba y dominio verificado sin clientes reales. El modo integración no comprueba el circuito de envío real.
- Si un pago queda procesando o por conciliar, pulsar Consultar con Transbank en el panel (esperar al menos un minuto si está procesando). Verificar ambiente correcto y el portal de Transbank antes de repetir cobros. Los correos con fallo se reintentan por separado desde el panel.
- Validar facturación tributaria, compatibilidad, existencias, precio y condiciones de despacho antes de habilitar producción.

## Alcance de la verificación local

Se comprobó sintaxis JavaScript de los archivos editados y scripts inline; se transpiló el TypeScript sin errores sintácticos. No se ejecutó la migración sobre un PostgreSQL real ni se conectó a tu proyecto Supabase, Resend o Transbank. No se realizaron cobros ni envíos. La versión desplegada puede ser diferente de la adjunta. Prueba en integración antes de producción.
