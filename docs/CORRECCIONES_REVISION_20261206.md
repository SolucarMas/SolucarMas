# SOLUCAR MÁS · Correcciones de la revisión (9 puntos) — 06-12-2026

Distinción usada: **implementado** (código escrito), **probado aquí** (ejecutado en este entorno con servicios simulados o PostgreSQL local), **pendiente** (requiere tu Supabase, Transbank o Resend reales).

| # | Fallo | Cambio realizado | Prueba ejecutada | Resultado |
|---|---|---|---|---|
| 1 | La guía mandaba desplegar un `index.ts` equivocado | Paso 3 de `LEEME_POSTVENTA_20261129.md` corregido. Nueva `docs/GUIA_DESPLIEGUE_20261206.md` con el mapa de funciones, quién las llama, la ruta del código, Verify JWT y los secretos. `index (1).ts` se copió a `supabase/functions/contacto/`. Las copias de la raíz quedan marcadas como obsoletas, sin borrarlas. `enviar-cotizacion` se marca **para recuperar** con instrucciones. | Comparación de rutas y acciones en `pago.js`, `app.js`, `administracion.js`, `seguimiento.js` y `contacto-directo.js` contra el código. Compilación TypeScript (esbuild) de webpay, contacto y vehiculo-patente. | El `index.ts` de la raíz **no consulta patentes**: es webpay antiguo, sin las rutas `seguimiento-publico`, `seguimiento-admin` y `simular-postventa`. Las patentes se consultan en `enviar-cotizacion`, cuyo código no venía en el ZIP. |
| 2 | Compatibilidad afirmada con un año inválido | El año se valida (1950 al año siguiente) antes de consultar. Solo los criterios válidos viajan a `sm_catalog_fitment_v3` y aparecen en la etiqueta. Un año inválido se marca en el campo, en el filtro activo y en la tarjeta («año sin verificar»). «Mi vehículo» conserva el motor. | Navegador: año 2020, año 1800 y vehículo guardado con motor 1.6. | 8/8 correctos. |
| 3 | Datos de la cuenta A visibles para B | Al cerrar o cambiar de sesión se limpian el perfil, los vehículos, los pedidos y los mensajes, en memoria y en pantalla. Mientras carga se muestra «Cargando…». Cada respuesta se valida contra la sesión que la pidió (usuario y época), incluido guardar o eliminar. | A inicia sesión, su respuesta se retrasa 1,5 s, A cierra sesión, B inicia sesión y luego llega la respuesta de A. | 4/4: B nunca ve datos de A. |
| 4 | Datos personales en la URL sin JavaScript | Los formularios de cotización, contacto, pago y cuenta usan `method="post"`. Sus botones de envío vienen deshabilitados en el HTML y solo los habilita el script que maneja el envío. La patente rápida ya no lleva `name`. Se agregó un aviso `noscript` con email y WhatsApp. | Enter en cada formulario con JavaScript desactivado y con los scripts fallando a propósito. | 8/8: no se navega ni se envía nada, y la URL no tiene datos. |
| 5 | Stock: dos clientes pagan la última unidad, descuento parcial | Nueva migración `supabase/sql/20261206_reserva_stock.sql`: tabla `store_stock_reservations`, `sm_reserve_order_stock` (todo o nada, bloqueo de filas ordenado), `sm_release_order_stock` (idempotente), `sm_release_expired_stock`, y el envoltorio `sm_finalize_reserved_sale` (consume la reserva sin doble descuento y nunca parcial; no modifica `finalize_webpay_sale`). Ganchos `RESERVA-STOCK` para webpay. Incluye reversión. | PostgreSQL 16 local con dos **transacciones reales simultáneas**, más rechazo, vencimiento, confirmación repetida, carrito con una línea sin stock, pedidos antiguos, modo integración y permisos. Migración aplicada 2 veces y reversión probada. | 33/33 casos. La segunda compra esperó el bloqueo y fue rechazada, el stock quedó en 0 (nunca negativo) y no hubo descuentos parciales. |
| 6 | Checkout en blanco con 503 | Tres estados distintos: cargando, carrito vacío y error con «Reintentar». También reintenta solo al recuperar la conexión o volver a la pestaña. El carrito no se toca y el contador muestra lo guardado. | 503 seguido de reintento con el servicio recuperado, carrito vacío y respuesta lenta. | 7/7. |
| 7 | La cotización mezcla vehículos | Los datos manuales y los consultados quedan atados a la patente. Cambiar la patente los borra y cancela la consulta en curso, y se descartan las respuestas tardías. La ficha del vehículo tiene su espacio reservado dentro de los 2.000 caracteres. El campo separado `vehiculo` está listo pero **desactivado** hasta confirmar que `enviar-cotizacion` lo acepta. | Cambio de patente después del ingreso manual y durante una consulta lenta, más una descripción de 2.000 caracteres. Se revisó el JSON que recibe `enviar-cotizacion`. | 6/6. |
| 8 | Administración mezcla productos y dice «guardado» con 0 filas | El producto, la operación, los campos y la foto se fijan al inicio del guardado. Se verifica la escritura con `.select('id')`: 0 filas es un error. Si el editor cambió de producto, el aviso sale en la lista. Si la fila no se guarda, se borra solo la foto recién subida. | Crear un producto con foto y abrir otro durante la subida, más una edición con 0 filas. | 5/5: se creó el producto correcto, con su foto, y con 0 filas se mostró un error. |
| 9 | Prefijo telefónico y favoritos 51–60 | El borrador del checkout guarda `orderPhoneCountry`. Los favoritos se consultan en lotes de 25, hasta 60. | Recarga con +54, más 60 favoritos guardados. | 4/4: el #60 aparece activo y se hicieron 3 consultas. |

**Regresión:** sintaxis de todos los JS editados correcta. Flujos de la etapa 1 sin errores. Sin desbordes a 320, 390, 768 y 1440 px en inicio, tienda, pago y cuenta. axe-core (WCAG 2.2 AA) con 0 infracciones en inicio, tienda y pago (claro y oscuro) y en cuenta.

## Integraciones

- **Verificado en entorno de prueba:** lógica SQL de stock (PostgreSQL 16 real, con roles simulados), todo el frontend con Supabase/Transbank/Resend simulados.
- **Pendiente con tus servicios reales:**
  - **Supabase:** ejecutar la migración en un proyecto de pruebas. Confirmar las políticas RLS de `store_products` (UPDATE/INSERT con `select` para admin). (`enviar-cotizacion` y `webpay` ya fueron recuperadas: ver ajustes posteriores.)
  - **Webpay:** aplicar los ganchos sobre la versión desplegada y hacer una compra, una anulación y un rechazo en **integración**. El TypeScript solo se compiló; no se ejecutó contra Transbank.
  - **Resend:** sin cambios en el envío. Confirmar que los correos siguen llegando después de desplegar.
  - **Semántica del motor:** no se pudo revisar si `sm_catalog_fitment_v3` filtra el motor de forma estricta, porque su SQL no venía en el ZIP. Hasta revisarlo, la etiqueta indica el motor consultado y no promete más que la ficha.

No se desplegó nada en producción ni se hicieron cobros.

## Ajuste posterior (06-12-2026): la patente basta para identificar el vehículo

- La consulta es **automática** al escribir una patente válida (sin botón). Si encuentra datos, muestra «✓ Vehículo identificado con tu patente» y los incluye en la solicitud como «identificado automáticamente por patente».
- Marca, modelo y año **ya no se piden**: solo aparece un enlace opcional para corregir o completar si la consulta no encuentra datos o vienen incompletos.
- Si la función opcional `vehiculo-patente` no está desplegada, el formulario informa que con la patente basta (la identificación la hace `enviar-cotizacion` en el servidor) y la solicitud se envía igual.
- Se retiró la barra «Agrega tu vehículo» de la sección de cotización (sigue en la portada y la tienda para filtrar el catálogo).
- Pruebas: identificación automática sin botón, patente sin datos con corrección opcional, cambio de patente durante la consulta, función no desplegada. Total navegador: 47/47.

## Ajuste posterior (06-12-2026): reserva integrada en la función webpay desplegada

- `supabase/functions/webpay/index.ts` es ahora **tu versión publicada** + 7 bloques `RESERVA-STOCK` (ver `docs/webpay_reserva_stock.patch`). Seguimiento, simuladores, cupones, outbox, conciliación y bloqueo de producción quedan intactos.
- La migración **ya no reemplaza** `finalize_webpay_sale`: agrega el envoltorio `sm_finalize_reserved_sale`, que conserva tu función desplegada y evita el doble descuento y el descuento parcial.
- Pruebas: compilación y verificación de tipos con Deno (`deno check`, sin errores, original y fusionada). SQL: 33/33. Función completa en Deno contra PostgreSQL local con Transbank y Resend simulados: 19/19 (dos clientes por la última unidad, pago aprobado y retorno repetido, anulación, rechazo, fallo al crear, carrito con una línea sin stock, acciones de estado y seguimiento). La versión sin cambios falla la prueba de concurrencia (ambos clientes llegan a Transbank).
- Pendiente con tus servicios: aplicar la migración y desplegar en un proyecto de pruebas, y confirmar `finalize_webpay_sale` con la consulta de solo lectura de la guía.

## Ajuste posterior (06-12-2026): enviar-cotizacion recuperada y revisada

- `supabase/functions/enviar-cotizacion/index.ts` es **tu código desplegado, sin cambios**, con un encabezado que lo marca como recuperado. Respaldo literal en `docs/respaldos/enviar-cotizacion_index_desplegado_20261206.ts`. No hay que redesplegarla.
- Resultado de la comparación con el formulario:
  - Los 6 campos que envía el formulario (nombre, correo, teléfono, patente, comuna, necesidad) cumplen todas sus validaciones, incluso con descripción de 2.000 caracteres más la ficha del vehículo.
  - La función **ignora** cualquier campo extra: un campo `vehiculo` separado se perdería sin aviso. Por eso `QUOTE_VEHICLE_FIELD` queda en `false` y la ficha sigue viajando al final de la descripción, que sí llega al correo.
  - La función hace **su propia** consulta a AutoRiesgo y agrega Marca, Modelo, Año, Tipo y VIN al correo interno y al CSV. Si el cliente corrigió los datos a mano, el correo muestra ambas cosas: la consulta del servidor y la ficha «indicada por el cliente».
- `vehiculo-patente` ahora lee la respuesta de AutoRiesgo **igual** que `enviar-cotizacion` (solo `vehicle_data` y `vehicle_data.data`, mismos nombres de campo y mismo orden; 404 y 422 = sin datos). Antes recorría toda la respuesta con alias genéricos y podía mostrar en pantalla algo distinto a lo del correo.
- Teléfono: el formulario enviaba los celulares chilenos como «+56 9123 4567 8» (válido, pero difícil de leer en el correo). Ahora llegan como «+56 9 1234 5678». Otros países no cambian.
- Sin cambios en los correos (interno y confirmación al cliente).
- Por revisar tú: los correos usan `https://solucarmas.cl/assets/logo-claro.png` y `logo-oscuro.png`, pero el ZIP no trae carpeta `assets/` (los logos están en la raíz). Abre esas dos direcciones en el navegador: si no cargan, el logo sale roto en los correos y conviene subir los logos a `assets/` en el repositorio. No lo cambié porque no pude ver el sitio publicado desde aquí.
- Si algún día configuras `TURNSTILE_SECRET_KEY`, la función exigirá un token que el formulario **todavía no envía**: todas las cotizaciones serían rechazadas. No lo configures sin agregar antes el widget.
- Pruebas: el formulario real en Chrome enviando al código real de la función (Deno), con AutoRiesgo y Resend simulados: 18/18 (`tests/navegador/cotizacion_compat.js` + `supabase/tests/cotizacion_compat/harness.ts`; resultado en `docs/resultado_pruebas_cotizacion_20261206.txt`). Revisión general: 47/47.
