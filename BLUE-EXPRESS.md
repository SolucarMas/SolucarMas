# Blue Express en Solucar Más

## Si el botón de Webpay está desactivado

Desde Administración, abre Gestión integral → Configuración → Cobertura y condiciones de entrega. Revisa comunas, plazos y condiciones con el responsable de la tienda. Cuando estén aprobadas, marca «Habilitar compras» y guarda. Esto afecta las ventas de la tienda. La actualización de la interfaz no activa cobros por su cuenta.

Si solo aparece reparto propio, revisa la función webpay descrita abajo. El formulario y el botón de Webpay siguen visibles. La consulta de Blue Express no retrasa el inicio de un pago con reparto propio. No se necesita una credencial de Blue Express para esta modalidad manual.

## Activación del envío por pagar

El pago por Webpay corresponde al valor de los productos menos los descuentos. La sección de entrega ofrece reparto propio por defecto y Blue Express cuando está disponible. Ambos usan las comunas aprobadas por la tienda. Esta lista no verifica la cobertura del transportista. Confirma con Blue Express que los productos y destinos ofrecidos admiten pago por el destinatario antes de habilitar esta versión.

1. Despliega primero la función webpay actualizada en un entorno de integración de Supabase. La ruta GET con accion=metodos-envio debe devolver bluePorPagar en true. Si el servidor anterior sigue activo o falla la consulta, la página mantiene el reparto propio.
2. Publica la versión de prueba del sitio con la misma configuración de Supabase. Verifica ambas opciones, la dirección y el consentimiento. Al cambiar de opción, el comprador debe volver a aceptar las condiciones.
3. Prueba una compra por cada modalidad con Webpay de integración. Comprueba el total, el comprobante y el campo customer.metodo_envio en webpay_orders. Los valores previstos son propio y blue_por_pagar. No hay columnas nuevas. Confirma que los pedidos Blue Express queden fuera de las rutas de reparto local.
4. Después de validar, aplica el mismo orden de despliegue en producción. Para revertir, vuelve primero a la web anterior y conserva el servidor actualizado para los pedidos ya creados.

## Primeros envíos

1. Ingresa a https://app.bluex.cl/ con el correo que administrará los despachos de Solucar Más. Usa la cuenta de empresa ya inscrita.
2. Confirma que el repuesto sea admisible, especialmente si contiene líquidos o baterías. Mide y pesa el paquete embalado. Cotiza con el origen y destino reales en https://www.blue.cl/emprendedores y acuerda el costo con el cliente antes de cobrar. Esta versión conserva la coordinación por separado del flete.
3. En Administración, abre la venta pagada. Usa «Crear etiqueta en Blue Express». Completa el envío en el portal, elige la modalidad por pagar a domicilio, verifica quién paga y genera la etiqueta allí. La etiqueta interna de Solucar Más no sirve como etiqueta del transportista.
4. Marca «Enviar por Blue Express», pega el número de envío numérico y guarda. Al entregar el paquete a Blue Express, actualiza el estado a Despachado. Comprueba la entrega antes de marcar Entregado. Los estados se actualizan manualmente.
5. El comprador puede copiar el número y consultar el portal desde Mi cuenta o desde el enlace privado original de seguimiento. No se genera un segundo correo automático.

## Antes de publicar

- Trabaja en una rama de prueba. Usa la carpeta del proyecto con su flujo de GitHub Pages. Publica únicamente la salida de node scripts/construir-sitio.mjs _site.
- En Supabase compara la función webpay desplegada con supabase/functions/webpay/index.ts. Si las versiones difieren, incorpora los cambios de start, saleMailContent, publicTracking, status y la ruta metodos-envio sin sobrescribir otras actualizaciones. Conserva la configuración y los secretos del entorno. No se requieren claves de Blue Express para esta modalidad.
- Confirma en pruebas que save_webpay_fulfillment_v2 y sm_ops_write guardan tracking y sincronizan customer_orders. El ZIP no incluye las definiciones activas de ambas funciones. Verifica que la referencia se conserve al recargar y aparezca en la cuenta correcta. Comprueba el enlace privado con un pedido autorizado en el entorno de pruebas. El simulador no publica referencias reales.
- Prueba también una entrega local y comprueba que una referencia genérica nunca aparezca en el enlace privado como número Blue Express. Si falla, conserva la versión anterior hasta resolverlo.

## Solicitud de API

https://www.blue.cl/empresas/formulario-empresas

Somos Solucar Más, tienda chilena de repuestos en solucarmas.cl. Usamos desarrollo propio con Supabase y Webpay Plus. Estamos comenzando a despachar. ¿Pueden habilitar API para nuestro volumen inicial? Necesitamos cotizar por comuna, peso y dimensiones, generar etiquetas y consultar estados. Agradeceríamos requisitos comerciales, documentación, acceso de prueba y restricciones de transporte para repuestos automotrices.

No ingreses un volumen ficticio. Si el formulario no admite tu volumen, usa el canal de atención de Blue Express. Guarda las futuras credenciales solo en secretos de servidor.
