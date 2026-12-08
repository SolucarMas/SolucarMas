#!/usr/bin/env node
// SOLUCAR MÁS · Genera páginas estáticas indexables por sistema del vehículo (V3.0 fase 6, SEO).
//   node scripts/generar-paginas-seo.mjs              → escribe las páginas y actualiza sitemap.xml
//   node scripts/generar-paginas-seo.mjs --comprobar  → falla si están desactualizadas (GitHub Actions)
// Reglas de contenido: no se inventan precios, stock, marcas, plazos, garantías ni compatibilidades.
// Las páginas solo explican cómo encontrar o cotizar la pieza y enlazan a la búsqueda real de la tienda.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://solucarmas.cl/';
const FECHA = '2026-12-08';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const PAGINAS = [
  { file: 'repuestos-frenos.html', titulo: 'Repuestos de frenos', h1: 'Repuestos de frenos para tu vehículo',
    desc: 'Pastillas, discos y otros repuestos de frenos: búscalos en el catálogo de Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Pastillas de freno', 'Discos de freno', 'Zapatas y tambores', 'Líquido de frenos'], buscar: 'pastillas', seguridad: true },
  { file: 'repuestos-filtros-y-mantencion.html', titulo: 'Filtros y mantención', h1: 'Filtros, aceite y repuestos de mantención',
    desc: 'Filtros de aceite, aire, combustible y cabina, aceites y refrigerantes: encuéntralos en Solucar Más o cotízalos con tu patente.',
    piezas: ['Filtro de aceite', 'Filtro de aire', 'Filtro de combustible', 'Filtro de cabina o polen', 'Aceite de motor', 'Refrigerante'], buscar: 'filtro' },
  { file: 'repuestos-suspension-y-direccion.html', titulo: 'Suspensión y dirección', h1: 'Repuestos de suspensión y dirección',
    desc: 'Amortiguadores, rótulas, terminales y bieletas: búscalos en el catálogo de Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Amortiguadores', 'Rótulas', 'Terminales de dirección', 'Bieletas', 'Bandejas'], buscar: 'amortiguador', seguridad: true },
  { file: 'repuestos-iluminacion.html', titulo: 'Iluminación', h1: 'Ampolletas, ópticos y repuestos de iluminación',
    desc: 'Ampolletas, ópticos y focos para tu vehículo: búscalos en Solucar Más o cotízalos con tu patente.',
    piezas: ['Ampolletas', 'Ópticos y focos', 'Neblineros', 'Intermitentes'], buscar: 'ampolleta' },
  { file: 'repuestos-sistema-electrico.html', titulo: 'Sistema eléctrico y baterías', h1: 'Baterías y repuestos del sistema eléctrico',
    desc: 'Baterías, alternadores, motores de arranque y sensores: búscalos en Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Baterías', 'Alternadores', 'Motores de arranque', 'Sensores'], buscar: 'bateria' },
  { file: 'repuestos-motor.html', titulo: 'Repuestos de motor', h1: 'Correas, bujías y repuestos de motor',
    desc: 'Correas, bujías, bobinas y otros repuestos de motor: búscalos en Solucar Más o cotízalos con tu patente.',
    piezas: ['Correas de distribución y accesorios', 'Bujías', 'Bobinas', 'Empaquetaduras', 'Termostatos y bombas de agua'], buscar: 'correa' },
  { file: 'repuestos-embrague-y-transmision.html', titulo: 'Embrague y transmisión', h1: 'Kits de embrague y repuestos de transmisión',
    desc: 'Kits de embrague, rodamientos y homocinéticas: búscalos en Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Kits de embrague', 'Collarines y rodamientos', 'Homocinéticas'], buscar: 'embrague' }
];

function pagina(p) {
  const url = SITE + p.file;
  const title = `${p.titulo} | Solucar Más · Repuestos automotrices en Chile`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Repuestos por sistema', item: SITE + 'repuestos.html' },
      { '@type': 'ListItem', position: 3, name: p.titulo, item: url }] },
    { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url, inLanguage: 'es-CL', description: p.desc,
      isPartOf: { '@type': 'WebSite', name: 'Solucar Más', url: SITE } }
  ];
  const otras = PAGINAS.filter(x => x !== p).map(x => `<li><a href="${x.file}">${esc(x.titulo)}</a></li>`).join('');
  return `<!doctype html>
<html lang="es" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<!-- GENERADO por scripts/generar-paginas-seo.mjs: edita el script, no este archivo. -->
<title>${esc(title)}</title>
<meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="favicon.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_CL">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}logo-claro.png">
<script>(function(){try{var t=localStorage.getItem('solucar-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;else if(matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.dataset.theme='dark'}catch(e){}})();</script>
<!-- Mismo archivo que la tienda: queda en caché y mantiene la identidad visual. -->
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&amp;family=Manrope:wght@400;500;600;700;800&amp;display=swap">
<link rel="stylesheet" href="estilos-tienda.css?v=20261208">
<link rel="stylesheet" href="paginas-seo.css?v=20261208">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body data-page="seo">
<a class="sm-seo-skip" href="#contenido">Saltar al contenido</a>
<header class="sm-seo-head">
<a href="index.html" aria-label="Inicio Solucar Más"><img class="sm-seo-logo light" src="logo-claro.png" alt="Solucar Más" width="132" height="80"><img class="sm-seo-logo dark" src="logo-oscuro.png" alt="" width="132" height="80"></a>
<nav aria-label="Principal"><a href="index.html">Inicio</a><a href="tienda.html">Tienda</a><a class="sm-seo-cta" href="index.html#cotizar">Cotizar</a></nav>
</header>
<main id="contenido" class="sm-seo-shell">
<nav class="sm-seo-crumbs" aria-label="Ruta"><a href="index.html">Inicio</a> › <a href="repuestos.html">Repuestos por sistema</a> › <span aria-current="page">${esc(p.titulo)}</span></nav>
<h1>${esc(p.h1)}</h1>
<p class="sm-seo-lead">${esc(p.desc)}</p>
<div class="sm-seo-actions">
<a class="button button-primary" href="index.html#heroPlateForm">Encontrar mi repuesto con mi patente</a>
<a class="button button-outline" href="tienda.html?q=${encodeURIComponent(p.buscar)}">Ver en el catálogo</a>
</div>
${p.seguridad ? '<p class="sm-seo-note" role="note"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/></svg><span>Estos repuestos afectan tu seguridad. Si notas ruidos, vibraciones o pérdida de eficacia, evita conducir y solicita una revisión mecánica profesional. La instalación debe hacerla una persona calificada.</span></p>' : ''}
<section class="sm-seo-card"><h2>Qué puedes buscar o cotizar</h2><ul>${p.piezas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
<p>Lo que está publicado en la tienda muestra su precio y, cuando lo tenemos registrado, su compatibilidad. Si no lo encuentras, te lo cotizamos: confirmamos la pieza con nuestros proveedores antes de informarte disponibilidad y precio.</p></section>
<section class="sm-seo-card"><h2>Cómo asegurarte de que sea la pieza correcta</h2><ol>
<li><strong>Tu patente.</strong> Con ella identificamos el vehículo; marca, modelo y año son opcionales.</li>
<li><strong>El código de la pieza</strong> (OEM o número de parte), si lo tienes: es la forma más segura de comparar.</li>
<li><strong>Una foto</strong> de la pieza original, si puedes enviarla por WhatsApp.</li></ol>
<p>En la tienda, cada producto indica si su compatibilidad está verificada, es parcial o es desconocida. Si tienes dudas, consúltanos antes de comprar.</p></section>
<section class="sm-seo-card"><h2>Atención directa</h2><p>Escríbenos por <a href="https://wa.me/56922524480" rel="noopener noreferrer" target="_blank">WhatsApp</a>, llama al <a href="tel:+56922524480">+56 9 2252 4480</a> o escribe a <a href="mailto:contacto@solucarmas.cl">contacto@solucarmas.cl</a>. Condiciones de compra, despachos y garantías: <a href="informacion-comercial.html">información comercial</a>.</p></section>
<nav class="sm-seo-card" aria-label="Otros sistemas"><h2>Otros repuestos</h2><ul class="sm-seo-links">${otras}</ul></nav>
</main>
<footer class="sm-seo-footer"><p><img src="logo-oscuro.png" alt="" width="99" height="60" loading="lazy">Solucar Más · Soluciones automotrices</p><p><a href="repuestos.html">Repuestos por sistema</a><a href="informacion-comercial.html">Condiciones de compra y privacidad</a><a href="index.html#contacto">Contacto</a></p></footer>
</body>
</html>
`;
}

function indice() {
  const items = PAGINAS.map(p => `<li class="sm-seo-card"><h2><a href="${p.file}">${esc(p.titulo)}</a></h2><p>${esc(p.desc)}</p></li>`).join('\n');
  const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Repuestos por sistema | Solucar Más', url: SITE + 'repuestos.html', inLanguage: 'es-CL',
    hasPart: PAGINAS.map(p => ({ '@type': 'WebPage', name: p.titulo, url: SITE + p.file })) };
  return pagina({ file: 'repuestos.html', titulo: 'Repuestos por sistema', h1: 'Repuestos automotrices por sistema',
    desc: 'Encuentra repuestos de frenos, mantención, suspensión, iluminación, sistema eléctrico, motor y embrague en Solucar Más, o cotízalos con tu patente.',
    piezas: [], buscar: '' })
    .replace(/<section class="sm-seo-card"><h2>Qué puedes buscar[\s\S]*?<\/section>\n/, `<ul class="sm-seo-index">\n${items}\n</ul>\n`)
    .replace(/<nav class="sm-seo-crumbs"[\s\S]*?<\/nav>/, '<nav class="sm-seo-crumbs" aria-label="Ruta"><a href="index.html">Inicio</a> › <span aria-current="page">Repuestos por sistema</span></nav>')
    .replace(/<nav class="sm-seo-card" aria-label="Otros sistemas">[\s\S]*?<\/nav>\n/, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(ld)}</script>`)
    .replace('href="tienda.html?q="', 'href="tienda.html"');
}

function sitemap() {
  const base = [['', '2026-12-07'], ['tienda.html', '2026-12-07'], ['informacion-comercial.html', '2026-12-06'], ['repuestos.html', FECHA], ...PAGINAS.map(p => [p.file, FECHA])];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${base.map(([u, d]) => `  <url><loc>${SITE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`;
}

const salidas = { 'repuestos.html': indice(), 'sitemap.xml': sitemap() };
for (const p of PAGINAS) salidas[p.file] = pagina(p);
const check = process.argv.includes('--comprobar'); let stale = 0;
for (const [f, txt] of Object.entries(salidas)) {
  const out = join(ROOT, f);
  if (check) { if (!existsSync(out) || readFileSync(out, 'utf8').replace(/\r\n?/g, '\n') !== txt) { console.error('Desactualizado: ' + f); stale++; } }
  else { writeFileSync(out, txt); console.log('Generado ' + f); }
}
if (stale) process.exit(1);
