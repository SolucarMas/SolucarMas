#!/usr/bin/env node
// SOLUCAR MÁS · Une las hojas de estilo de la portada y la tienda en un solo archivo por página (V3.0 fase 6).
// Motivo: index.html cargaba 11 CSS y tienda.html 9; cada uno es una petición que bloquea el primer pintado.
// El orden se conserva exactamente, así que la cascada (y el aspecto) es la misma que con archivos separados.
//
//   node scripts/unir-css.mjs              → regenera los archivos unidos
//   node scripts/unir-css.mjs --comprobar  → falla si los unidos no corresponden a los originales (lo usa GitHub Actions)
//
// IMPORTANTE: los archivos unidos son GENERADOS. Edita siempre los originales y vuelve a ejecutar este script.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// Orden exacto de cada página: ver scripts/unir-css.config.json (incluye los bloques <style> que estaban
// escritos dentro del HTML, ahora en css-extraido/, en la misma posición de la cascada).
export const BUNDLES = JSON.parse(readFileSync(join(ROOT, 'scripts/unir-css.config.json'), 'utf8'));
// La fuente de Google ya se enlaza en el <head> de estas páginas; el @import de styles.css la pedía dos veces y en cadena.
const FONT_IMPORT = /@import\s+url\(['"]?https:\/\/fonts\.googleapis\.com\/[^)]*\)\s*;?/g;

export function build(name) {
  const parts = [`/* ARCHIVO GENERADO por scripts/unir-css.mjs — NO EDITAR. Edita los originales y vuelve a ejecutar el script.\n   Contiene, en este orden: ${BUNDLES[name].join(', ')} */`];
  for (const f of BUNDLES[name]) {
    const p = join(ROOT, f);
    if (!existsSync(p)) throw new Error('Falta el archivo ' + f + ': súbelo a la raíz del repositorio (lo exige scripts/unir-css.config.json)');
    let css = readFileSync(p, 'utf8').replace(/\r\n?/g, '\n').replace(FONT_IMPORT, '');
    if (/@import/i.test(css)) throw new Error(f + ' contiene otro @import: revisar antes de unir');
    if (/@charset/i.test(css)) css = css.replace(/@charset[^;]*;/gi, '');
    parts.push(`/* ===== ${f} ===== */\n${css.trim()}`);
  }
  return parts.join('\n\n') + '\n';
}

const check = process.argv.includes('--comprobar');
let stale = 0;
for (const name of Object.keys(BUNDLES)) {
  const out = join(ROOT, name), css = build(name);
  if (check) {
    if (!existsSync(out) || readFileSync(out, 'utf8').replace(/\r\n?/g, '\n') !== css) { console.error('Desactualizado: ' + name + ' (ejecuta node scripts/unir-css.mjs)'); stale++; }
  } else { writeFileSync(out, css); console.log('Generado ' + name + ' (' + css.length + ' bytes)'); }
}
if (stale) process.exit(1);
