# enviar-cotizacion · código NO incluido en el ZIP

La función está desplegada en Supabase (proyecto `xbinmvvhaymmlykhtpda`) y funciona, pero su
`index.ts` no venía en el ZIP. No se reconstruyó a ciegas: hacerlo podría borrar controles que
hoy existen (AutoRiesgo, validaciones, límites, correo con Resend).

## Cómo recuperarlo (antes de cualquier cambio)

Opción A (panel): Supabase → Edge Functions → `enviar-cotizacion` → Code → copia todo el
contenido y guárdalo aquí como `supabase/functions/enviar-cotizacion/index.ts`.

Opción B (CLI):
```
supabase login
supabase functions download enviar-cotizacion --project-ref xbinmvvhaymmlykhtpda
```

Luego súbelo al repositorio (no contiene secretos: los secretos están en Edge Functions → Secrets).

## Qué revisar en ese código (punto 7 de la revisión)
- Si acepta un campo adicional `vehiculo` en el JSON. Si lo acepta (o ignora campos desconocidos
  sin rechazar la solicitud), puedes activar `QUOTE_VEHICLE_FIELD = true` en `app.js` para enviar la
  ficha del vehículo por separado. Mientras tanto, la ficha viaja al final de `necesidad` con su
  espacio reservado (nunca se trunca).
- Que no rechace descripciones de 2.000 caracteres.
