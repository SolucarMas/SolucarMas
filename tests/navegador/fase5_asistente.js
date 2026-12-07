// V3.0 fase 5 · Asistente por reglas en la portada (sin red: categorías simuladas).
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
let FAILS = 0; const results = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const external = [];
  await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(base)) return r.continue(); if (u.includes('sm_categories_public_v2')) return r.fulfill({ json: ['Frenos', 'Filtros'] }); external.push(u); return r.abort(); });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  const tracked = []; await p.exposeFunction('__trk', d => tracked.push(d));
  await p.addInitScript(() => document.addEventListener('sm:track', e => window.__trk(e.detail)));
  await p.goto(base + '/index.html#asistente'); await p.waitForTimeout(700);
  const A = '#assistantApp';
  await p.click(A + ' >> text=Continuar sin vehículo');
  external.length = 0; // solo cuenta lo que ocurre al usar el asistente
  await p.fill('#asFree', 'Mi auto hace ruido al frenar, código 04465-0D090'); await p.click(A + ' >> text=Orientarme');
  let t = await p.textContent(A);
  check('detecta el código y ofrece buscarlo', /Detectamos un código de pieza: 04465-0D090/.test(t) && (await p.getAttribute(A + ' a[href^="tienda.html?q="]', 'href')) === 'tienda.html?q=04465-0D090');
  check('sugiere Frenos como orientación, no diagnóstico', /no es un diagnóstico/.test(t) && await p.isVisible(A + ' .sm3-as-result >> text=Frenos'));
  check('muestra advertencia de seguridad', await p.isVisible(A + ' .sm3-as-result .sm2-safety'));
  await p.click(A + ' .sm3-as-result >> text=Frenos');
  check('pasa al paso 3 con el código precargado', /Paso 3 de 4/.test(await p.textContent(A)) && (await p.inputValue('#asCode')) === '04465-0D090');
  await p.click(A + ' >> text=Ver resultado'); t = await p.textContent(A);
  check('resumen incluye sistema, descripción y código', /Sistema: Frenos/.test(t) && /Descripción: Mi auto hace ruido al frenar/.test(t) && /Código: 04465-0D090/.test(t));
  check('categorías reales relacionadas', await p.isVisible(A + ' a[href*="categoria=Frenos"]'));
  const wa = await p.getAttribute(A + ' a[data-wa-source=asistente]', 'href');
  check('WhatsApp lleva el resumen', /wa\.me\/56922524480/.test(wa) && decodeURIComponent(wa).includes('04465-0D090'));
  await p.click(A + ' >> text=Pasar a cotización'); await p.waitForTimeout(500);
  check('«Pasar a cotización» precarga la descripción', /Solicitud desde el asistente\. .*Sistema: Frenos/.test(await p.inputValue('#quoteDescription')));
  check('la analítica nunca recibe el texto escrito', !JSON.stringify(tracked).includes('ruido') && tracked.some(x => x.event === 'assistant_free_text'), JSON.stringify(tracked.filter(x => /assistant/.test(x.event))));
  check('no se contacta ningún servicio externo (sin IA externa)', external.length === 0, external.join(' '));
  // Texto sin relación
  await p.click(A + ' >> text=Empezar de nuevo'); await p.click(A + ' >> text=Continuar sin vehículo');
  await p.fill('#asFree', 'hola'); await p.press('#asFree', 'Enter');
  check('texto sin relación: lo dice y no adivina', /No pudimos asociarlo a un sistema/.test(await p.textContent(A)));
  check('sin errores de JavaScript', errs.length === 0, errs.join(' | '));
  await b.close();
  console.log(results.join('\n')); console.log(`\n${results.length - FAILS}/${results.length} pruebas OK`); process.exit(FAILS ? 1 : 0);
})();
