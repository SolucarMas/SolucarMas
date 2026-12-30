#!/usr/bin/env node
// SOLUCAR MÁS · Genera páginas estáticas indexables por sistema del vehículo (V3.0 fase 6, SEO).
//   node scripts/generar-paginas-seo.mjs              → escribe las páginas y actualiza sitemap.xml
//   node scripts/generar-paginas-seo.mjs --comprobar  → falla si están desactualizadas (GitHub Actions)
// Reglas de contenido: no se inventan precios, stock, marcas, plazos, garantías ni compatibilidades.
// Las páginas explican cómo encontrar o cotizar la pieza y muestran los productos reales del catálogo,
// que se piden al abrir la página (catalogo.js, setupSystemShelf): aquí nunca queda escrito un precio.
// La cabecera, el pie, el carrito y la ficha salen de parciales/ (los mismos de todo el sitio).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parcial } from './armar-paginas.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://solucarmas.cl/';
const iconos = createRequire(import.meta.url)('../iconos-repuestos.js');
const FECHA = '2026-12-30';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const PAGINAS = [
  { file: 'repuestos-frenos.html', titulo: 'Repuestos de frenos', h1: 'Repuestos de frenos para tu vehículo',
    desc: 'Pastillas, discos y otros repuestos de frenos: búscalos en el catálogo de Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Pastillas de freno', 'Discos de freno', 'Zapatas y tambores', 'Líquido de frenos'], iconos: ['freno'], buscar: 'pastillas', seguridad: true },
  { file: 'repuestos-filtros-y-mantencion.html', titulo: 'Filtros y mantención', h1: 'Filtros, aceite y repuestos de mantención',
    desc: 'Filtros de aceite, aire, combustible y cabina, aceites y refrigerantes: encuéntralos en Solucar Más o cotízalos con tu patente.',
    piezas: ['Filtro de aceite', 'Filtro de aire', 'Filtro de combustible', 'Filtro de cabina o polen', 'Aceite de motor', 'Refrigerante'], iconos: ['filtro', 'aceite', 'radiador'], buscar: 'filtro' },
  { file: 'repuestos-suspension-y-direccion.html', titulo: 'Suspensión y dirección', h1: 'Repuestos de suspensión y dirección',
    desc: 'Amortiguadores, rótulas, terminales y bieletas: búscalos en el catálogo de Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Amortiguadores', 'Rótulas', 'Terminales de dirección', 'Bieletas', 'Bandejas'], iconos: ['suspension'], buscar: 'amortiguador', seguridad: true },
  { file: 'repuestos-iluminacion.html', titulo: 'Iluminación', h1: 'Ampolletas, ópticos y repuestos de iluminación',
    desc: 'Ampolletas, ópticos y focos para tu vehículo: búscalos en Solucar Más o cotízalos con tu patente.',
    piezas: ['Ampolletas', 'Ópticos y focos', 'Neblineros', 'Intermitentes'], iconos: ['luz'], buscar: 'ampolleta' },
  { file: 'repuestos-sistema-electrico.html', titulo: 'Sistema eléctrico y baterías', h1: 'Baterías y repuestos del sistema eléctrico',
    desc: 'Baterías, alternadores, motores de arranque y sensores: búscalos en Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Baterías', 'Alternadores', 'Motores de arranque', 'Sensores'], iconos: ['bateria'], buscar: 'bateria' },
  { file: 'repuestos-motor.html', titulo: 'Repuestos de motor', h1: 'Correas, bujías y repuestos de motor',
    desc: 'Correas, bujías, bobinas y otros repuestos de motor: búscalos en Solucar Más o cotízalos con tu patente.',
    piezas: ['Correas de distribución y accesorios', 'Bujías', 'Bobinas', 'Empaquetaduras', 'Termostatos y bombas de agua'], iconos: ['correa', 'motor'], buscar: 'correa' },
  { file: 'repuestos-embrague-y-transmision.html', titulo: 'Embrague y transmisión', h1: 'Kits de embrague y repuestos de transmisión',
    desc: 'Kits de embrague, rodamientos y homocinéticas: búscalos en Solucar Más o cotízalos con la patente de tu vehículo.',
    piezas: ['Kits de embrague', 'Collarines y rodamientos', 'Homocinéticas'], iconos: ['embrague'], buscar: 'embrague' }
];

const TEMA = `<script>(function(){try{var t=localStorage.getItem('solucar-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;else if(matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.dataset.theme='dark'}catch(e){}})();</script>`;
const LUPA = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
const COMO = `<section class="sistema-como"><h2>Cómo asegurarte de que sea la pieza correcta</h2><ol>
<li><h3>Tu patente</h3><p>Con ella identificamos el vehículo. Marca, modelo y año son opcionales.</p></li>
<li><h3>El código de la pieza</h3><p>El código OEM o número de parte, si lo tienes, es la forma más segura de comparar.</p></li>
<li><h3>Una foto</h3><p>De la pieza original, si puedes enviarla por WhatsApp.</p></li></ol>
<p>Cada producto indica si tiene compatibilidad registrada para tu vehículo o si está por confirmar. Si tienes dudas, consúltanos antes de comprar por <a href="https://wa.me/56922524480" rel="noopener noreferrer" target="_blank">WhatsApp</a>, al <a href="tel:+56922524480">+56 9 2252 4480</a> o en <a href="mailto:contacto@solucarmas.cl">contacto@solucarmas.cl</a>. Revisa también las <a href="informacion-comercial.html">condiciones de compra, despachos y garantías</a>.</p></section>`;

function documento({ file, titulo, desc, ld, migas, cuerpo }) {
  const url = SITE + file, title = `${titulo} | Solucar Más, repuestos automotrices en Chile`;
  return `<!DOCTYPE html>
<html data-theme="light" lang="es"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<!-- GENERADO por scripts/generar-paginas-seo.mjs: edita el script, no este archivo. -->
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"/>
<meta name="theme-color" content="#00183c"/>
<link rel="canonical" href="${url}"/>
<link rel="icon" href="favicon.png"/><link rel="apple-touch-icon" href="apple-touch-icon.png"/>
<meta property="og:type" content="website"/><meta property="og:locale" content="es_CL"/><meta property="og:title" content="${esc(title)}"/><meta property="og:description" content="${esc(desc)}"/><meta property="og:url" content="${url}"/><meta property="og:image" content="${SITE}logo-claro.png"/>
${TEMA}
<link rel="preload" href="fuentes/barlow-condensed-700.woff2" as="font" type="font/woff2" crossorigin/><link rel="preload" href="fuentes/barlow-400.woff2" as="font" type="font/woff2" crossorigin/>
<link href="sitio.css?v=20261230" rel="stylesheet"/>
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<noscript><style>.grilla:empty{display:none}</style></noscript>
</head>
<body data-page="sistema">
${parcial('cabecera')}
<main id="main" class="sistema"><div class="caja">
<nav class="migas" aria-label="Ruta"><a href="index.html">Inicio</a>${migas}</nav>
${cuerpo}
</div></main>
${parcial('pie')}
${parcial('compra')}
<script src="supabase-config.js?v=solucar-system-theme-v11"></script><script src="sesion-privacidad.js?v=20261207"></script><script defer src="iconos-repuestos.js?v=20261230"></script><script defer src="solucar-v2.js?v=20261230"></script><script defer src="analitica-config.js?v=20261207"></script><script defer src="analitica.js?v=20261207"></script><script defer src="app.js?v=20261230"></script><script defer src="catalogo.js?v=20261230"></script><script defer src="whatsapp-flotante.js?v=20261230"></script><script defer src="solucar-ui.js?v=20261230"></script>
</body></html>
`;
}

const enlaceSistema = (p, actual) => `<a href="${p.file}"${p === actual ? ' aria-current="page"' : ''}>${iconos.svg(p.iconos[0], 34)}<span>${esc(p.titulo)}</span></a>`;

function pagina(p) {
  const url = SITE + p.file;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: SITE },
      { '@type': 'ListItem', position: 2, name: 'Repuestos por sistema', item: SITE + 'repuestos.html' },
      { '@type': 'ListItem', position: 3, name: p.titulo, item: url }] },
    { '@context': 'https://schema.org', '@type': 'WebPage', name: `${p.titulo} | Solucar Más`, url, inLanguage: 'es-CL', description: p.desc,
      isPartOf: { '@type': 'WebSite', name: 'Solucar Más', url: SITE } }
  ];
  return documento({ ...p, ld, migas: `<a href="repuestos.html">Repuestos por sistema</a><span aria-current="page">${esc(p.titulo)}</span>`, cuerpo: `<div class="sistema-cabeza"><div><h1>${esc(p.h1)}</h1>
<p>${esc(p.desc)}</p></div>
<nav class="sistema-piezas" aria-label="Buscar una pieza en el catálogo">${p.piezas.map(x => `<a href="tienda.html?q=${encodeURIComponent(x.toLowerCase())}">${LUPA}${esc(x)}</a>`).join('')}</nav></div>
<section class="sistema-productos" aria-labelledby="sistemaTitulo"><div class="vitrina-cabeza"><h2 id="sistemaTitulo">Productos disponibles</h2><p class="vitrina-cuenta" id="sistemaCuenta" aria-live="polite">Cargando productos…</p></div>
<div class="grilla" id="sistemaProductos" data-iconos="${p.iconos.join(' ')}" data-buscar="${esc(p.buscar)}" data-nombre="${esc(p.titulo)}" aria-busy="true"></div><noscript><div class="grilla-aviso"><p>Para ver los productos activa JavaScript, o pídenos el repuesto por <a href="https://wa.me/56922524480">WhatsApp</a> o a <a href="mailto:contacto@solucarmas.cl">contacto@solucarmas.cl</a>.</p></div></noscript>
<div class="vitrina-mas"><a class="button button-outline" id="sistemaMas" href="tienda.html?q=${encodeURIComponent(p.buscar)}">Ver en el catálogo</a></div></section>
${p.seguridad ? '<p class="aviso-seguridad" role="note">Estos repuestos afectan tu seguridad. Si notas ruidos, vibraciones o pérdida de eficacia, evita conducir y solicita una revisión mecánica profesional. La instalación debe hacerla una persona calificada.</p>\n' : ''}<section class="sistema-cotiza"><div><h2>¿No está el que necesitas?</h2><p>Envíanos tu patente y lo buscamos por ti. Confirmamos la pieza con nuestros proveedores antes de informarte disponibilidad y precio.</p></div><a class="button button-primary" href="index.html#cotizar">Cotizar con mi patente</a></section>
${COMO}
<nav class="sistema-otros" aria-label="Otros sistemas"><h2>Otros repuestos</h2><div class="sistema-lista">${PAGINAS.filter(x => x !== p).map(x => enlaceSistema(x)).join('')}</div></nav>` });
}

function indice() {
  const file = 'repuestos.html', titulo = 'Repuestos por sistema', h1 = 'Repuestos automotrices por sistema';
  const desc = 'Encuentra repuestos de frenos, mantención, suspensión, iluminación, sistema eléctrico, motor y embrague en Solucar Más, o cotízalos con tu patente.';
  const ld = { '@context': 'https://schema.org', '@type': 'CollectionPage', name: `${titulo} | Solucar Más`, url: SITE + file, inLanguage: 'es-CL', description: desc,
    hasPart: PAGINAS.map(p => ({ '@type': 'WebPage', name: p.titulo, url: SITE + p.file })) };
  return documento({ file, titulo, desc, ld, migas: '<span aria-current="page">Repuestos por sistema</span>', cuerpo: `<div class="sistema-cabeza"><div><h1>${esc(h1)}</h1>
<p>${esc(desc)}</p></div></div>
<ul class="sistema-indice">${PAGINAS.map(p => `<li>${iconos.svg(p.iconos[0], 56)}<h2><a href="${p.file}">${esc(p.titulo)}</a></h2><p>${esc(p.piezas.slice(0, 4).join(', '))}.</p></li>`).join('')}</ul>
<div class="vitrina-mas"><a class="button button-primary" href="tienda.html">Ver todo el catálogo</a></div>
<section class="sistema-cotiza"><div><h2>¿No sabes cómo se llama la pieza?</h2><p>Cuéntanos qué le pasa al vehículo y te orientamos, o envíanos la patente y lo cotizamos.</p></div><div class="sm2-actions"><a class="button button-primary" href="index.html#cotizar">Cotizar con mi patente</a><a class="button button-outline" href="index.html#asistente">Ayuda para elegir</a></div></section>
${COMO}` });
}

function sitemap() {
  const base = [['', FECHA], ['tienda.html', FECHA], ['informacion-comercial.html', FECHA], ['repuestos.html', FECHA], ...PAGINAS.map(p => [p.file, FECHA])];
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
