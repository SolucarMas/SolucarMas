// V3.0 fase 6 · SEO estático, analítica sin datos personales y accesibilidad de todas las páginas públicas.
// Requiere el sitio en 127.0.0.1:8765, playwright-core y axe-core. Sin red real.
const { chromium } = require('playwright-core');
const fs = require('fs');
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = 'http://127.0.0.1:8765';
let FAILS = 0; const results = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const SEO = ['repuestos.html', 'repuestos-frenos.html', 'repuestos-filtros-y-mantencion.html', 'repuestos-suspension-y-direccion.html', 'repuestos-iluminacion.html', 'repuestos-sistema-electrico.html', 'repuestos-motor.html', 'repuestos-embrague-y-transmision.html'];
const PUBLIC = ['index.html', 'tienda.html', 'informacion-comercial.html', 'pago.html', 'cuenta.html', 'seguimiento.html', 'pago-resultado.html', 'cotizacion-recibida.html', ...SEO];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function ctxWith(b, opts = {}, onExternal) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (onExternal) { const h = onExternal(r, u); if (h) return h; }
    if (u.includes('sm_categories_public_v2')) return r.fulfill({ json: ['Frenos'] });
    if (u.includes('sm_catalog_fitment_v3')) return r.fulfill({ json: { items: [], total: 0 } });
    return r.abort();
  });
  return ctx;
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  /* 1. Páginas SEO: metadatos, datos estructurados y sitemap */
  const sitemap = await (await fetch(base + '/sitemap.xml')).text();
  {
    const ctx = await ctxWith(b); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const titles = new Set(), descs = new Set();
    for (const f of SEO) {
      await p.goto(base + '/' + f);
      const info = await p.evaluate(() => ({
        title: document.title, desc: document.querySelector('meta[name=description]')?.content || '',
        canon: document.querySelector('link[rel=canonical]')?.href || '', h1: document.querySelectorAll('h1').length,
        ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => { try { return JSON.parse(s.textContent)['@type'] || 'arreglo'; } catch { return 'INVÁLIDO'; } }),
        lang: document.documentElement.lang
      }));
      titles.add(info.title); descs.add(info.desc);
      check(`1 ${f}: título, descripción, canonical, un H1 y JSON-LD válido`, info.title.length > 20 && info.desc.length > 50 && info.desc.length <= 170 && info.canon === 'https://solucarmas.cl/' + f && info.h1 === 1 && info.ld.length && !info.ld.includes('INVÁLIDO') && info.lang === 'es', JSON.stringify(info).slice(0, 200));
      check(`1 ${f} está en sitemap.xml`, sitemap.includes('https://solucarmas.cl/' + f));
      const txt = await p.textContent('main');
      check(`1 ${f}: sin precios, plazos ni garantías inventadas`, !/\$\s?\d|despacho gratis|en 24 horas|garantía de \d|stock garantizado|original(es)? certificad/i.test(txt));
    }
    check('1 títulos y descripciones no se repiten', titles.size === SEO.length && descs.size === SEO.length);
    check('1 las páginas privadas no están en el sitemap', !/cuenta|pago|administracion|gestion|seguimiento/.test(sitemap));
    await p.goto(base + '/index.html');
    check('1 la portada enlaza a «Repuestos por sistema»', await p.locator('footer a[href="repuestos.html"]').count() === 1);
    check('1 sin errores de JavaScript', errs.length === 0, errs.join(' | '));
    await ctx.close();
  }

  /* 2. Analítica: apagada por defecto; encendida solo cuenta eventos sin datos personales */
  {
    const ext = [];
    const ctx = await ctxWith(b, {}, (r, u) => { ext.push(u); return null; });
    const p = await ctx.newPage(); await p.goto(base + '/index.html'); await sleep(500);
    check('2 por defecto no se carga ningún servicio de analítica', !ext.some(u => /umami|analytics|gtag|googletagmanager|plausible|goatcounter/.test(u)), ext.filter(u => !/fonts|jsdelivr|supabase|dpa|gob/.test(u)).join(' '));
    await ctx.close();
  }
  {
    const sent = []; let loaded = 0;
    const ctx = await ctxWith(b, {}, (r, u) => {
      if (u === 'https://cloud.umami.is/script.js') { loaded++; return r.fulfill({ contentType: 'application/javascript', body: 'window.umami={track:(n,d)=>window.__umami.push([n,d])};' }); }
      if (u.endsWith('/analitica-config.js')) return null;
      return null;
    });
    await ctx.route(base + '/analitica-config.js*', r => r.fulfill({ contentType: 'application/javascript', body: "window.SOLUCAR_ANALITICA={activa:true,src:'https://cloud.umami.is/script.js',websiteId:'00000000-0000-4000-8000-000000000000'};" }));
    const p = await ctx.newPage(); await p.addInitScript(() => { window.__umami = []; });
    await p.goto(base + '/index.html'); await sleep(600);
    check('2 con la configuración activa se carga el script una vez', loaded === 1);
    const tag = await p.evaluate(() => { const s = document.querySelector('script[src="https://cloud.umami.is/script.js"]'); return s && { dnt: s.dataset.doNotTrack, search: s.dataset.excludeSearch }; });
    check('2 respeta «no rastrear» y no registra búsquedas de la URL', tag && tag.dnt === 'true' && tag.search === 'true', JSON.stringify(tag));
    await p.evaluate(() => window.SM.track('quote_start', { source: 'hero', patente: 'BBBB12', email: 'a@b.cl', q: 'pastillas', n: 3 }));
    await sleep(200);
    const ev = await p.evaluate(() => window.__umami);
    check('2 el evento llega sin patente, correo ni búsqueda', ev.some(([n, d]) => n === 'quote_start' && d.source === 'hero' && !('patente' in d) && !('email' in d) && !('q' in d)), JSON.stringify(ev));
    await ctx.close();
    const ctx2 = await ctxWith(b, {}, (r, u) => { if (u.includes('umami')) { loaded++; } return null; });
    await ctx2.route(base + '/analitica-config.js*', r => r.fulfill({ contentType: 'application/javascript', body: "window.SOLUCAR_ANALITICA={activa:true,src:'https://cloud.umami.is/script.js',websiteId:'00000000-0000-4000-8000-000000000000'};" }));
    const p2 = await ctx2.newPage(); await p2.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true }));
    const before = loaded; await p2.goto(base + '/index.html'); await sleep(400);
    check('2 con «Global Privacy Control» del navegador no se carga', loaded === before);
    await ctx2.close();
  }

  /* 3. Accesibilidad (axe-core, WCAG 2.2 A/AA) y anchos en todas las páginas públicas */
  for (const theme of ['light', 'dark']) {
    const ctx = await ctxWith(b);
    await ctx.addInitScript(t => localStorage.setItem('solucar-theme', t), theme);
    const p = await ctx.newPage();
    for (const f of PUBLIC) {
      await p.goto(base + '/' + f); await sleep(500);
      await p.evaluate(() => document.querySelectorAll('.sm3-reveal').forEach(e => e.classList.add('is-visible'))); await sleep(500);
      await p.addScriptTag({ content: axeSrc });
      const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] })).violations.map(x => x.id + '×' + x.nodes.length + ' ' + x.nodes.slice(0, 2).map(n => n.target.join(' ')).join(', ')));
      check(`3 ${f} (${theme}) sin violaciones WCAG A/AA detectables`, v.length === 0, v.join(' | '));
    }
    await ctx.close();
  }
  for (const w of [320, 768, 1920]) {
    const ctx = await ctxWith(b, { viewport: { width: w, height: 800 } }); const p = await ctx.newPage();
    for (const f of SEO.slice(0, 2)) { await p.goto(base + '/' + f); const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); check(`3 ${f} a ${w}px sin desplazamiento horizontal`, ov <= 0, 'exceso=' + ov); }
    await ctx.close();
  }

  await b.close();
  console.log(results.join('\n')); console.log(`\n${results.length - FAILS}/${results.length} pruebas OK`); process.exit(FAILS ? 1 : 0);
})();
