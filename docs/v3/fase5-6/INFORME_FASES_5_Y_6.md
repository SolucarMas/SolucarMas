# Solucar Más V3.0 · Informe de las fases 5 y 6

Fecha: 07-12-2026. Base: fase 2. Se adelantaron estas fases mientras llega el resultado de
`supabase/sql/20261207_recuperar_esquema_solo_lectura.sql`, que necesitan las fases 3 y 4.
**Nada se desplegó.** No hay SQL, Edge Functions ni secretos nuevos.

## Fase 5 · Asistente de repuestos por reglas

- Nuevo `asistente-reglas.js`: interpreta lo que escribe el cliente con **reglas fijas y visibles en el código**.
  - Ejemplos: «ruido al frenar» lleva a Frenos, «no parte» a Sistema eléctrico y «patina el embrague» a Transmisión.
  - Detecta códigos de pieza (OEM o número de parte), como 04465-0D090, y ofrece buscarlos en la tienda.
  - Usa la misma corrección de tipeo del buscador.
  - Si dos sistemas empatan, no elige: le pregunta al cliente. Si no entiende el texto, lo dice.
- No es inteligencia artificial y no diagnostica. Siempre muestra «orientación, no es un diagnóstico».
  - Con frenos, dirección, temperatura o humo, recomienda no conducir y pedir una revisión profesional.
- Lo escrito se agrega al resumen que pasa a la cotización y al mensaje de WhatsApp. **El texto nunca se envía a la analítica.**
- No usa ninguna IA externa. Si algún día se quiere una, debe ser opcional y estar apagada por defecto, como pide el encargo.
- **Notificaciones (pendiente):** los avisos por cambio de estado de cotizaciones y pedidos dependen de las tablas de las fases 3 y 4.
  - Se harán junto con esas fases.
  - Los correos actuales siguen igual: confirmación de cotización al cliente, aviso interno y correos de pago.

## Fase 6 · SEO, rendimiento, accesibilidad, analítica y pruebas

### SEO
- 8 páginas estáticas indexables: `repuestos.html` (índice) y una por sistema.
  - Los sistemas son frenos, filtros y mantención, suspensión y dirección, iluminación, sistema eléctrico, motor, y embrague y transmisión.
  - Cada página tiene título y descripción propios, canonical, Open Graph y datos estructurados (BreadcrumbList y WebPage).
  - Cada una enlaza a la búsqueda real de la tienda y a la cotización por patente.
  - **No incluyen precios, stock, marcas, plazos, garantías ni compatibilidades.** La prueba revisa que no aparezcan.
- Se generan con `node scripts/generar-paginas-seo.mjs`, que también actualiza `sitemap.xml`. No se editan a mano.
- La portada y la tienda enlazan a «Repuestos por sistema» desde el pie de página.

### Rendimiento
- La portada cargaba **11 hojas de estilo y 3 bloques de estilo escritos dentro del HTML**; la tienda, 9 hojas y 4 bloques.
  - Ahora cada una carga **un solo archivo** (`estilos-portada.css`, `estilos-tienda.css`), en el mismo orden de la cascada.
  - Las páginas por sistema reutilizan el de la tienda, que ya queda guardado en el navegador.
- `index.html` bajó de 67 KB a 31 KB y `tienda.html` de 51 KB a 15 KB.
- Se quitó la doble descarga de la fuente de Google en esas páginas.
- **El aspecto es idéntico:** comparé capturas píxel a píxel, antes y después, de portada y tienda en 390 y 1440 px, en claro y oscuro.
- Los originales se conservan. Los bloques que estaban dentro del HTML quedaron en `css-extraido/`.
  - Si editas un CSS, ejecuta `node scripts/unir-css.mjs`. GitHub Actions avisa si se te olvida.
- Pendiente informativo: `camion-accidentado.jpg` y `peugeot-partner-*.webp` (unos 1,2 MB) no los usa ninguna página.
  - No los borré: podrían estar enlazados desde fuera, por ejemplo en redes sociales. Decide tú.

### Accesibilidad (WCAG 2.2 AA, revisión automática con axe-core)
- **Botón del carrito:** el lector de pantalla ahora dice «Abrir carrito de compras, 2 productos». Antes leía un «0» suelto.
- **Contrastes corregidos:**
  - Enlaces en modo oscuro de información comercial.
  - El texto «Arrastra para mover» de WhatsApp, en claro y oscuro.
  - Enlaces de las páginas nuevas, que además van subrayados.
- **Resultado:** 0 problemas detectables en portada, tienda, información comercial, las 8 páginas nuevas, cuenta, pago, seguimiento y confirmaciones, en claro y oscuro.
  - Una revisión automática no reemplaza una prueba con personas ni con lectores de pantalla reales.

### Analítica que respeta la privacidad: **apagada por defecto**
- `analitica.js` y `analitica-config.js` están preparados para Umami (código abierto, sin cookies, con plan gratuito o instalación propia).
- Mientras `activa: false`, **no se carga nada**.
- Activada, solo cuenta visitas y eventos como «cotización iniciada».
  - Nunca registra patentes, correos, teléfonos, nombres, búsquedas ni el texto del asistente: filtra los datos dos veces.
  - No registra los parámetros de la URL.
  - Respeta «No rastrear» y «Global Privacy Control» del navegador.
- Antes de activarla, agrega una mención en la sección de privacidad de información comercial. No lo hice para no redactar condiciones legales sin tu revisión.

### Pruebas automáticas y GitHub Actions
- `tests/ejecutar_pruebas.sh` corre todas las pruebas del sitio con un comando.
- El flujo de GitHub Actions ahora:
  1. Comprueba que los archivos generados estén al día.
  2. Corre las pruebas del asistente y todas las de navegador en Chrome, con servicios simulados y sin credenciales.
  3. **No publica si algo falla.** La publicación sigue desactivada mientras no crees la variable `PUBLICAR_CON_ACTIONS`.

## Pruebas realmente ejecutadas (07-12-2026, con servicios simulados)

| Prueba | Resultado |
|---|---|
| `tests/unidad/asistente_reglas.test.js` | 11/11 |
| `fase5_asistente.js` (flujo completo, resumen, WhatsApp, cotización, sin IA externa, analítica sin texto) | 12/12 |
| `fase6_seo_analitica.js` (SEO, analítica apagada/encendida/GPC, axe en 11 páginas × 2 temas, anchos) | 61/61 |
| `fase2_portada.js` | 58/58 |
| `revision_20261206.js`, `fase1_sesion.js`, `cotizacion_compat.js` | 0 fallos |
| Capturas antes/después de unir CSS (8 capturas) | idénticas píxel a píxel |
| `construir-sitio.mjs` | OK, 92 archivos públicos, sin secretos ni enlaces rotos |

**Pendiente con servicios reales:** Google Search Console (enviar el sitemap), Umami (si decides activarla), y medir la velocidad real con PageSpeed Insights una vez publicado.

## Archivos
- **Nuevos:**
  - `asistente-reglas.js`, `analitica.js`, `analitica-config.js`, `paginas-seo.css`.
  - `estilos-portada.css` y `estilos-tienda.css` (generados).
  - `repuestos*.html` (generados) y la carpeta `css-extraido/`.
  - `scripts/unir-css.mjs`, `scripts/unir-css.config.json`, `scripts/generar-paginas-seo.mjs`.
  - `tests/ejecutar_pruebas.sh`, `tests/unidad/`, `tests/navegador/fase5_asistente.js`, `fase6_seo_analitica.js` y `.gitignore`.
- **Modificados:**
  - `index.html`, `tienda.html`, `informacion-comercial.html`, `pago.html`.
  - `app.js`, `pago.js`, `inicio-v2.js`, `solucar-v3.css`, `whatsapp-flotante.css`.
  - `sitemap.xml`, `scripts/construir-sitio.mjs`, `.github/workflows/publicar-sitio.yml`.
