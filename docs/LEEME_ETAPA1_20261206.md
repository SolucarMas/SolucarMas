# SOLUCAR MÁS · Etapa 1 del perfeccionamiento (06-12-2026)

Esta entrega mejora el sitio **sin reconstruirlo**: se conservan marca, logo, colores, dominio, contactos, catálogo, Supabase, Webpay Plus, Resend, la cotización por patente con AutoRiesgo, modo claro/oscuro y los simuladores del panel.

**Esta etapa no toca la base de datos ni las Edge Functions publicadas.** Todo lo nuevo funciona con los servicios que ya tienes. Lo único de servidor que se incluye es **opcional** y va en archivos aparte.

---

## 1. Qué cambió (registro de cambios)

### Archivos nuevos
| Archivo | Para qué sirve |
|---|---|
| `solucar-v2.css` | Variables de color centralizadas (claro/oscuro), componentes nuevos, móvil, accesibilidad y contraste WCAG AA. Se carga al final. |
| `solucar-v2.js` | Módulo compartido: «Mi vehículo», barra inferior móvil, WhatsApp con contexto, historial de búsquedas, favoritos, comparador y analítica **sin rastreadores**. |
| `inicio-v2.js` | Portada: buscador central con sugerencias, patente rápida, categorías reales, productos del catálogo y asistente guiado. |
| `pago-v2.js` | Checkout: validaciones chilenas, indicador de pasos, revisión final y conservación de lo escrito si hay un error. |
| `supabase/functions/vehiculo-patente/index.ts` | **Opcional.** Consulta datos técnicos del vehículo para que el cliente los confirme antes de cotizar. |
| `supabase/sql/20261206_diagnostico_solo_lectura.sql` | **Solo lectura.** Documenta tablas, RLS y funciones reales para preparar la etapa 2. |
| `docs/` | Esta documentación. |

### Archivos modificados
| Archivo | Cambio |
|---|---|
| `index.html` | Portada nueva: buscador central, cotización por patente destacada, «¿No sabes qué pieza necesitas?», barra «Mi vehículo», franja de confianza, categorías y productos reales, asistente guiado, sección «No lo encuentras» y «Talleres y flotas», 10 preguntas frecuentes, SEO (título, descripción, Open Graph, datos estructurados WebSite con búsqueda). El formulario de cotización conserva **los mismos campos y el mismo envío**. |
| `tienda.html` | Barra «Mi vehículo», orden por precio, filtros activos visibles y removibles, favoritos, ficha con estado de compatibilidad, «Consultar compatibilidad», «Consultar por WhatsApp», compartir y SEO. |
| `app.js` | Catálogo: sinónimos y errores comunes, sugerencias accesibles, historial local, estados de compatibilidad y disponibilidad **solo con datos reales**, tarjetas nuevas, comparador, favoritos, skeletons, estado «sin resultados» con solicitud del repuesto. Carrito: fotos y aviso de compatibilidad. Cotización: formato de patente chilena en vivo, consulta opcional de vehículo, corrección manual, protección contra envíos duplicados. Corrige un error: las secciones con animación **desaparecían** al salir de pantalla. |
| `pago.html` | Indicador de 6 pasos, selector de las 16 regiones, bloque «Revisión final». El pago (`pago.js`) no se modificó. |
| `administracion.html` | Los simuladores pasan al final, dentro de **«Herramientas de prueba»**, con franja de advertencia. Sus IDs y su funcionamiento no cambian. |
| `informacion-comercial.html` | Carga el módulo compartido (barra inferior móvil). |
| `robots.txt`, `sitemap.xml` | Excluye páginas privadas; agrega fechas. |

### Detalle por prioridad
- **Cotización por patente:** mayúsculas y limpieza automática (espacios, puntos, guiones), validación de formatos chilenos (BBBB12, AB1234, motos), indicador de carga, mensajes claros, protección contra doble clic y contra reenvío idéntico en 10 minutos, confirmación o corrección manual de marca/modelo/año/motor (se agrega al texto de la solicitud), opción de recordar el vehículo. **La descripción del repuesto sigue siendo obligatoria**, como hoy, porque la función `enviar-cotizacion` publicada no está en el ZIP y no sabemos si la exige (ver pendientes).
- **Búsqueda:** si «balatas» no da resultados, la tienda busca «pastilla» y lo avisa. Hay sinónimos chilenos y errores comunes (aseite, plumilla, ampolleta, anticongelante…). No inventa resultados.
- **Compatibilidad:** tres estados. «Compatible según ficha» **solo** cuando el producto viene del filtro de fichas que carga Solucar Más (marca/modelo/año/motor en Gestión integral). «Compatibilidad no verificada» si el cliente guardó su vehículo. «Por confirmar» en los demás casos. Nunca se deduce por nombre.
- **Disponibilidad:** solo se muestra si el catálogo entrega `stock`. Hoy la función pública `sm_catalog_fitment_v3` probablemente no lo entrega, así que no se muestra nada (no se inventa).
- **Móvil:** barra inferior (Inicio, Buscar, Cotizar, Carrito, Cuenta) solo en portada, tienda e información; no aparece en el checkout. Tarjetas horizontales de una columna. La burbuja de WhatsApp se aparta al desplazarse y vuelve al detenerse.
- **Analítica:** solo eventos internos (`sm:track`). No se cargó ninguna herramienta externa. Los eventos nunca incluyen patente, correo, teléfono, dirección ni nombre.

---

## 2. Cómo publicar (GitHub Pages)

1. Respalda tu repositorio actual (rama o copia).
2. Copia a la **raíz** del repositorio estos archivos de la carpeta del ZIP:
   - Nuevos: `solucar-v2.css`, `solucar-v2.js`, `inicio-v2.js`, `pago-v2.js`
   - Modificados: `index.html`, `tienda.html`, `app.js`, `pago.html`, `administracion.html`, `informacion-comercial.html`, `robots.txt`, `sitemap.xml`
   - La carpeta `docs/` es opcional. La carpeta `supabase/` **no** necesita publicarse en GitHub Pages.
3. Si tu repositorio tiene cambios más recientes que este ZIP en esos archivos, **combínalos** en vez de sobrescribir.
4. Commit y push. Espera la publicación y recarga con Ctrl+F5 (las versiones de caché ya se actualizaron a `?v=20261206`).
5. Verifica en el sitio real (ver la lista de pruebas pendientes en `PENDIENTES_Y_PRUEBAS_20261206.md`).

**No se requiere ningún cambio en Supabase, Webpay ni Resend para publicar esta etapa.**

## 3. Opcional: consulta de datos del vehículo

El botón «Ver datos de mi vehículo (opcional)» llama a una función nueva `vehiculo-patente`. Si no la despliegas, el botón muestra un mensaje amable y el cliente puede escribir marca, modelo y año a mano. La cotización funciona igual.

Para activarla:
1. Supabase → Edge Functions → **Create new function** → nombre exacto `vehiculo-patente`.
2. Pega `supabase/functions/vehiculo-patente/index.ts` y despliega con **Verify JWT desactivado**.
3. No necesita secretos.
4. Prueba con una patente que puedas verificar y revisa los Logs: si AutoRiesgo usa otros nombres de campo, ajusta la lista `ALIASES` del archivo.

Esta función nunca devuelve datos del propietario: ignora cualquier rama con nombre, RUT, dirección, multas o pagos.

## 4. Advertencia importante sobre `index.ts`

El `index.ts` (Webpay) que venía en el ZIP **es más antiguo que el que tienes publicado**. El sitio usa acciones (`seguimiento-publico`, `seguimiento-admin`, `simular-postventa`, cupones y condiciones de despacho) que ese archivo no contiene. **No lo despliegues**: romperías el seguimiento, los simuladores y los cupones. Esta etapa no lo modificó.
