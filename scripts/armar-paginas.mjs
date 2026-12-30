#!/usr/bin/env node
// SOLUCAR MÁS · Pone la misma cabecera, pie, carrito y ficha en todas las páginas públicas.
//   node scripts/armar-paginas.mjs              → actualiza las páginas
//   node scripts/armar-paginas.mjs --comprobar  → falla si alguna está desactualizada (GitHub Actions)
// Para cambiar el menú, el pie o la ficha: edita el archivo en parciales/ y ejecuta este script.
// En cada página, el contenido vive entre las marcas <!-- parcial:nombre --> y <!-- /parcial:nombre -->.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const leer = f => readFileSync(join(ROOT, f), 'utf8').replace(/\r\n?/g, '\n');
// buscador: id del campo de búsqueda de la cabecera · en: enlace del menú que corresponde a la página
export const PAGINAS = {
  'index.html': { buscador: 'siteSearch' },
  'tienda.html': { buscador: 'storeSearch', en: 'tienda' },
  'cuenta.html': {}, 'informacion-comercial.html': {},
  // Con cabecera simple (menos distracciones al pagar o revisar un pedido):
  'pago.html': {}, 'pago-resultado.html': {}, 'cotizacion-recibida.html': {}, 'seguimiento.html': {}
  // Las páginas repuestos*.html usan estas mismas piezas desde scripts/generar-paginas-seo.mjs
};

export function parcial(nombre, { buscador = 'siteSearch', en = '' } = {}) {
  return leer(`parciales/${nombre}.html`).trimEnd()
    .replaceAll('{{buscador}}', buscador)
    .replace(/\{\{en:([a-z]+)\}\}/g, (_, x) => x === en ? ' aria-current="page"' : '');
}

export function armar(html, opciones, archivo = '') {
  return html.replace(/<!-- parcial:([a-z-]+) -->[\s\S]*?<!-- \/parcial:\1 -->/g, (_, n) => {
    try { return `<!-- parcial:${n} -->\n${parcial(n, opciones)}\n<!-- /parcial:${n} -->`; }
    catch (e) { throw Error(`${archivo}: no existe parciales/${n}.html (${e.message})`); }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const comprobar = process.argv.includes('--comprobar'); let viejas = 0;
  for (const [f, o] of Object.entries(PAGINAS)) {
    const antes = leer(f), ahora = armar(antes, o, f);
    if (antes === ahora) continue;
    if (comprobar) { console.error('Desactualizada: ' + f + ' (ejecuta: node scripts/armar-paginas.mjs)'); viejas++; }
    else { writeFileSync(join(ROOT, f), ahora); console.log('Actualizada ' + f); }
  }
  if (viejas) process.exit(1);
  if (comprobar) console.log('Cabecera, pie, carrito y ficha al día en ' + Object.keys(PAGINAS).length + ' páginas.');
}
