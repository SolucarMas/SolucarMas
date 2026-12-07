// Pruebas de la revisión de 9 puntos (catálogo y Supabase simulados; sin red real).
// Ejecutar: sirve la carpeta del sitio en http://127.0.0.1:8765 (python3 -m http.server 8765) y luego
// npm i playwright-core && node revision_20261206.js  (ajusta executablePath de Chrome si es necesario).
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
let FAILS = 0; const results = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const products = [['filter-oil', 'Filtro de aceite', 'Filtros', 8900], ['filter-air', 'Filtro de aire', 'Filtros', 12900], ['pads', 'Pastillas de freno delanteras', 'Frenos', 27900]]
  .map(([id, name, category, price_clp]) => ({ id, name, category, price_clp, details: 'x', image_path: null, quote_only: false, active: true }));

// Cliente Supabase simulado y configurable por prueba (window.__mock se define con addInitScript).
const SUPA_MOCK = `window.supabase={createClient:()=>{const M=window.__mock||{};const listeners=[];
 const auth={session:M.session||null,
  getSession:async()=>({data:{session:auth.session},error:null}),
  getUser:async()=>({data:{user:auth.session?.user||null},error:null}),
  onAuthStateChange:cb=>{listeners.push(cb);return {data:{subscription:{unsubscribe(){}}}}},
  signInWithPassword:async({email})=>{const user={id:'id-'+email,email,email_confirmed_at:'2026-01-01',user_metadata:{}};auth.session={user,access_token:'tok'};listeners.forEach(cb=>cb('SIGNED_IN',auth.session));return {data:{user,session:auth.session},error:null}},
  signOut:async()=>{auth.session=null;listeners.forEach(cb=>cb('SIGNED_OUT',null));return {error:null}},
  updateUser:async()=>({error:null}),resend:async()=>({error:null}),resetPasswordForEmail:async()=>({error:null})};
 function q(table){const st={table,filters:{},op:'select'};const self={
  select(){return self},eq(k,v){st.filters[k]=v;return self},in(){return self},order(){return self},limit(){return self},
  maybeSingle(){st.single=true;return self},single(){st.single=true;return self},
  insert(row){st.op='insert';st.row=row;return self},update(row){st.op='update';st.row=row;return self},upsert(row){st.op='upsert';st.row=row;return self},delete(){st.op='delete';return self},
  then(res,rej){return Promise.resolve((M.query||(()=>({data:null,error:null})))(st)).then(res,rej)}};return self}
 return {auth,from:q,rpc:async(n,a)=>M.rpc?M.rpc(n,a):{data:null,error:null},
  storage:{from:()=>({upload:async(k,f)=>M.upload?M.upload(k,f):{error:null},remove:async keys=>{(window.__removed=window.__removed||[]).push(...keys);return {error:null}}})}};
}};`;

async function newCtx(browser, opts = {}, handler) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
  await ctx.route('**/*', async r => {
    const u = r.request().url();
    if (handler) { const h = handler(r, u); if (h !== undefined) { await h; return; } }
    if (u.startsWith(base)) return r.continue();
    if (u.includes('cdn.jsdelivr.net')) return r.fulfill({ body: SUPA_MOCK, contentType: 'application/javascript' });
    if (u.includes('sm_categories_public_v2')) return r.fulfill({ json: ['Filtros', 'Frenos'] });
    if (u.includes('sm_catalog_fitment_v3')) return r.fulfill({ json: { items: products, total: products.length } });
    return r.abort();
  });
  return ctx;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const pageErrors = [];

  /* ---------- 2. Compatibilidad ---------- */
  {
    const bodies = [];
    const ctx = await newCtx(b, {}, (r, u) => { if (u.includes('sm_catalog_fitment_v3')) { bodies.push(JSON.parse(r.request().postData() || '{}')); return r.fulfill({ json: { items: products, total: products.length } }); } });
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push('tienda: ' + e.message));
    await p.goto(base + '/tienda.html'); await p.waitForTimeout(1200);
    const setFit = async (vals) => { await p.evaluate(v => { for (const [id, val] of Object.entries(v)) { const el = document.querySelector(id); el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } }, vals); await p.waitForTimeout(900); };
    await setFit({ '#fitBrand': 'Toyota', '#fitModel': 'Yaris', '#fitYear': '2020' });
    let last = bodies.at(-1); let txt = await p.locator('#productGrid, .sm2-card').first().evaluate(() => document.body.innerText);
    check('2a año válido viaja a la consulta', last.p_year === 2020, 'p_year=' + last.p_year);
    // V3.0 fase 2: sin motor indicado ya no se presenta como «compatible», sino como coincidencia parcial.
    check('2a etiqueta incluye el año verificado (parcial: falta motor)', /Coincidencia parcial: Toyota Yaris 2020/.test(txt) && !/Compatible según ficha: Toyota Yaris 2020/.test(txt));
    await setFit({ '#fitYear': '1800' });
    last = bodies.at(-1); txt = await p.evaluate(() => document.body.innerText);
    check('2b año fuera de rango NO viaja (p_year null)', last.p_year === null, 'p_year=' + last.p_year);
    check('2b etiqueta no muestra 1800 como compatible', !/(Compatible según ficha|Coincidencia parcial):[^\n]*1800/.test(txt) && /Coincidencia parcial: Toyota Yaris(?! 1800)/.test(txt));
    const warn = await p.evaluate(() => [document.querySelector('#fitYearError')?.textContent || '', document.querySelector('#activeFilters').textContent, document.querySelector('#fitYear').getAttribute('aria-invalid')].join('|'));
    check('2b aviso de año fuera de rango en el campo y en el filtro activo', /fuera de rango/.test(warn) && /\(año no verificado\)/.test(warn) && /\|true$/.test(warn), warn);
    const badge = await p.locator('.sm2-badge-warn').filter({ hasText: 'Coincidencia' }).first().textContent();
    check('2b la tarjeta dice «año sin verificar»', /Coincidencia parcial: Toyota Yaris \(año sin verificar\)/.test(badge), badge);
    // Vehículo guardado con motor
    await p.evaluate(() => { localStorage.setItem('solucar-vehiculo-v1', JSON.stringify({ plate: 'BBBB12', brand: 'Nissan', model: 'Versa', year: 2018, engine: '1.6', savedAt: Date.now() })); });
    await p.reload(); await p.waitForTimeout(1200);
    await p.evaluate(() => { const c = document.querySelector('#fitOnly'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(900);
    last = bodies.at(-1); txt = await p.evaluate(() => document.body.innerText);
    check('2c «Mi vehículo» conserva el motor', (await p.inputValue('#fitEngine')) === '1.6' && last.p_engine === '1.6', 'p_engine=' + last.p_engine);
    check('2c etiqueta con motor consultado', /Compatible según ficha: Nissan Versa 2018 motor 1\.6/.test(txt));
    await ctx.close();
  }

  /* ---------- 3. Cuenta A → B con respuesta tardía de A ---------- */
  {
    const ctx = await newCtx(b);
    await ctx.addInitScript(() => {
      window.__mock = {
        query: st => {
          const uid = st.filters.user_id || st.filters.id || ''; const who = uid.includes('a@') ? 'A' : 'B';
          const delay = who === 'A' ? 1500 : 100;
          let data = null;
          if (st.table === 'customer_orders') data = [{ id: who + '1', order_number: 'PEDIDO-' + who, status: 'Pago recibido', total_clp: 1000, created_at: '2026-12-01', items: [] }];
          if (st.table === 'customer_vehicles') data = [{ id: 'v' + who, brand: 'Marca' + who, model: 'Modelo' + who, created_at: '2026-12-01' }];
          if (st.table === 'customer_profiles') data = { id: uid, full_name: 'Cliente ' + who, phone: '+56 9 1111 000' + (who === 'A' ? 1 : 2) };
          return new Promise(r => setTimeout(() => r({ data, error: null }), delay));
        }
      };
    });
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push('cuenta: ' + e.message));
    await p.goto(base + '/cuenta.html'); await p.waitForTimeout(600);
    await p.fill('#authEmail', 'a@x.cl'); await p.fill('#authPassword', 'secreto123'); await p.click('#authSubmit');
    await p.waitForTimeout(200);
    const loading = await p.textContent('#orderList');
    check('3 muestra «cargando» mientras llega la cuenta', /Cargando/.test(loading));
    await p.click('#signOut'); await p.waitForTimeout(200);
    const afterOut = await p.evaluate(() => [document.querySelector('#profileName').value, document.querySelector('#orderList').innerText, document.querySelector('#menuEmail').textContent].join('|'));
    check('3 al cerrar sesión no queda nada de A', !/Cliente A|PEDIDO-A|a@x/.test(afterOut), afterOut);
    await p.fill('#authEmail', 'b@x.cl'); await p.fill('#authPassword', 'secreto123'); await p.click('#authSubmit');
    await p.waitForTimeout(2500); // la respuesta de A llega en medio
    const shown = await p.evaluate(() => document.querySelector('#dashboardView').innerText + '|' + document.querySelector('#profileName').value + '|' + document.querySelector('#profilePhone').value);
    check('3 B nunca ve pedidos/vehículos/perfil de A', !/PEDIDO-A|MarcaA|Cliente A|0001/.test(shown));
    check('3 B ve sus propios datos', /PEDIDO-B/.test(shown) && /Cliente B/.test(shown));
    await ctx.close();
  }

  /* ---------- 4. Formularios sin JavaScript / con JS fallido ---------- */
  for (const mode of ['sin JavaScript', 'JS falla antes del manejador']) {
    const navs = [];
    const ctx = await newCtx(b, mode === 'sin JavaScript' ? { javaScriptEnabled: false } : {}, (r, u) => {
      if (mode !== 'sin JavaScript' && /\/(app|contacto-directo|pago|pago-v2|cuenta)\.js/.test(u)) return r.fulfill({ body: 'throw new Error("fallo simulado")', contentType: 'application/javascript' });
      if (r.request().isNavigationRequest() && u.startsWith(base)) navs.push(r.request().method() + ' ' + u + ' ' + (r.request().postData() || ''));
    });
    const p = await ctx.newPage();
    const cases = [
      ['/index.html', '#quoteForm', [['#quotePlate', 'BBBB12'], ['#quoteDescription', 'Pastillas'], ['#quoteName', 'Juana Pérez'], ['#quoteEmail', 'juana@example.com'], ['#quotePhone', '912345678']], '#quoteName'],
      ['/index.html', '#contactForm', [['#contactForm [name=nombre]', 'Juana Pérez'], ['#contactForm [name=correo]', 'juana@example.com'], ['#contactForm [name=mensaje]', 'Hola']], '#contactForm [name=nombre]'],
      ['/pago.html', '#paymentForm', [['#orderName', 'Juana Pérez'], ['#orderEmail', 'juana@example.com'], ['#orderPhone', '912345678']], '#orderName'],
      ['/index.html', '#heroPlateForm', [['#heroPlate', 'BBBB12']], '#heroPlate'],
    ];
    for (const [path, form, fields, enterOn] of cases) {
      navs.length = 0; await p.goto(base + path); await p.waitForTimeout(300);
      if (path === '/pago.html') await p.evaluate(() => { for (const n of ['catalogState', 'paymentContent']) { const e = document.getElementById(n); if (e) e.hidden = n !== 'paymentContent'; } });
      for (const [sel, val] of fields) { await p.locator(sel).evaluate((el, v) => { el.value = v; }, val); }
      await p.locator(enterOn).focus().catch(() => {}); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
      const url = p.url(); const leaked = navs.some(n => /Juana|juana|912345678|BBBB12/.test(n)) || /Juana|juana|912345678|BBBB12/.test(decodeURIComponent(url));
      check(`4 ${mode}: ${form} no envía datos personales (URL: ${url.replace(base, '')})`, !leaked && !/\?[^#]/.test(url), navs.join(' ; ').slice(0, 120));
    }
    await ctx.close();
  }

  /* ---------- 6. Checkout con catálogo caído (503) y reintento ---------- */
  {
    let down = true, calls = 0;
    const ctx = await newCtx(b, {}, (r, u) => {
      if (u.includes('rest/v1/store_products')) { calls++; return down ? r.fulfill({ status: 503, json: { message: 'unavailable' } }) : r.fulfill({ json: products.filter(x => u.includes(x.id)) }); }
    });
    await ctx.addInitScript(() => { window.__mock = { rpc: async n => n === 'sm_ops_public_settings' ? { data: { enabled: true, min_days: 1, max_days: 3, delivery_terms: 'x', communes: ['Santiago'] }, error: null } : { data: null, error: null } }; });
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push('pago: ' + e.message));
    await p.goto(base + '/pago.html'); await p.evaluate(() => localStorage.setItem('solucar-cart-v3', JSON.stringify({ 'filter-oil': 2 }))); await p.reload(); await p.waitForTimeout(1200);
    const st = await p.evaluate(() => ({ state: document.getElementById('catalogState').dataset.state, hidden: document.getElementById('catalogState').hidden, txt: document.getElementById('catalogState').innerText, retry: !document.getElementById('catalogRetry').hidden, empty: !document.getElementById('emptyPaymentCart').hidden, content: !document.getElementById('paymentContent').hidden, cart: localStorage.getItem('solucar-cart-v3') }));
    check('6 con 503 se ve un error claro (no pantalla en blanco)', st.state === 'error' && !st.hidden && /No pudimos cargar el catálogo/.test(st.txt), st.txt.slice(0, 80));
    check('6 no se confunde con carrito vacío y bloquea el pago', !st.empty && !st.content);
    check('6 el carrito se conserva', st.cart === '{"filter-oil":2}');
    check('6 botón Reintentar visible', st.retry);
    down = false; await p.click('#catalogRetry'); await p.waitForTimeout(1000);
    const ok = await p.evaluate(() => ({ content: !document.getElementById('paymentContent').hidden, state: document.getElementById('catalogState').hidden, items: document.getElementById('paymentItems').innerText }));
    check('6 al volver el servicio se recupera el pedido', ok.content && ok.state && /Filtro de aceite × 2/.test(ok.items), ok.items);
    // Carrito vacío real
    await p.evaluate(() => localStorage.setItem('solucar-cart-v3', '{}')); await p.reload(); await p.waitForTimeout(800);
    const em = await p.evaluate(() => ({ empty: !document.getElementById('emptyPaymentCart').hidden, state: document.getElementById('catalogState').hidden }));
    check('6 carrito vacío se muestra como vacío (no como error)', em.empty && em.state);
    // Estado de carga
    down = false; await ctx.route('**/rest/v1/store_products**', async r => { await sleep(1500); r.fulfill({ json: products.filter(x => r.request().url().includes(x.id)) }); });
    await p.evaluate(() => localStorage.setItem('solucar-cart-v3', JSON.stringify({ 'pads': 1 }))); await p.reload(); await p.waitForTimeout(400);
    const ld = await p.evaluate(() => document.getElementById('catalogState').dataset.state + '|' + document.getElementById('catalogState').innerText);
    check('6 estado «cargando» distinto', /^loading\|Verificando/.test(ld), ld.slice(0, 60));
    // 9a prefijo telefónico persiste
    await p.waitForTimeout(1500);
    await p.selectOption('#orderPhoneCountry', '+54'); await p.fill('#orderPhone', '1123456789'); await p.reload(); await p.waitForTimeout(2200);
    check('9a el prefijo +54 persiste al recargar', (await p.inputValue('#orderPhoneCountry')) === '+54' && (await p.inputValue('#orderPhone')) === '1123456789');
    await ctx.close();
  }

  /* ---------- 7. Cotización: la patente identifica el vehículo ---------- */
  {
    const sent = []; let lookupMode = 'auto';
    const ctx = await newCtx(b, {}, (r, u) => {
      if (u.includes('vehiculo-patente')) {
        const h = { 'access-control-allow-origin': '*' };
        if (lookupMode === 'nodeploy') return r.fulfill({ status: 404, body: '', headers: h });
        const plate = JSON.parse(r.request().postData() || '{}').patente;
        const known = { DDDD56: { marca: 'Nissan', modelo: 'Tiida', anio: 2012 }, FFFF90: { marca: 'Nissan', modelo: 'Tiida', anio: 2012 } }[plate];
        return sleep(plate === 'DDDD56' ? 1500 : 200).then(() => r.fulfill(known ? { json: { ok: true, vehiculo: known }, headers: h } : { status: 404, json: { ok: false, error: 'No encontramos datos técnicos para esta patente.' }, headers: h })).catch(() => {});
      }
      if (u.includes('enviar-cotizacion')) { sent.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { ok: true, reference: 'COT-1' }, headers: { 'access-control-allow-origin': '*' } }); }
    });
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push('cotiza: ' + e.message)); p.on('popup', pp => pp.close().catch(() => {}));
    const fill = async (desc) => { await p.fill('#quoteDescription', desc); await p.fill('#quoteName', 'Prueba Test'); await p.fill('#quoteEmail', 'p' + Math.random().toString(36).slice(2, 6) + '@example.com'); await p.fill('#quotePhone', '912345678'); };
    const vr = () => p.evaluate(() => document.querySelector('#vehicleResult').innerText);
    // a) identificación automática SIN botón ni datos manuales
    await p.goto(base + '/index.html#cotizar'); await p.waitForTimeout(700);
    await p.fill('#quotePlate', 'FFFF90'); await p.waitForTimeout(1200);
    const auto = await vr();
    check('7a con solo escribir la patente se identifica el vehículo', /Vehículo identificado con tu patente/.test(auto) && /Nissan/.test(auto), auto.slice(0, 80));
    check('7a no hay botón ni campos obligatorios de marca/modelo', (await p.locator('#plateLookup').isHidden()) && (await p.locator('#qvBrand').count()) === 0);
    await fill('x'.repeat(2000)); await p.click('.quote-submit'); await p.waitForTimeout(1200);
    let last = sent.at(-1) || {};
    check('7a la ficha identificada llega completa aun con 2.000 caracteres', last.necesidad && last.necesidad.length <= 2000 && /\[Vehículo identificado automáticamente por patente\] Marca: Nissan · Modelo: Tiida · Año: 2012$/.test(last.necesidad), 'largo=' + (last.necesidad || '').length);
    check('7a no se envía campo «vehiculo» mientras el servicio no lo confirme', !('vehiculo' in last));
    // b) patente sin datos → corrección opcional; luego cambio de patente
    await p.goto(base + '/index.html#cotizar'); await p.waitForTimeout(700);
    await p.fill('#quotePlate', 'BBBB12'); await p.waitForTimeout(1200);
    check('7b sin datos automáticos se ofrece completar (opcional)', /No encontramos datos automáticos/.test(await vr()) && (await p.locator('button:has-text("Agregar marca y modelo (opcional)")').count()) === 1);
    await p.click('button:has-text("Agregar marca y modelo (opcional)")');
    await p.fill('#qvBrand', 'Toyota'); await p.fill('#qvModel', 'Yaris'); await p.fill('#qvYear', '2019'); await p.click('.sm2-manual-veh + .sm2-actions button'); await p.waitForTimeout(200);
    await p.fill('#quotePlate', 'CCCC34'); await p.waitForTimeout(1200);
    check('7b al cambiar la patente se borran los datos manuales', !/Toyota/.test(await vr()));
    await fill('Pastillas'); await p.click('.quote-submit'); await p.waitForTimeout(1200);
    last = sent.at(-1) || {};
    check('7b la cotización de CCCC34 no lleva el Toyota de BBBB12', last.patente === 'CCCC34' && !/Toyota/.test(last.necesidad));
    // c) cambio de patente durante la consulta
    await p.goto(base + '/index.html#cotizar'); await p.waitForTimeout(700);
    await p.fill('#quotePlate', 'DDDD56'); await p.waitForTimeout(800);
    await p.fill('#quotePlate', 'EEEE78'); await p.waitForTimeout(1800);
    check('7c la respuesta tardía de DDDD56 se descarta', !/Nissan/.test(await vr()));
    await fill('Filtro de aire'); await p.click('.quote-submit'); await p.waitForTimeout(1200);
    last = sent.at(-1) || {};
    check('7c enviar-cotizacion no recibe el Nissan', last.patente === 'EEEE78' && !/Nissan/.test(last.necesidad));
    // d) función opcional no desplegada: basta la patente
    lookupMode = 'nodeploy'; await p.goto(base + '/index.html#cotizar'); await p.waitForTimeout(700);
    await p.fill('#quotePlate', 'GGGG12'); await p.waitForTimeout(1200);
    check('7d sin la función opcional se informa que basta la patente', /identificaremos el vehículo al recibir tu solicitud/.test(await vr()) && (await p.locator('#qvBrand').count()) === 0);
    const before = sent.length; await fill('Ampolleta'); await p.click('.quote-submit'); await p.waitForTimeout(1200);
    check('7d la solicitud se envía solo con la patente', sent.length === before + 1 && sent.at(-1).patente === 'GGGG12');
    await ctx.close();
  }

  /* ---------- 8. Administración: guardado con foto y cambio de producto ---------- */
  {
    const ctx = await newCtx(b);
    await ctx.addInitScript(() => {
      window.__writes = []; window.__uploads = []; window.__zero = false;
      const items = [{ id: 'prod-uno', name: 'Producto Uno', category: 'Filtros', price_clp: 1000, details: 'uno', image_path: 'prod-uno/a.webp', active: true, sort_order: 10 }, { id: 'prod-dos', name: 'Producto Dos', category: 'Frenos', price_clp: 2000, details: 'dos', image_path: null, active: true, sort_order: 20 }];
      window.__mock = {
        session: { user: { id: 'admin', email: 'contacto@solucarmas.cl', email_confirmed_at: 'x' }, access_token: 't' },
        rpc: async n => n === 'is_store_admin' ? { data: true, error: null } : n === 'sm_catalog_page_v1' ? { data: { items, total: items.length }, error: null } : n === 'list_webpay_sales' ? { data: [], error: null } : { data: null, error: null },
        upload: k => new Promise(r => { window.__uploads.push(k); setTimeout(() => r({ error: null }), 1500); }),
        query: st => { if (st.table === 'store_products' && (st.op === 'insert' || st.op === 'update')) { window.__writes.push(JSON.parse(JSON.stringify(st))); if (window.__zero) return { data: [], error: null }; return { data: [{ id: st.row.id }], error: null }; } return { data: [], error: null }; }
      };
    });
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push('admin: ' + e.message)); p.on('dialog', d => d.dismiss());
    await p.goto(base + '/administracion.html'); await p.waitForTimeout(1200);
    await p.click('#newBtn'); await p.fill('#productName', 'Producto Nuevo');
    const opt = await p.evaluate(() => [...document.querySelectorAll('#productCategory option')].find(o => o.value && o.value !== '__new__')?.value);
    await p.selectOption('#productCategory', opt); await p.fill('#productPrice', '5000');
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await p.setInputFiles('#productPhoto', { name: 'foto.png', mimeType: 'image/png', buffer: png });
    await p.click('#saveBtn'); await p.waitForTimeout(300);
    await p.locator('#productList .item', { hasText: 'Producto Uno' }).locator('button:has-text("Editar")').click(); // abrir otro producto durante la subida
    await p.waitForTimeout(2200);
    const w = await p.evaluate(() => ({ writes: window.__writes, uploads: window.__uploads, name: document.querySelector('#productName').value, list: document.querySelector('#listStatus').textContent, edit: document.querySelector('#editStatus').textContent, idField: document.querySelector('#productId').value }));
    const first = w.writes[0] || { row: {} };
    check('8 se creó el producto que se estaba guardando (insert, no update de Producto Uno)', w.writes.length === 1 && first.op === 'insert' && first.row.name === 'Producto Nuevo' && /^producto-nuevo-/.test(first.row.id), JSON.stringify(first).slice(0, 160));
    check('8 la foto quedó en el producto nuevo', first.row.image_path === w.uploads[0] && w.uploads[0].startsWith(first.row.id + '/'), first.row.image_path);
    check('8 el editor sigue mostrando Producto Uno sin mezclar campos', w.name === 'Producto Uno' && w.idField === 'prod-uno');
    check('8 el aviso del guardado aparece en la lista, no en el editor ajeno', /Producto Nuevo» creado con su nueva fotografía/.test(w.list) && !/creado/.test(w.edit), w.list);
    // 0 filas
    await p.evaluate(() => { window.__zero = true; });
    await p.locator('#productList .item', { hasText: 'Producto Dos' }).locator('button:has-text("Editar")').click(); await p.fill('#productDetails', 'cambio');
    await p.click('#saveBtn'); await p.waitForTimeout(600);
    const z = await p.evaluate(() => ({ txt: document.querySelector('#editStatus').textContent, cls: document.querySelector('#editStatus').className }));
    check('8 con 0 filas no dice «Producto guardado» y muestra error', /0 filas/.test(z.txt) && /error/.test(z.cls) && !/guardado\./.test(z.txt), z.txt);
    await ctx.close();
  }

  /* ---------- 9b. 60 favoritos en lotes ---------- */
  {
    const reqs = [];
    const favIds = Array.from({ length: 60 }, (_, i) => 'fav-' + String(i + 1).padStart(2, '0'));
    const ctx = await newCtx(b, {}, (r, u) => {
      if (u.includes('rest/v1/store_products')) { reqs.push(u); const ids = decodeURIComponent(u).match(/id=in\.\(([^)]*)\)/)[1].split(','); return r.fulfill({ json: ids.map(id => ({ id, name: 'Producto ' + id, category: 'Filtros', details: '', price_clp: 1000, image_path: null, active: true })) }); }
    });
    await ctx.addInitScript(ids => { if (!localStorage.getItem('solucar-favoritos-v1')) localStorage.setItem('solucar-favoritos-v1', JSON.stringify(ids.map((id, i) => ({ id, name: 'Guardado ' + id, at: i })))); }, favIds);
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push('favs: ' + e.message));
    await p.goto(base + '/tienda.html'); await p.waitForTimeout(1000);
    await p.click('#favOpen'); await p.waitForTimeout(800);
    const rows = await p.locator('.sm2-fav-row').count();
    const r60 = await p.locator('.sm2-fav-row', { hasText: 'Producto fav-60' }).locator('button:has-text("Agregar")').count();
    check('9b se muestran los 60 favoritos', rows === 60, 'filas=' + rows);
    check('9b el favorito #60 aparece activo (con precio y «Agregar»)', r60 === 1);
    check('9b se consultó en lotes (3 × 25 máx.)', reqs.length === 3, 'consultas=' + reqs.length);
    await ctx.close();
  }

  await b.close();
  console.log(results.join('\n'));
  console.log('Errores JS de página:', pageErrors.length ? pageErrors : 'ninguno');
  console.log('TOTAL FALLOS:', FAILS);
})();
