# Solucar Más V3.0 · Pulido visual y cierre de detalles (08-12-2026)

Base: fases 1, 2, 5 y 6. **Nada se desplegó.** No hay SQL, Edge Functions ni secretos nuevos.
Se revisaron con capturas todas las páginas públicas en 390 y 1440 px, en modo claro y oscuro.

## Lo que se veía feo o inconcluso, y qué se hizo

| Dónde | Problema | Corrección |
|---|---|---|
| Páginas «Repuestos por sistema» (8) | Se veían con letra Arial: al unir el CSS se perdió la fuente de la marca | Cargan DM Sans y Manrope; nuevo encabezado fijo (Inicio, Tienda, Cotizar), listas, pasos numerados, aviso de seguridad con ícono y pie azul noche como el de la portada |
| Portada · preguntas frecuentes e información para comprar | Triángulo negro del navegador y un espacio vacío bajo cada pregunta | Flecha propia que gira al abrir, pregunta centrada en su caja y borde de acento al abrir |
| Portada · categorías | «Lubricante/s» e «Iluminació/n» se cortaban a mitad de palabra | Columnas más anchas y corte solo entre palabras |
| Encabezado | Burbuja roja con «0» con el carrito vacío | La burbuja aparece solo cuando hay productos |
| Pie de página (portada y tienda) | Dos avisos que decían lo mismo y una línea suelta | Una sola franja: derechos, condiciones de compra y aviso de disponibilidad |
| Tienda en el teléfono | Cada producto dejaba una columna blanca vacía junto a la foto y las acciones muy separadas | La foto queda junto al nombre; precio y acciones van abajo, a todo el ancho. Cada tarjeta es unos 60 px más baja |
| Tienda · «Filtrar por vehículo» | Triángulo del navegador | Misma flecha que los acordeones |
| Títulos grandes | Letras demasiado apretadas («Hablemos de tu») | Espaciado de -0,055 em a -0,035 em |
| Tienda, paso 3 | «Si la integración está disponible, el servidor inicia la transacción…» | «Pagas con débito, crédito o prepago en la plataforma de Transbank. Confirmamos la compra cuando Transbank aprueba el pago.» |
| Portada, carrito | «…mediante Webpay cuando la integración está disponible» | «El pago se procesa en Webpay Plus, la plataforma de Transbank.» |
| Mi cuenta | Textos para el programador a la vista del cliente: «Tus claves se validan mediante Supabase», «…si instalas las tablas… incluidas en el ZIP», «Comprueba la URL… supabase-config.js» | Textos para el cliente; candado dibujado en vez de emoji |
| Mi cuenta en el teléfono | El formulario quedaba bajo casi una pantalla de texto de marca | En el teléfono se ocultan la tarjeta «Tu operación es nuestra prioridad» y la lista de puntos |
| Mi cuenta y pago | El menú decía «Servicios»; en la portada dice «Talleres y flotas» | Mismo nombre en todo el sitio |
| Mi cuenta | Tarjeta con franja roja a un costado | Borde completo |
| Seguimiento de pedido | Otra identidad: letra del sistema, logo escrito a mano, botón azul oscuro. Con un enlace malo ofrecía «Actualizar estado», que no servía | Logo real, fuentes y rojo de la marca. Con un enlace inválido ofrece «Ver mis pedidos en Mi cuenta» |

## Archivos
- **Nuevo:** `pulido-v3.css`, la última capa de estilos. Se une a `estilos-portada.css` y `estilos-tienda.css`, y se enlaza en `pago.html`, `cuenta.html` e `informacion-comercial.html`.
- **Modificados:** `index.html`, `tienda.html`, `cuenta.html`, `pago.html`, `informacion-comercial.html`, `seguimiento.html`, `seguimiento.js`, `app.js`, `pago.js`, `paginas-seo.css` y `scripts/generar-paginas-seo.mjs`. Además `scripts/unir-css.config.json` y `.gitignore`, que ahora ignora `_site/`.
- **Regenerados:** `estilos-portada.css`, `estilos-tienda.css`, `repuestos*.html` y `sitemap.xml`.

## Pruebas (08-12-2026, servicios simulados)
- `tests/ejecutar_pruebas.sh`: 0 conjuntos con fallos.
  - Asistente 11/11, revisión 0 fallos, sesión 0 fallos, portada 58/58, asistente en navegador 12/12, SEO y accesibilidad 61/61.
  - Incluye axe-core en 11 páginas, en claro y oscuro.
- `fase2_accesibilidad.js`: sin violaciones en 390 y 1440 px, en claro y oscuro.
- `unir-css.mjs --comprobar` y `generar-paginas-seo.mjs --comprobar`: al día.
- `construir-sitio.mjs`: OK.

## No lo toqué (necesita tu decisión o datos)
- **Información comercial:** el texto legal todavía dice «siempre que esté habilitado y correctamente configurado» y nombra a Supabase y Resend. Es texto legal: revísalo tú.
- **Fases 3 y 4** (panel, estados «incompatible», avisos por cambio de estado): siguen esperando el resultado de `supabase/sql/20261207_recuperar_esquema_solo_lectura.sql`.
- **Imágenes sin uso** (`camion-accidentado.jpg`, `peugeot-partner-*.webp`, unos 1,2 MB): siguen en el repositorio por si alguien las enlaza desde fuera.
