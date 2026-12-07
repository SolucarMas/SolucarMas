# Solucar Más V3.0 · Informe de la fase 2: experiencia del cliente

Fecha: 07-12-2026. Base: fase 1 (commit «V3.0 fase 1: estabilidad y seguridad»).
**Nada se desplegó.** Esta fase solo cambia archivos públicos del sitio: no hay SQL, Edge Functions ni secretos nuevos.

## 1. Qué cambió para el cliente

### Portada: la patente es la protagonista
- Nuevo título: **«El repuesto que necesitas, sin complicaciones.»** y un campo de patente grande, con formato de placa
  chilena, y el botón **«Encontrar mi repuesto»**. El buscador por nombre/código OEM queda como opción secundaria debajo.
- Al enviar la patente, la portada consulta la función `vehiculo-patente` (la misma lectura de AutoRiesgo que ya usa
  `enviar-cotizacion`) y muestra el resultado **en la misma página**:
  - **Vehículo identificado:** «✓ Toyota Yaris 2019 1.5 · BBBB12», con la aclaración de que esos datos *no confirman por
    sí solos* la compatibilidad, y los botones «Ver repuestos para mi vehículo» (tienda filtrada) y «Cotizar con mi patente».
  - **Sin datos o servicio caído:** mensaje honesto («No encontramos datos técnicos…» / «No pudimos identificar…»), se
    guarda la patente y se ofrece «Cotizar con mi patente» e «Indicar marca y modelo» (opcional). Si el cliente ya había
    escrito marca/modelo para esa misma patente, se conservan; una patente distinta no hereda datos de otra.
- Al volver a la portada, se recuerda el vehículo guardado (solo en ese navegador; se borra al cerrar sesión, fase 1).
- Se respeta tu decisión: basta la patente, el vehículo se identifica solo y marca/modelo son solo corrección opcional.
- Sin JavaScript, el formulario de patente ya no envía la patente en la URL (se quitó el atributo `name`).

### Nueva sección «¿Cómo prefieres comprar?»
Tres perfiles (particulares, mecánicos y talleres, empresas y flotas) que llevan a la patente, al buscador por código y
a la sección de soluciones; y tres pasos simples. **No se agregaron precios, plazos, garantías ni testimonios.**

### Tienda: cuatro estados de compatibilidad
| Estado | Cuándo aparece | Texto en la tarjeta |
|---|---|---|
| Verificada | El filtro del servidor coincide con marca, modelo, año válido **y** motor | «Compatible según ficha: …» |
| Parcial | Coincide, pero falta modelo, año o motor (o el año está fuera de rango) | «Coincidencia parcial: …» |
| Desconocida | No hay ficha que confirme el producto para el vehículo guardado | «Compatibilidad desconocida» |
| Incompatible | **Solo** si el servidor devuelve `fit_status = 'incompatible'` | «No compatible con …» |

Cada insignia tiene una explicación al pasar el cursor (`title`) y en la ficha del producto.
El estado «incompatible» **no se activa todavía**: el RPC actual no envía `fit_status`. Queda listo para cuando la
fase 4 agregue ese campo con datos reales; nunca se deduce en el navegador.

- `tienda.html?vehiculo=1` activa «Solo mi vehículo» y filtra en el servidor con los datos guardados.

### Búsqueda tolerante a errores de tipeo
- Si la búsqueda exacta no trae resultados, se prueban correcciones contra el vocabulario de sinónimos ya existente
  (distancia de edición 1–2, con transposiciones): «batreia» → «bateria», «amortiguadr» → «amortiguador»,
  «embrauge» → «embrague», «filtro de aciete» → «filtro de aceite». El cliente ve «No encontramos «X». Mostramos
  resultados para «Y»».
- No se corrigen códigos con números (OEM/SKU), palabras de menos de 4 letras ni casos ambiguos entre dos piezas distintas.

### Movimiento, móvil y detalles
- Las secciones aparecen suavemente al desplazarse; con «reducir movimiento» del sistema no hay animaciones.
- El número del carrito hace un pequeño rebote al agregar un producto.
- Revisado en 320, 360, 390, 430, 768, 1024, 1440 y 1920 px, en claro y oscuro: sin desplazamiento horizontal y con
  «Encontrar mi repuesto» visible sin desplazar en todos los anchos. Se corrigió que el botón flotante de WhatsApp tapara
  los enlaces del hero en móvil.

## 2. Archivos modificados
| Archivo | Cambio |
|---|---|
| `index.html` | Hero nuevo con patente, sección de perfiles, enlaces a `solucar-v3.css`, versiones de caché |
| `inicio-v2.js` | Consulta de patente en la portada, resultado en línea, aparición al desplazarse |
| `solucar-v3.css` (nuevo) | Estilos de la fase 2 (hero, perfiles, estados, animaciones, móvil, movimiento reducido) |
| `app.js` | 4 estados de compatibilidad, `?vehiculo=1`, explicación en la insignia, rebote del carrito |
| `solucar-v2.js` | Corrección de errores de tipeo en `searchCandidates` |
| `tienda.html`, `informacion-comercial.html` | Enlaces a CSS/JS con versión nueva |
| `tests/navegador/revision_20261206.js` | Ajuste: año sin motor ahora es «Coincidencia parcial» (antes «Compatible según ficha») |
| `tests/navegador/fase2_portada.js`, `fase2_accesibilidad.js` (nuevos) | Pruebas de esta fase |

Se conserva la identidad visual (colores, logo, tipografía) y todas las funciones previas.

## 3. Pruebas realmente ejecutadas (07-12-2026, Chrome + Playwright, Supabase y AutoRiesgo **simulados**)
| Prueba | Resultado |
|---|---|
| `fase2_portada.js` (portada, patente encontrada/no encontrada/caída/error, `?vehiculo=1`, 4 estados, búsqueda tolerante, movimiento reducido, 8 anchos) | **58/58** |
| `fase2_accesibilidad.js` (axe-core WCAG 2.2 A/AA, portada claro/oscuro, 390 y 1440 px) | **0 violaciones** |
| `revision_20261206.js` (regresión revisión 9 puntos) | **47/47** |
| `cotizacion_compat.js` (código real de `enviar-cotizacion` con arnés local) | **0 fallos** |
| `fase1_sesion.js` (privacidad entre sesiones) | **0 fallos** |
| Flujos generales (asistente, carrito, formularios) | sin errores de JavaScript |
| `scripts/construir-sitio.mjs` (sin secretos ni enlaces rotos) | OK, 78 archivos públicos |

**Pendiente con credenciales reales:** la consulta real de patente (requiere `vehiculo-patente` desplegada) y que el
catálogo real tenga fichas de compatibilidad con motor para que aparezca «verificada».

## 4. Limitaciones honestas
- Sin `vehiculo-patente` desplegada, la portada no identifica el vehículo: guarda la patente y deriva a cotizar.
- El estado «incompatible» depende de un campo que el servidor aún no envía (fase 4).
- La corrección de tipeo solo conoce el vocabulario de sinónimos; no inventa equivalencias técnicas.
