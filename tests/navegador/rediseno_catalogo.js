// Rediseño 2026-12-30 · El catálogo es lo primero: posición de los productos, categorías al instante, compra desde
// la tarjeta, ficha, buscador, «mi vehículo», páginas por sistema, pago despejado y anchos. Todo SIMULADO (sin red real).
// Requiere el sitio en 127.0.0.1:8765 y playwright-core.
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
let FAILS = 0; const results = [], errors = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));

const CATS = ['Frenos', 'Filtros', 'Lubricantes', 'Iluminación', 'Baterías y sistema eléctrico'];
const ITEMS = Array.from({ length: 60 }, (_, i) => ({ id: 'prod-' + String(i + 1).padStart(2, '0'), name: (i % 5 === 0 ? 'Pastilla de freno ' : i % 5 === 1 ? 'Filtro de aire ' : 'Repuesto ') + (i + 1), category: CATS[i % 5], price_clp: 1000 * (i + 1), details: 'Detalle ' + (i + 1), image_path: null, quote_only: false, active: true, stock: 5 }));
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const SUPA = `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>{const s={};for(const k of ['select','eq','in','order','limit','range','maybeSingle','single'])s[k]=()=>s;s.then=(a,b)=>Promise.resolve({data:null,error:null}).then(a,b);return s},rpc:n=>{const p=Promise.resolve(n==='sm_ops_public_settings'?{data:{enabled:true,min_days:1,max_days:3,communes:['Maipú','Santiago']},error:null}:{data:null,error:null});p.abortSignal=()=>p;return p}})};`;

async function open(b, { viewport = { width: 1440, height: 900 }, phone = false, store = {}, vacio = false, reducedMotion } = {}) {
  const ctx = await b.newContext({ viewport, hasTouch: phone, isMobile: phone, ...(reducedMotion ? { reducedMotion } : {}) });
  const log = [];
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url();
    if (u.startsWith(base)) return r.continue();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    if (u.includes('cdn.jsdelivr.net')) return r.fulfill({ body: SUPA, contentType: 'application/javascript' });
    if (u.includes('sm_categories_public_v2')) return r.fulfill({ headers: H, json: CATS });
    if (u.includes('sm_catalog_fitment_v3')) {
      const f = JSON.parse(q.postData() || '{}'); log.push(f);
      let l = vacio ? [] : ITEMS.filter(p => (!f.p_category || p.category === f.p_category) && (!f.p_query || (p.name + p.category).toLowerCase().includes(f.p_query.toLowerCase())));
      if (f.p_brand) l = l.slice(0, 2); // solo dos con ficha registrada
      return r.fulfill({ headers: H, json: { items: l.slice(f.p_offset || 0, (f.p_offset || 0) + 48), total: l.length } });
    }
    if (u.includes('rest/v1/store_products')) { const ids = (decodeURIComponent(u).match(/id=in\.\(([^)]*)\)/) || [, ''])[1].split(','); return r.fulfill({ headers: H, json: ITEMS.filter(p => ids.includes(p.id)) }); }
    if (u.includes('vehiculo-patente')) return r.fulfill({ headers: H, json: { ok: true, vehiculo: { marca: 'Toyota', modelo: 'Yaris', anio: '2019', motor: '1.5' } } });
    if (u.includes('metodos-envio')) return r.fulfill({ headers: H, json: { ok: true, modoPago: 'produccion', rmOpen: true, msToCutoff: 3600000, msToMidnight: 7200000, regions: { 'Metropolitana de Santiago': ['Maipú', 'Santiago'] } } });
    if (u.includes('cotizar-envio')) return r.fulfill({ headers: H, json: { ok: true, fee: 0, terms: 'Retira tu pedido', rmOpen: true } });
    return r.abort();
  });
  await ctx.addInitScript(s => { for (const [k, v] of Object.entries(s)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); }, store);
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(p.url().replace(base, '') + ': ' + e.message));
  return { ctx, p, log };
}
const cells = p => p.$$eval('main .celda:not(.celda-espera)', els => els.map(e => e.dataset.id));
const ready = p => p.waitForSelector('main .celda:not(.celda-espera)', { timeout: 6000 });

const groups = [
  /* 1. Los productos se ven sin desplazarse */
  async b => {
    for (const [tipo, viewport, phone] of [['computador', { width: 1440, height: 900 }, false], ['teléfono', { width: 390, height: 844 }, true]]) {
      const { ctx, p } = await open(b, { viewport, phone });
      for (const [page, limite] of [['index.html', 0.84], ['tienda.html', 0.5], ['repuestos-frenos.html', 0.75]]) {
        await p.goto(base + '/' + page); await ready(p);
        const top = await p.evaluate(() => Math.round(document.querySelector('main .celda').getBoundingClientRect().top));
        check(`1 ${page} en ${tipo}: el primer producto parte antes del ${Math.round(limite * 100)} % de la primera pantalla`, top < viewport.height * limite, top + ' px de ' + viewport.height);
      }
      await ctx.close();
    }
  },
  /* 2. Portada: elegir una categoría cambia los productos sin salir de la página */
  async b => {
    const { ctx, p, log } = await open(b);
    await p.goto(base + '/index.html'); await ready(p);
    check('2 la portada muestra productos con precio y botón «Agregar»', (await p.$$('#homeFeatured .accion-agregar')).length >= 6 && /\$\d/.test(await p.textContent('#homeFeatured')));
    check('2 informa el total real del catálogo', /^60 productos/.test((await p.textContent('#homeCount')).trim()), await p.textContent('#homeCount'));
    await p.click('#homeCategories button[data-category="Frenos"]'); await sleep(500);
    const cat = await p.$$eval('#homeFeatured .celda-categoria', e => [...new Set(e.map(x => x.textContent))]);
    check('2 la categoría «Frenos» se muestra al instante, en la misma página', cat.length === 1 && cat[0] === 'Frenos' && /index\.html$/.test(p.url()) && log.some(f => f.p_category === 'Frenos'), cat.join(','));
    check('2 el botón final lleva a esa categoría en la tienda', (await p.getAttribute('#homeMore', 'href')) === 'tienda.html?categoria=Frenos');
    check('2 la categoría elegida queda marcada', (await p.getAttribute('#homeCategories button[data-category="Frenos"]', 'aria-pressed')) === 'true');
    await ctx.close();
  },
  /* 3. Comprar desde la tarjeta */
  async b => {
    const { ctx, p } = await open(b);
    await p.goto(base + '/index.html'); await ready(p);
    const id = await p.getAttribute('#homeFeatured .celda', 'data-id'), cell = `.celda[data-id="${id}"]`;
    await p.click(cell + ' .accion-agregar'); await sleep(250);
    const cart = () => p.evaluate(() => JSON.parse(localStorage.getItem('solucar-cart-v3') || '{}'));
    check('3 «Agregar» suma al carrito sin salir de la portada', (await cart())[id] === 1 && (await p.textContent('#cartBadge')) === '1');
    check('3 el botón se convierte en «− 1 +» y conserva el foco', (await p.$(cell + ' .cantidad')) !== null && await p.evaluate(c => document.querySelector(c).contains(document.activeElement), cell));
    await p.click(cell + ' [data-delta="1"]'); await sleep(150);
    check('3 «+» sube la cantidad', (await cart())[id] === 2 && (await p.textContent('#cartBadge')) === '2');
    await p.goto(base + '/tienda.html'); await ready(p); await sleep(400);
    check('3 al cambiar de página el carrito se mantiene', (await p.textContent('#cartBadge')) === '2' && (await p.$(cell + ' .cantidad')) !== null);
    await p.click('#cartOpen'); await sleep(450);
    check('3 el carrito muestra el producto y el subtotal', /Pastilla de freno 1/.test(await p.textContent('#cartItems')) && /2\.000/.test(await p.textContent('#cartTotal')), await p.textContent('#cartTotal'));
    await p.click('#checkoutStart'); await p.waitForURL('**/pago.html', { timeout: 4000 }).catch(() => {});
    check('3 «Continuar al pago» abre la página de pago', /pago\.html$/.test(p.url()));
    await ctx.close();
  },
  /* 4. Tienda completa, orden y ficha */
  async b => {
    const { ctx, p, log } = await open(b);
    await p.goto(base + '/tienda.html'); await ready(p);
    check('4 la tienda parte con 48 productos', (await cells(p)).length === 48);
    await p.click('#catalogNext'); await sleep(600);
    const ids = await cells(p);
    check('4 «Ver más productos» agrega el resto sin repetir', ids.length === 60 && new Set(ids).size === 60 && log.some(f => f.p_offset === 48), String(ids.length));
    await p.selectOption('#sortSelect', 'precio-desc'); await sleep(300);
    check('4 ordena por mayor precio', (await cells(p))[0] === 'prod-60', (await cells(p))[0]);
    await p.goto(base + '/tienda.html'); await ready(p);
    const foto = await p.locator('.celda[data-id="prod-03"] .celda-foto').boundingBox(); await p.mouse.click(foto.x + foto.width / 2, foto.y + foto.height / 2); await sleep(450);
    check('4 tocar la foto abre la ficha con precio y «Agregar»', await p.evaluate(() => document.querySelector('#productDetail').open) && /3\.000/.test(await p.textContent('#productDetailPrice')) && (await p.isVisible('#productDetailAction button')));
    await p.keyboard.press('Escape'); await sleep(350);
    check('4 Escape cierra la ficha y devuelve el foco al producto', !(await p.evaluate(() => document.querySelector('#productDetail').open)) && await p.evaluate(() => document.activeElement?.closest('.celda')?.dataset.id === 'prod-03'));
    await p.goto(base + '/tienda.html?producto=prod-07'); await ready(p); await sleep(600);
    check('4 el enlace directo a un producto abre su ficha', await p.evaluate(() => document.querySelector('#productDetail').open) && /Filtro de aire 7|Repuesto 7/.test(await p.textContent('#productDetailTitle')), await p.textContent('#productDetailTitle'));
    await ctx.close();
  },
  /* 5. Buscador en la cabecera y «mi vehículo» */
  async b => {
    const { ctx, p } = await open(b);
    await p.goto(base + '/repuestos-frenos.html'); await ready(p);
    await p.click('.cab-busca input[type=search]'); await p.keyboard.type('filtro', { delay: 15 }); await sleep(900);
    const sug = await p.textContent('.sm2-suggest');
    check('5 el buscador sugiere productos con precio desde cualquier página', /Filtro de aire/.test(sug) && /\$/.test(sug), sug.slice(0, 120));
    await p.keyboard.press('Enter'); await p.waitForURL('**/tienda.html?q=filtro', { timeout: 4000 }).catch(() => {}); await ready(p);
    const cat = await p.$$eval('#productsGrid .celda-categoria', e => [...new Set(e.map(x => x.textContent))]);
    check('5 Enter abre la tienda con la búsqueda', /q=filtro$/.test(p.url()) && cat.length === 1 && cat[0] === 'Filtros', p.url().replace(base, ''));
    await p.click('[data-vehiculo-boton]'); await sleep(400); await p.fill('#smVehPlate', 'BBBB12'); await p.keyboard.press('Enter'); await sleep(900);
    check('5 la patente queda a la vista en la cabecera', /BBBB·?12/.test(await p.textContent('[data-vehiculo-boton]')) && /Toyota Yaris/.test(await p.textContent('[data-vehiculo-boton]')), await p.textContent('[data-vehiculo-boton]'));
    await p.keyboard.press('Escape'); await p.goto(base + '/tienda.html'); await ready(p); await sleep(700);
    const all = await p.$$eval('#productsGrid .celda', e => e.map(x => x.textContent)), marcados = all.filter(t => /Compatible según ficha/.test(t)).length;
    check('5 marca solo los productos con ficha registrada y no esconde el resto', marcados === 2 && all.length === 48, marcados + ' de ' + all.length);
    check('5 a los demás no les inventa compatibilidad', all.filter(t => /Por confirmar para tu Toyota Yaris/.test(t)).length === 46);
    await ctx.close();
  },
  /* 6. Páginas por sistema */
  async b => {
    const { ctx, p } = await open(b);
    await p.goto(base + '/repuestos-frenos.html'); await ready(p);
    const cat = await p.$$eval('#sistemaProductos .celda-categoria', e => [...new Set(e.map(x => x.textContent))]);
    check('6 «Frenos» muestra productos reales de esa categoría', cat.length === 1 && cat[0] === 'Frenos', cat.join(','));
    check('6 el enlace sigue en la tienda con la misma categoría', (await p.getAttribute('#sistemaMas', 'href')) === 'tienda.html?categoria=Frenos');
    await ctx.close();
    const { ctx: c2, p: p2 } = await open(b, { vacio: true });
    await p2.goto(base + '/repuestos-motor.html'); await sleep(900);
    check('6 sin productos lo dice y ofrece pedirlo', /Todavía no hay productos publicados/.test(await p2.textContent('#sistemaProductos')) && (await p2.getAttribute('#sistemaMas', 'href')) === 'index.html#cotizar');
    await c2.close();
  },
  /* 7. Pago: nada tapa el total ni el botón, y las tres entregas siguen iguales */
  async b => {
    for (const [tipo, viewport, phone] of [['computador', { width: 1280, height: 720 }, false], ['teléfono', { width: 390, height: 844 }, true]]) {
      const { ctx, p } = await open(b, { viewport, phone, store: { 'solucar-cart-v3': '{"prod-01":2}' } });
      await p.addInitScript(() => sessionStorage.setItem('solucarmas-whatsapp-minimizado', '0')); // aunque antes se haya dejado abierto
      await p.goto(base + '/pago.html'); await p.waitForSelector('.pay-item'); await sleep(700);
      const txt = (await p.textContent('#shippingOptions')).replace(/\s+/g, ' ');
      check(`7 ${tipo}: retiro gratis, Blue Express según destino y despacho RM $3.990`, /Retiro en tienda.*Gratis.*Blue Express.*Según destino.*Despacho Solucar Más.*\$3\.990/.test(txt), txt.slice(0, 160));
      let tapado = 0, medidas = 0;
      const alto = await p.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0; y < alto; y += 90) {
        await p.evaluate(v => window.scrollTo(0, v), y); await sleep(45);
        const r = await p.evaluate(() => { const w = document.querySelector('#sm-wa-widget'), s = getComputedStyle(w), a = w.getBoundingClientRect(); return [...document.querySelectorAll('.pay-submit,#purchaseConsent')].some(n => { const c = n.getBoundingClientRect(); return c.left < a.right && c.right > a.left && c.top < a.bottom && c.bottom > a.top; }) && !w.classList.contains('sm-wa-aparte') && s.visibility !== 'hidden'; });
        medidas++; if (r) tapado++;
      }
      check(`7 ${tipo}: la burbuja de WhatsApp nunca queda sobre «Pagar con Webpay»`, tapado === 0, `${tapado} de ${medidas} posiciones`);
      await ctx.close();
    }
  },
  /* 8. Teléfono: barra inferior, menú y dos productos por fila */
  async b => {
    const { ctx, p } = await open(b, { viewport: { width: 390, height: 844 }, phone: true });
    await p.goto(base + '/tienda.html'); await ready(p);
    check('8 dos productos por fila en teléfono', await p.evaluate(() => { const [a, c, d] = document.querySelectorAll('#productsGrid .celda'); return a.offsetTop === c.offsetTop && c.offsetLeft > a.offsetLeft && d.offsetTop > a.offsetTop; }));
    await p.click('.sm2-bottom-nav a[href="#carrito"]'); await sleep(450);
    check('8 «Carrito» de la barra inferior abre el carrito', (await p.getAttribute('#cartPanel', 'aria-hidden')) === 'false');
    await p.keyboard.press('Escape'); await sleep(300);
    await p.click('#menuToggle'); await sleep(400);
    check('8 el menú se abre y Escape lo cierra', (await p.getAttribute('#menuToggle', 'aria-expanded')) === 'true' && await p.isVisible('#mainNav a[href="index.html#cotizar"]'));
    await p.keyboard.press('Escape'); await sleep(350);
    check('8 el menú queda cerrado', (await p.getAttribute('#menuToggle', 'aria-expanded')) === 'false');
    await ctx.close();
  },
  /* 9. Movimiento reducido */
  async b => {
    const { ctx, p } = await open(b, { reducedMotion: 'reduce' });
    await p.goto(base + '/index.html'); await ready(p); await sleep(200);
    const run = await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running' && (a.effect?.getComputedTiming().duration || 0) > 10).map(a => a.animationName || a.transitionProperty));
    check('9 con «reducir movimiento» no corre ninguna animación', run.length === 0, run.join(','));
    await ctx.close();
  },
  /* 10. Sin desplazamiento horizontal en ninguna página de cliente */
  ...[[320, 640], [390, 844], [768, 1024], [1024, 768], [1920, 1080]].map(([w, h]) => async b => {
    const { ctx, p } = await open(b, { viewport: { width: w, height: h }, phone: w < 700, store: { 'solucar-cart-v3': '{"prod-01":2}' } });
    const malos = [];
    for (const f of ['index.html', 'tienda.html', 'pago.html', 'cuenta.html', 'seguimiento.html', 'pago-resultado.html', 'cotizacion-recibida.html', 'informacion-comercial.html', 'repuestos.html', 'repuestos-frenos.html']) {
      await p.goto(base + '/' + f); await sleep(350);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (ov > 0) malos.push(f + ' +' + ov);
    }
    check(`10 las 10 páginas de cliente caben a ${w} px`, malos.length === 0, malos.join(', '));
    await ctx.close();
  }),
];

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  const queue = [...groups];
  await Promise.all(Array.from({ length: 3 }, async () => { while (queue.length) { const g = queue.shift(); await g(b).catch(e => check('el grupo terminó sin interrumpirse', false, e.message.split('\n')[0])); } }));
  check('sin errores de JavaScript en las páginas', errors.length === 0, errors.join(' | '));
  await b.close();
  console.log(results.sort().join('\n')); console.log(`\n${results.length - FAILS}/${results.length} pruebas OK`); process.exit(FAILS ? 1 : 0);
})();
