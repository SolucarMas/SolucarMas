/* SOLUCAR MÁS · Dibujos de categorías (estilo ficha técnica: línea azul y la pieza clave en rojo).
   Un solo lugar para los íconos de la portada, el menú de categorías, la tienda y las páginas por sistema.
   Uso: SMIconos.svg('Frenos') → texto SVG. Si la categoría es nueva y no calza con ninguna, usa la caja genérica. */
(function (root) {
  'use strict';
  // tr = trazo rojo · rr = relleno rojo
  const D = {
    freno: '<circle cx="22" cy="26" r="17"/><circle cx="22" cy="26" r="7"/><path d="M22 14v.01M11.6 20v.01M11.6 32v.01M22 38v.01M32.4 32v.01" stroke-width="3"/><path class="rr" d="M27.4 5.7A21 21 0 0 1 42.9 24.2l-8 .7A13 13 0 0 0 25.4 13.4Z"/>',
    filtro: '<ellipse cx="24" cy="10" rx="13" ry="4.6"/><ellipse class="tr" cx="24" cy="10" rx="4.4" ry="1.5"/><path d="M11 10v27c0 3 5.8 5.2 13 5.2S37 40 37 37V10"/><path class="tr" d="M11 18c0 2.7 5.8 4.8 13 4.8S37 20.7 37 18"/><path d="M16.5 31v7.5M21.5 32v8M26.5 32v8M31.5 31v7.5"/>',
    aceite: '<path d="M15 5h9v6h-9z"/><path d="M14 11h11l11 7.5V39a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V17z"/><path d="M28 18.5 32 21v7"/><path class="rr" d="M20 23c-3.3 4.4-4.7 6.6-4.7 8.7a4.7 4.7 0 0 0 9.4 0C24.7 29.6 23.3 27.4 20 23Z"/>',
    luz: '<path d="M19 23V9c0-3 2.2-5 5-5s5 2 5 5v14"/><path d="M13 23h22l2 6H11zM17 29h14v5H17zM20 34v9M28 34v9"/><path class="tr" d="M22 19v-7l2 2.5 2-2.5v7M12 9 8.5 7M36 9l3.5-2M11 16H7M37 16h4"/>',
    bateria: '<path d="M5 17a2 2 0 0 1 2-2h34a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zM11 15v-5h7v5M30 15v-5h7v5M10 29h6M32 29h6M35 26v6"/><path class="rr" d="m26 19-8 11h5l-2 8 8-11h-5z"/>',
    radiador: '<path d="M7 14a2 2 0 0 1 2-2h30a2 2 0 0 1 2 2v24a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2zM19 12V6h10v6M13 18v4M20 18v3M28 18v3M35 18v4M13 31v3M20 32v2M28 32v2M35 31v3"/><path class="tr" d="M12 27c3-3 5-3 8 0s5 3 8 0 5-3 8 0" stroke-width="2.6"/>',
    motor: '<path d="M12 7a2 2 0 0 1 2-2h20a2 2 0 0 1 2 2v15H12z"/><path class="tr" d="M12 10.5h24M12 15h24" stroke-width="2.4"/><path d="m20 22-3.5 11M28 22l3.5 11"/><circle cx="24" cy="36" r="7.5"/><circle cx="24" cy="36" r="2.8"/>',
    correa: '<circle cx="14" cy="15" r="6"/><circle cx="14" cy="15" r="1.5"/><circle cx="34" cy="31" r="8"/><circle cx="34" cy="31" r="2.5"/><path class="tr" d="M19.3 7.1 40.5 21.5A11.5 11.5 0 1 1 26.1 39.4L7.5 21.9A9.5 9.5 0 0 1 19.3 7.1Z" stroke-width="2.6"/>',
    embrague: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="12"/><circle cx="24" cy="24" r="3.5"/><path d="M24 5v7M24 36v7M5 24h7M36 24h7M10.6 10.6l4.9 4.9M32.5 32.5l4.9 4.9M10.6 37.4l4.9-4.9M32.5 15.5l4.9-4.9"/><path class="tr" d="M21.5 16.2h5M21.5 31.8h5M16.2 21.5v5M31.8 21.5v5" stroke-width="3"/>',
    suspension: '<path d="M15 5h18M24 5v6M20 33h8v7h-8z"/><circle cx="24" cy="43" r="2.5"/><path d="M14 11h20M14 33h20"/><path class="tr" d="m15 12.5 18 4.7-18 5.3 18 5.3-14 4.2" stroke-width="2.6"/>',
    combustible: '<path d="M8 43V9a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v34M5 43h26M13 10h10v9H13zM28 23h3a3 3 0 0 1 3 3v8a3.5 3.5 0 0 0 7 0V18l-7-7"/><path class="rr" d="M18 25c-2.7 3.6-3.9 5.4-3.9 7.2a3.9 3.9 0 0 0 7.8 0c0-1.8-1.2-3.6-3.9-7.2Z"/>',
    plumilla: '<path d="m4 38 6-25c9-3.5 19-3.5 28 0l6 25c-13-3.5-27-3.5-40 0Z"/><path d="m16 34 9-15M30 34l7-11"/><path class="tr" d="M12 27c1.5-6 5-10 10-12M28 24c1.3-3.5 3.2-6 6-7.5" stroke-width="2.4"/>',
    rueda: '<circle cx="24" cy="24" r="19.5"/><circle cx="24" cy="24" r="12.5"/><path d="M24 20.5v-9M27.3 22.9l8.6-2.8M26 26.9l5.3 7.3M22 26.9l-5.3 7.3M20.7 22.9l-8.6-2.8"/><circle class="rr" cx="24" cy="24" r="3.2"/>',
    carroceria: '<path d="M9 34H5v-8l6-2 6-9h14l8 9 4 2v8h-4M18 34h12"/><circle cx="13.5" cy="34.5" r="4.5"/><circle cx="34.5" cy="34.5" r="4.5"/><path class="tr" d="M16 24h17l-4.5-5.5H20z"/>',
    seguridad: '<path d="M24 6 44 40H4z"/><path d="m24 14.5 12.5 21h-25z"/><path class="tr" d="M24 21.5v6.5M24 32v.01" stroke-width="3"/>',
    herramienta: '<path d="M31.5 6a10 10 0 0 0-11 13L7 32.5a4.9 4.9 0 0 0 7 7L27.5 26a10 10 0 0 0 13-11l-6 5.5-5.5-1.5L27.5 13.5z"/><path class="tr" d="m30 32 9 9M35 27.5l3 3M33 41l-3-3" stroke-width="2.6"/>',
    escape: '<path d="M13 19h21a6 6 0 0 1 6 6v3a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6v-3a6 6 0 0 1 6-6ZM40 26.5h5M7 26.5H3M15 19v15M32 19v15"/><path class="tr" d="M18 14c0-3.5 3.5-3 3.5-7M27 14c0-3.5 3.5-3 3.5-7" stroke-width="2.4"/>',
    limpieza: '<path d="M10 7h15l6 3v4H19l-2 5h-5v-5H8V9zM21 14l4 6M11 19h8v4l6 6v11a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V29l4-6z"/><path class="rr" d="M15.5 27q-4 5-4 7a4 4 0 0 0 8 0q0-2-4-7Z"/><path class="tr" d="m35 9 6-3M35 13h8M35 17l6 3" stroke-width="2.6"/>',
    accesorio: '<circle cx="24" cy="24" r="19"/><circle cx="24" cy="24" r="14.5"/><path d="M18.5 23.5H9.7M29.5 23.5h8.8M24 29v9.5"/><circle class="rr" cx="24" cy="23.5" r="4.5"/>',
    todo: '<path d="M6 6h14v14H6zM28 6h14v14H28zM6 28h14v14H6z"/><path class="rr" d="M28 28h14v14H28z"/>',
    caja: '<path d="m24 5 18 9.5v19L24 43 6 33.5v-19zM6 14.5 24 24l18-9.5M24 24v19"/><path class="tr" d="m15 9.7 18 9.5v7" stroke-width="2.4"/>'
  };
  const REGLAS = [
    [/fren|pastilla|balata/i, 'freno'], [/filtr/i, 'filtro'], [/combust|inyecc|inyect/i, 'combustible'], [/lubric|aceite/i, 'aceite'],
    [/limpieza/i, 'limpieza'], [/limpiap|plumill|escobill/i, 'plumilla'], [/ilumin|ampoll|óptic|optic|luz|luces|foco/i, 'luz'], [/bater|eléctr|electr/i, 'bateria'],
    [/refrig|radiad|anticong/i, 'radiador'], [/correa|distrib/i, 'correa'], [/transmis|embrag/i, 'embrague'], [/suspens|direcc|amortig/i, 'suspension'],
    [/neum|rueda|llanta/i, 'rueda'], [/carroc|espejo/i, 'carroceria'], [/segur|señal|senal/i, 'seguridad'], [/herram/i, 'herramienta'],
    [/escape|emision/i, 'escape'], [/motor/i, 'motor'], [/accesor|mantenc/i, 'accesorio']
  ];
  const clave = nombre => { const s = String(nombre || ''); if (s === '*') return 'todo'; const m = REGLAS.find(([re]) => re.test(s)); return m ? m[1] : 'caja'; };
  const svg = (nombre, size) => '<svg class="ico-rep" viewBox="0 0 48 48" width="' + (size || 48) + '" height="' + (size || 48) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + (D[nombre] || D[clave(nombre)]) + '</svg>';
  // Fotos del catálogo incluidas en el sitio. Una foto subida desde el panel tiene prioridad.
  const fotos = new Set([
    'filter-oil', 'filter-air', 'oil-5w30', 'oil-15w40', 'pads', 'bulb', 'wipers', 'coolant',
    'jet-shampoo-alfombras-tapices-5l', 'jet-renovador-gomas-incoloro-5l', 'jet-renovador-gomas-negro-5l', 'jet-shampoo-automotriz',
    'jet-cera-liquida-5l', 'jet-lavado-en-seco-5l', 'jet-desengrasante-5l', 'jet-silicona-5l',
    'motorlife-shampoo-automotriz-2l', 'motorlife-tripack-limpieza',
    'motorlife-renovador-neumaticos-650cc', 'motorlife-silicona-spray-450cc'
  ]);
  const fotoLocal = id => fotos.has(id) ? (/^(jet|motorlife)-/.test(id) ? 'frente-' : 'foto-') + id + '.webp' : '';
  const api = { clave, svg, fotoLocal, nombres: Object.keys(D) };
  root.SMIconos = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
