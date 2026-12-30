// V3.0 fase 2 · Portada con patente, filtro «mi vehículo», estados de compatibilidad, búsqueda tolerante
// a errores, movimiento reducido y anchos de pantalla. Supabase y AutoRiesgo SIMULADOS (sin red real).
// Ejecutar: python3 -m http.server 8765 (en la carpeta del sitio) y luego node fase2_portada.js
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
let FAILS = 0; const results = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const SUPA_MOCK = `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>{const s={select:()=>s,eq:()=>s,in:()=>s,order:()=>s,limit:()=>s,range:()=>s,maybeSingle:()=>s,then:(a,b)=>Promise.resolve({data:[],error:null}).then(a,b)};return s},rpc:async()=>({data:[],error:null})})};`;
const item = (id, name, extra = {}) => ({ id, name, category: 'Baterías', price_clp: 59900, details: 'x', image_path: null, quote_only: false, active: true, ...extra });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// plateMode: 'found' | 'notfound' | 'down' | 'error'
async function newCtx(b, { plateMode = 'found', catalog, viewport = { width: 1280, height: 900 }, reducedMotion = 'no-preference' } = {}) {
  const ctx = await b.newContext({ viewport, reducedMotion });
  const log = { plate: [], catalog: [] };
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (u.includes('cdn.jsdelivr.net')) return r.fulfill({ body: SUPA_MOCK, contentType: 'application/javascript' });
    if (u.includes('/functions/v1/vehiculo-patente')) {
      log.plate.push(JSON.parse(r.request().postData() || '{}'));
      if (plateMode === 'found') return r.fulfill({ json: { ok: true, vehiculo: { marca: 'Toyota', modelo: 'Yaris', anio: '2019', motor: '1.5' }, fuente: 'AutoRiesgo' } });
      if (plateMode === 'notfound') return r.fulfill({ status: 404, json: { ok: false, error: 'No encontramos datos técnicos para esta patente.' } });
      if (plateMode === 'down') return r.fulfill({ status: 404, json: {} }); // función no desplegada
      return r.abort();
    }
    if (u.includes('sm_categories_public_v2')) return r.fulfill({ json: ['Baterías'] });
    if (u.includes('sm_catalog_fitment_v3')) {
      const body = JSON.parse(r.request().postData() || '{}'); log.catalog.push(body);
      const items = catalog ? catalog(body) : [];
      return r.fulfill({ json: { items, total: items.length } });
    }
    return r.abort();
  });
  return { ctx, log };
}

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const errors = [];

  /* 1. Portada: textos y patente como protagonista */
  {
    const { ctx, log } = await newCtx(b);
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push('index: ' + e.message));
    await p.goto(base + '/index.html');
    check('1 H1 «El repuesto que necesitas, sin complicaciones.»', /El repuesto que necesitas,\s*sin complicaciones\./.test(await p.textContent('h1')));
    check('1 botón principal «Encontrar mi repuesto»', (await p.textContent('#heroPlateForm button[type=submit]')).trim() === 'Encontrar mi repuesto');
    // Rediseño 2026-12-30: el buscador dejó de ser un segundo formulario de la portada y vive en la cabecera, siempre visible.
    check('1 un solo formulario en la portada (la patente) y el buscador siempre en la cabecera', await p.evaluate(() => document.querySelectorAll('.hero form').length === 1 && !!document.querySelector('.cab #siteSearch') && getComputedStyle(document.querySelector('.cab')).position === 'sticky'));
    // Patente inválida: no consulta y marca el campo
    await p.fill('#heroPlate', 'ab1'); await p.click('#heroPlateForm button[type=submit]'); await sleep(200);
    check('1 patente inválida no consulta y marca aria-invalid', log.plate.length === 0 && (await p.getAttribute('#heroPlate', 'aria-invalid')) === 'true');
    // Patente encontrada
    await p.fill('#heroPlate', 'bb-bb 12'); check('1 normaliza la patente al escribir', (await p.inputValue('#heroPlate')) === 'BBBB12');
    await p.click('#heroPlateForm button[type=submit]'); await p.waitForSelector('#heroPlateResult .sm3-result-actions');
    const txt = await p.textContent('#heroPlateResult');
    check('1 vehículo identificado se muestra', /Toyota Yaris/.test(txt) && /BBBB·?12/.test(txt), txt.slice(0, 120));
    check('1 aclara que los datos no confirman compatibilidad', /no confirman por sí solos la compatibilidad/.test(txt));
    check('1 ofrece «Ver repuestos para mi vehículo» → tienda.html?vehiculo=1', (await p.getAttribute('#heroPlateResult a.button', 'href')) === 'tienda.html?vehiculo=1');
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('solucar-vehiculo-v1') || 'null'));
    check('1 vehículo guardado (marca, modelo, año, motor)', saved && saved.brand === 'Toyota' && saved.model === 'Yaris' && String(saved.year) === '2019' && saved.engine === '1.5', JSON.stringify(saved));
    check('1 resultado anunciado a lectores de pantalla (role=status, sin aria-busy)', (await p.getAttribute('#heroPlateResult', 'role')) === 'status' && (await p.getAttribute('#heroPlateResult', 'aria-busy')) === null);
    // Cotizar con mi patente → formulario precargado
    await p.click('#heroPlateResult >> text=Cotizar con mi patente'); await sleep(600);
    check('1 «Cotizar con mi patente» precarga el formulario', (await p.inputValue('#quotePlate')) === 'BBBB12' && /#cotizar$/.test(p.url()));
    // Al recargar, se recuerda el vehículo
    await p.reload(); await sleep(300);
    check('1 al volver, la portada recuerda el vehículo', /Toyota Yaris/.test(await p.textContent('#heroPlateResult')) && !(await p.isHidden('#heroPlateResult')));
    await ctx.close();
  }

  /* 2. Patente sin datos y servicio caído: igual se puede cotizar, y se conservan datos manuales previos */
  for (const mode of ['notfound', 'down', 'error']) {
    const { ctx } = await newCtx(b, { plateMode: mode });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push('index ' + mode + ': ' + e.message));
    await p.goto(base + '/index.html');
    await p.evaluate(() => localStorage.setItem('solucar-vehiculo-v1', JSON.stringify({ plate: 'CCCC34', brand: 'Kia', model: 'Rio', year: 2017, engine: '' })));
    await p.fill('#heroPlate', 'CCCC34'); await p.click('#heroPlateForm button[type=submit]'); await p.waitForSelector('#heroPlateResult .sm3-result-actions');
    const t = await p.textContent('#heroPlateResult');
    const expect = mode === 'notfound' ? /No encontramos datos técnicos/ : /No pudimos identificar el vehículo/;
    check('2 ' + mode + ': mensaje honesto y opción de cotizar', expect.test(t) && /Con la patente igual podemos cotizar/.test(t) && /Cotizar con mi patente/.test(t), t.slice(0, 140));
    const v = await p.evaluate(() => JSON.parse(localStorage.getItem('solucar-vehiculo-v1')));
    check('2 ' + mode + ': conserva marca/modelo que el cliente ya había indicado', v.brand === 'Kia' && v.model === 'Rio', JSON.stringify(v));
    // Otra patente sin datos: no hereda el vehículo anterior
    await p.click('#heroPlateResult >> text=Usar otra patente'); await p.fill('#heroPlate', 'DDDD56'); await p.click('#heroPlateForm button[type=submit]'); await sleep(400);
    const v2 = await p.evaluate(() => JSON.parse(localStorage.getItem('solucar-vehiculo-v1')));
    check('2 ' + mode + ': una patente nueva no hereda la marca de otra', v2.plate === 'DDDD56' && !v2.brand && /Indicar marca y modelo/.test(await p.textContent('#heroPlateResult')), JSON.stringify(v2));
    await ctx.close();
  }

  /* 3. Tienda con ?vehiculo=1 y estados de compatibilidad */
  {
    let conFicha = true; // con false, el servidor no tiene ficha registrada para ese vehículo
    const catalog = body => body.p_brand
      ? !conFicha ? [] : [item('bat-45', 'Batería 45Ah'), item('bat-60', 'Batería 60Ah', { fit_status: 'incompatible' })]
      : [item('bat-45', 'Batería 45Ah')];
    const { ctx, log } = await newCtx(b, { catalog });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push('tienda: ' + e.message));
    await p.goto(base + '/index.html');
    await p.evaluate(() => localStorage.setItem('solucar-vehiculo-v1', JSON.stringify({ plate: 'BBBB12', brand: 'Toyota', model: 'Yaris', year: 2019, engine: '1.5' })));
    await p.goto(base + '/tienda.html?vehiculo=1'); await sleep(900);
    const last = log.catalog[log.catalog.length - 1] || {};
    check('3 ?vehiculo=1 activa «solo mi vehículo» y filtra en el servidor', (await p.isChecked('#fitOnly')) && last.p_brand === 'Toyota' && last.p_model === 'Yaris' && last.p_year === 2019 && last.p_engine === '1.5', JSON.stringify(last));
    const badges = await p.$$eval('.product-card, article', els => els.map(e => e.textContent));
    const all = badges.join(' | ');
    check('3 estado «verificada»: marca, modelo, año y motor', /Compatible según ficha: Toyota Yaris 2019 motor 1\.5/.test(all));
    check('3 estado «incompatible» solo cuando el servidor lo indica', /No compatible con Toyota Yaris/.test(all) && (all.match(/No compatible/g) || []).length === 1);
    // Parcial: sin motor
    await p.evaluate(() => localStorage.setItem('solucar-vehiculo-v1', JSON.stringify({ plate: 'BBBB12', brand: 'Toyota', model: 'Yaris', year: 2019, engine: '' })));
    await p.goto(base + '/tienda.html?vehiculo=1'); await sleep(900);
    const all2 = (await p.$$eval('.product-card, article', els => els.map(e => e.textContent))).join(' | ');
    check('3 estado «parcial»: falta el motor', /Coincidencia parcial: Toyota Yaris 2019/.test(all2) && /falta confirmar motor/.test(await p.getAttribute('[data-compat=parcial]', 'title') || ''), all2.slice(0, 160));
    // Rediseño: con vehículo guardado y sin filtro, se muestran todos y se marcan los que tienen ficha.
    await p.evaluate(() => localStorage.setItem('solucar-vehiculo-v1', JSON.stringify({ plate: 'BBBB12', brand: 'Toyota', model: 'Yaris', year: 2019, engine: '1.5' })));
    await p.goto(base + '/tienda.html'); await sleep(900);
    check('3 sin filtro activo, los compatibles según ficha quedan marcados en el catálogo completo', !(await p.isChecked('#fitOnly')) && /Compatible según ficha: Toyota Yaris 2019 motor 1\.5/.test((await p.$$eval('.product-card', els => els.map(e => e.textContent))).join(' | ')));
    // Desconocida: el servidor no tiene ficha para ese vehículo
    conFicha = false;
    await p.goto(base + '/tienda.html'); await sleep(900);
    const all3 = (await p.$$eval('.product-card, article', els => els.map(e => e.textContent))).join(' | ');
    check('3 estado «desconocida» sin ficha que lo confirme', /Por confirmar para tu Toyota Yaris/.test(all3) && !/Compatible según ficha/.test(all3), all3.slice(0, 160));
    await ctx.close();
  }

  /* 4. Búsqueda tolerante a errores de tipeo (solo si la búsqueda exacta no trae resultados) */
  {
    const catalog = body => /bateria/i.test(body.p_query || '') && !/batreia/i.test(body.p_query) ? [item('bat-45', 'Batería 45Ah')] : [];
    const { ctx, log } = await newCtx(b, { catalog });
    const p = await ctx.newPage(); p.on('pageerror', e => errors.push('tienda busqueda: ' + e.message));
    await p.goto(base + '/tienda.html?q=batreia'); await sleep(1200);
    const qs = log.catalog.map(c => c.p_query);
    check('4 «batreia» se corrige a «bateria» y muestra resultados', qs.includes('batreia') && qs.includes('bateria') && /Batería 45Ah/.test(await p.textContent('body')), qs.join(','));
    check('4 se avisa al cliente qué búsqueda se usó', /Mostramos resultados para «bateria»/.test(await p.textContent('body')));
    const cands = await p.evaluate(() => [SM.searchCandidates('90915-YZZD2'), SM.searchCandidates('amortiguadr'), SM.searchCandidates('xq')]);
    check('4 códigos OEM no se «corrigen»', cands[0].length === 1, JSON.stringify(cands[0]));
    check('4 corrige «amortiguadr» → «amortiguador»', cands[1].includes('amortiguador'));
    check('4 palabras cortas no se adivinan', cands[2].length <= 2, JSON.stringify(cands[2]));
    await ctx.close();
  }

  /* 5. Movimiento reducido: sin animaciones de aparición */
  {
    const { ctx } = await newCtx(b, { reducedMotion: 'reduce' });
    const p = await ctx.newPage(); await p.goto(base + '/index.html'); await sleep(300);
    check('5 con movimiento reducido no se ocultan secciones para animarlas', (await p.$$('.sm3-reveal')).length === 0);
    await ctx.close();
    const { ctx: c2 } = await newCtx(b);
    const p2 = await c2.newPage(); await p2.goto(base + '/index.html'); await sleep(300);
    await p2.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(900);
    const hidden = await p2.$$eval('.sm3-reveal:not(.is-visible)', els => els.filter(e => getComputedStyle(e).opacity === '0').length);
    check('5 con animaciones, las secciones aparecen al desplazarse', hidden === 0, 'ocultas=' + hidden);
    await c2.close();
  }

  /* 6. Anchos pedidos: sin desplazamiento horizontal y botón principal visible */
  for (const w of [320, 360, 390, 430, 768, 1024, 1440, 1920]) {
    const { ctx } = await newCtx(b, { viewport: { width: w, height: 900 } });
    const p = await ctx.newPage();
    for (const page of ['index.html', 'tienda.html']) {
      await p.goto(base + '/' + page); await sleep(250);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(`6 ${page} a ${w}px sin desplazamiento horizontal`, ov <= 0, 'exceso=' + ov);
    }
    await p.goto(base + '/index.html');
    const box = await p.locator('#heroPlateForm button[type=submit]').boundingBox();
    check(`6 index a ${w}px: «Encontrar mi repuesto» visible sin desplazar`, box && box.y + box.height <= 900 && box.width >= 44 && box.height >= 44, JSON.stringify(box));
    await ctx.close();
  }

  check('sin errores de JavaScript en las páginas', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - FAILS}/${results.length} pruebas OK`);
  process.exit(FAILS ? 1 : 0);
})();
