# SOLUCAR MÁS · Auditoría, pruebas y pendientes (06-12-2026)

> **Actualización 06-12-2026 (revisión de 9 puntos):** ver `docs/CORRECCIONES_REVISION_20261206.md` y la guía vigente `docs/GUIA_DESPLIEGUE_20261206.md`. Varios pendientes de esta lista quedaron resueltos (reserva de stock, checkout ante fallos, sesión de cuenta, formularios sin JavaScript).

## 1. Arquitectura encontrada (resumen de la auditoría)

- **Sitio estático** en GitHub Pages (`CNAME` = solucarmas.cl). HTML + JS sin framework ni proceso de compilación.
- **Supabase** (`xbinmvvhaymmlykhtpda`): Auth, tablas con RLS, Storage (`store-products`, `sm-delivery-proof`) y Edge Functions: `webpay`, `enviar-cotizacion`, `contacto`.
- **Webpay Plus** (API v1.2) desde la Edge Function `webpay`: el servidor relee precios en `store_products`, rechaza diferencias (HTTP 409), marca `processing` de forma condicional, confirma con `finalize_webpay_sale` (bloqueo de fila, idempotente) y concilia pagos inciertos. Correos con outbox + claves de idempotencia de Resend. **Diseño sólido; no se tocó.**
- **Cotización por patente**: `enviar-cotizacion` consulta AutoRiesgo en el servidor al enviar y manda correo + CSV vía Resend.
- **Gestión integral** (`gestion.html`): ventas, reparto propio, fichas de compatibilidad, cupones, incidencias, auditoría, configuración de cobertura (RPC `sm_ops_read` / `sm_ops_write`).

### Lo que NO venía en el ZIP (existe solo en producción)
| Componente | Consecuencia |
|---|---|
| Código actual de `webpay` (con seguimiento, simulador y cupones) | El `index.ts` del ZIP es anterior. **No desplegarlo.** |
| Código de `enviar-cotizacion` | No se pudo verificar qué campos exige ni qué devuelve. |
| SQL de `store_products`, `store_admins`, `is_store_admin`, `sm_catalog_fitment_v3`, `sm_categories_public_v2`, `sm_ops_*`, cupones y despacho | No se pudo revisar RLS ni preparar migraciones seguras de la etapa 2. |

Para resolverlo: ejecuta `supabase/sql/20261206_diagnostico_solo_lectura.sql` (no modifica nada) y comparte los resultados, o conecta el repositorio de GitHub y exporta el código de las tres funciones.

## 2. Revisión de seguridad

**Bien resuelto (se conserva):** precios y totales calculados en el servidor; validación de stock en producción; idempotencia en confirmación y correos; datos de tarjeta nunca almacenados (solo los últimos dígitos enmascarados que entrega Transbank); `webpay_orders` sin acceso anónimo; RLS por usuario en perfiles, vehículos y pedidos; acciones de administración verificadas con `is_store_admin()` en SQL, no solo ocultando botones; seguimiento por enlace con clave no secuencial; sin secretos en el repositorio (revisado: no hay `service_role`, claves Resend ni Webpay).

**Riesgos y recomendaciones:**
1. **Formularios públicos sin límite persistente** (`enviar-cotizacion`, `contacto`): agregar Cloudflare Turnstile (gratuito) y un límite por IP/correo en SQL. Prioridad alta antes de campañas.
2. **Archivos sobrantes** en el repositorio: `administracion (1).html` (versión antigua del panel), `index (1).ts`, `index.ts` antiguo, 15 archivos `LEEME_*`/`INSTRUCCIONES_*`. No se borraron (requiere tu autorización). Recomiendo moverlos fuera de la raíz pública.
3. **Sin cabeceras de seguridad**: GitHub Pages no permite CSP por cabecera y el sitio usa scripts en línea. Opción futura: Cloudflare delante del dominio.
4. **Correo del administrador**: un documento antiguo habla de `contacto@solucar.cl` y el panel usa `contacto@solucarmas.cl`. Confirmar cuál está en `store_admins` (la consulta 8 del SQL de diagnóstico muestra la cantidad).
5. La nueva función `vehiculo-patente` limita consultas en memoria (por instancia). Para tráfico alto conviene un límite persistente.

## 3. Pruebas realizadas (en este entorno, con el catálogo simulado)

Servidor local + Chrome sin interfaz. Supabase, Transbank, Resend y AutoRiesgo **no** eran accesibles desde aquí, así que las respuestas del catálogo se simularon con 8 productos de ejemplo.

| Prueba | Resultado |
|---|---|
| Sintaxis JS de `app.js`, `solucar-v2.js`, `inicio-v2.js`, `pago-v2.js`; TypeScript de `vehiculo-patente` | OK |
| Sin errores de JavaScript en 10 páginas (inicio, tienda, pago, cuenta, administración, gestión, seguimiento, información, resultado de pago, cotización recibida) | OK |
| Sin desbordamiento horizontal en 320, 375, 390, 430, 768, 1024, 1440 y 1920 px, claro y oscuro (inicio, tienda, pago, información) | OK tras correcciones |
| Patente rápida de portada → formulario con «BBBB12» normalizado y validado | OK |
| Botón de datos del vehículo sin función desplegada → mensaje amable + ingreso manual que se agrega a la solicitud | OK |
| Envío de cotización (respuesta simulada) y bloqueo de reenvío idéntico | OK |
| Búsqueda con sinónimo («balatas» → «pastilla») y estado sin resultados con solicitud | OK |
| Comparador (2 productos, diferencias resaltadas), favoritos, categoría por URL, asistente hasta el paso final con aviso de seguridad | OK |
| Mi vehículo + carrito con foto y aviso de compatibilidad | OK |
| Validaciones del checkout (correo, teléfono chileno, revisión final) | OK |
| Accesibilidad axe-core (WCAG 2.0/2.1/2.2 A y AA) en inicio y tienda (claro y oscuro) y pago | 0 errores tras corregir contraste y el carrito oculto con foco |

## 4. Pruebas pendientes (debes hacerlas en el sitio real tras publicar)

- [ ] Catálogo real: búsqueda, categorías, filtro por vehículo, paginación, fotos de Storage.
- [ ] Cotización real: llega el correo a contacto@solucarmas.cl con la línea «[Vehículo indicado por el cliente]» cuando corresponda; comprobante en pantalla.
- [ ] Función `vehiculo-patente` (si la despliegas) con una patente conocida; revisar Logs.
- [ ] Checkout en **ambiente de integración** de Webpay: aprobado, rechazado, cancelado, recarga del resultado. Sin cobros reales.
- [ ] Registro, inicio de sesión, recuperación de contraseña y «Guardar también en mi cuenta» del vehículo.
- [ ] Panel: «Herramientas de prueba» abre y los simuladores siguen enviando correos de prueba.
- [ ] Celulares reales (iPhone Safari y Android Chrome): barra inferior, WhatsApp, carrito.
- [ ] Lighthouse: **no se midió** (sin acceso al sitio publicado). Medir en Chrome DevTools tras publicar.

## 5. Información que la administración debe confirmar

1. Si `enviar-cotizacion` exige la descripción del repuesto. Hoy es obligatoria en el formulario; si la función no la exige, puede pasar a opcional como pediste.
2. Si la función pública del catálogo puede devolver `stock` y `oem` (para mostrar disponibilidad y OEM en tarjetas).
3. Correo administrador vigente en `store_admins`.
4. Políticas reales de cambios, devoluciones y garantías, razón social, RUT y domicilio para `informacion-comercial.html` (no se inventaron).
5. Tarifas, plazos y comunas de despacho (siguen pendientes en Gestión integral; la compra queda bloqueada hasta aprobarlas, como antes).
6. Si se desea instalar una herramienta de analítica y con qué aviso de consentimiento.

## 6. Propuesta para la etapa 2 (requiere el diagnóstico SQL)

- Búsqueda en servidor con `unaccent` + `pg_trgm` (tolerancia real a errores) y tabla de sinónimos editable desde el panel.
- Navegación por marca de vehículo con las marcas reales de las fichas de compatibilidad.
- Gestión de cotizaciones en el panel (estados Recibida → Cerrada, notas internas, PDF), con tabla nueva y RLS.
- Solicitudes de repuestos con foto en un bucket **privado**.
- Seguimiento con línea de tiempo con fechas reales por estado.
- Recompra desde pedidos anteriores, CSV de importación/exportación con validación de duplicados.
- Correos Resend en HTML con logo y botones (hoy los de venta son texto plano).
- Valoraciones con compra verificada y moderación (oculto hasta estar listo).
