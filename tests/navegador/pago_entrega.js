// Pago · Entrega (2026-12-30): la comuna corrige la región, los avisos dicen qué hacer y el total incluye el envío.
// Caso de origen: el autocompletado del navegador dejaba «Magallanes» con «Maipú» y el envío quedaba «Por calcular».
// Todo SIMULADO (sin red real, sin cobros). Requiere el sitio en 127.0.0.1:8765 y playwright-core.
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
let FAILS = 0; const results = [], errors = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const RM = 'Metropolitana de Santiago', MAG = 'Magallanes y de la Antártica Chilena';
const REGIONS = { [RM]: ['Maipú', 'Santiago', 'San Pedro', 'Tiltil'], 'Valparaíso': ['Valparaíso', 'Viña del Mar'], 'Biobío': ['Concepción', 'San Pedro de la Paz'], [MAG]: ['Punta Arenas', 'Natales'] };
const COVERED = Object.values(REGIONS).flat().filter(c => c !== 'Tiltil'); // Tiltil existe, pero la tienda no la cubre
const ITEMS = [{ id: 'pads', name: 'Pastillas de freno delanteras', category: 'Frenos', price_clp: 27900, image_path: null, active: true }, { id: 'oil-5w30', name: 'Aceite de motor sintético 5W-30', category: 'Lubricantes', price_clp: 29900, image_path: null, active: true }];
const FEE = 5400, SUBTOTAL = 27900 + 3 * 29900;
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
const SUPA = `(()=>{const chain=()=>{const s={};for(const k of ['select','eq','in','order','limit','maybeSingle','single'])s[k]=()=>s;s.then=(a,b)=>Promise.resolve({data:null,error:null}).then(a,b);return s};
window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:chain,rpc:n=>{const r=Promise.resolve(n==='sm_ops_public_settings'?{data:{enabled:true,min_days:1,max_days:3,communes:${JSON.stringify(COVERED)}},error:null}:{data:0,error:null});r.abortSignal=()=>r;return r}})}})()`;

async function open(b, { phone = false, width, modo = 'prueba' } = {}) {
  const ctx = await b.newContext({ viewport: phone ? { width: width || 390, height: 844 } : { width: 1440, height: 1000 }, hasTouch: phone, isMobile: phone });
  const sent = { quotes: [], start: null, bank: null };
  await ctx.route('**/*', r => {
    const q = r.request(), u = q.url();
    if (u.startsWith(base)) return r.continue();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: H });
    if (u.includes('cdn.jsdelivr.net')) return r.fulfill({ body: SUPA, contentType: 'application/javascript' });
    if (u.includes('rest/v1/store_products')) return r.fulfill({ headers: H, json: ITEMS });
    if (u.includes('metodos-envio')) return r.fulfill({ headers: H, json: { ok: true, modoPago: modo, rmOpen: true, msToCutoff: 3600000, msToMidnight: 7200000, regions: REGIONS } });
    if (u.includes('cotizar-envio')) {
      const d = JSON.parse(q.postData()); sent.quotes.push(d);
      return r.fulfill({ headers: H, json: d.method === 'retiro' ? { ok: true, fee: 0, terms: 'Retira tu pedido cuando confirmemos que está listo.', rmOpen: true } : d.method === 'solucar_rm' ? { ok: true, fee: 3990, window: '2026-12-30', rmOpen: true } : { ok: true, fee: FEE, size: 'L', packages: [{ size: 'L', fee: FEE }], rmOpen: true } });
    }
    if (u.includes('accion=iniciar')) { sent.start = JSON.parse(q.postData()); return r.fulfill({ headers: H, json: { ok: true, url: 'https://webpay3gint.transbank.cl/webpayserver/initTransaction', token: 'e'.repeat(64), pedido: '11111111-1111-4111-8111-111111111111' } }); }
    if (u.includes('webpay3gint.transbank.cl')) { sent.bank = q.postData(); return r.fulfill({ contentType: 'text/html', body: '<title>Banco simulado</title>' }); }
    return r.abort();
  });
  await ctx.addInitScript(() => localStorage.setItem('solucar-cart-v3', JSON.stringify({ pads: 1, 'oil-5w30': 3 })));
  const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/pago.html'); await p.waitForSelector('.pay-item'); await p.waitForFunction(() => !document.querySelector('#shipRM').disabled);
  return { ctx, p, sent };
}
const state = p => p.evaluate(() => ({ region: orderRegion.value, comuna: orderTown.value, ayuda: townHelp.hidden ? '' : townHelp.textContent, boton: townFix.hidden ? '' : townFix.textContent, envio: feeAmount.textContent, total: finalTotal.textContent, nota: shippingPayment.textContent }));
const priced = p => p.waitForFunction(() => /^\$/.test(document.querySelector('#finalTotal').textContent)).then(() => true, () => false);
const leave = p => p.locator('#orderStreet').focus();
const clp = n => '$' + n.toLocaleString('es-CL');
/* Autocompletado REAL de Chrome (protocolo de depuración). Si la versión instalada no lo admite, se imitan sus eventos. */
async function autofill(ctx, p, region) {
  try {
    const cdp = await ctx.newCDPSession(p); await cdp.send('Autofill.enable');
    const { root } = await cdp.send('DOM.getDocument'), { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#orderName' });
    const { node } = await cdp.send('DOM.describeNode', { nodeId }); await p.click('#orderName');
    await cdp.send('Autofill.trigger', { fieldId: node.backendNodeId, address: { fields: [['NAME_FULL', 'Persona de Prueba'], ['EMAIL_ADDRESS', 'prueba@example.com'], ['PHONE_HOME_WHOLE_NUMBER', '+56912345678'], ['ADDRESS_HOME_COUNTRY', 'CL'], ['ADDRESS_HOME_STATE', region], ['ADDRESS_HOME_CITY', 'Maipú']].map(([name, value]) => ({ name, value })) } });
    await p.waitForFunction(() => document.querySelector('#orderTown').value === 'Maipú', null, { timeout: 2500 });
    return 'Chrome';
  } catch {
    await p.evaluate(r => { const fire = n => ['input', 'change'].forEach(t => n.dispatchEvent(new Event(t, { bubbles: true }))); const o = [...orderRegion.options].find(x => x.text === r || x.value.startsWith(r)); if (o && r) { orderRegion.value = o.value; orderRegion.matches = () => true; fire(orderRegion); } orderTown.value = 'Maipú'; fire(orderTown); }, region);
    return 'imitado';
  }
}

const groups = [
  /* 1. Autocompletado del navegador */
  ...['Región Metropolitana de Santiago', 'Magallanes', 'RM', ''].map(region => async b => {
    const { ctx, p, sent } = await open(b); await p.click('label:has(#shipBlue)');
    const how = await autofill(ctx, p, region), ok = await priced(p), s = await state(p);
    check(`1 autocompletado con región «${region || 'vacía'}» y comuna Maipú: queda la Región Metropolitana y se calcula el envío (${how})`, ok && s.region === RM && s.envio === clp(FEE) && s.total === clp(SUBTOTAL + FEE) && !s.ayuda, JSON.stringify(s));
    check(`1 autocompletado «${region || 'vacía'}»: el servidor recibe la región y la comuna correctas`, sent.quotes.at(-1)?.region === RM && sent.quotes.at(-1)?.town === 'Maipú');
    await ctx.close();
  }),
  /* 2. Escribir la comuna sin región, y no molestar mientras se escribe */
  async b => {
    const { ctx, p } = await open(b); await p.click('label:has(#shipBlue)');
    check('2 antes de escribir, el resumen dice qué falta', /Elige tu comuna/.test((await state(p)).nota));
    await p.locator('#orderTown').pressSequentially('punta'); let s = await state(p);
    check('2 mientras se escribe la comuna no aparece un error', !s.ayuda, s.ayuda);
    check('2 sin región elegida se sugieren todas las comunas cubiertas', (await p.$$('#comunasPago option')).length === COVERED.length);
    await p.locator('#orderTown').pressSequentially(' arenas'); await leave(p); await priced(p); s = await state(p);
    check('2 «punta arenas» elige sola la región de Magallanes', s.region === MAG && s.envio === clp(FEE), JSON.stringify(s)); await ctx.close();
  },
  /* 3. La región que eligió el comprador no se cambia sin preguntar */
  async b => {
    const { ctx, p } = await open(b); await p.click('label:has(#shipBlue)');
    await p.selectOption('#orderRegion', 'Biobío'); await p.fill('#orderTown', 'Maipú'); await leave(p); let s = await state(p);
    check('3 región elegida a mano y comuna de otra: se avisa y se ofrece el cambio', s.region === 'Biobío' && s.ayuda === 'Maipú no es de la región elegida.' && s.boton === 'Cambiar a Región Metropolitana de Santiago', JSON.stringify(s));
    await p.click('#townFix'); await priced(p); s = await state(p);
    check('3 un clic corrige la región y calcula el envío', s.region === RM && s.envio === clp(FEE) && !s.ayuda && !s.boton, JSON.stringify(s));
    await p.selectOption('#orderRegion', 'Biobío'); await p.fill('#orderTown', 'San Pedro'); await leave(p); s = await state(p);
    check('3 «San Pedro» en Biobío no salta a la Región Metropolitana: pide la comuna completa', s.region === 'Biobío' && s.ayuda === 'Escribe la comuna completa: San Pedro de la Paz.', JSON.stringify(s)); await ctx.close();
  },
  /* 4. Despacho propio, comuna sin cobertura y comuna inexistente */
  async b => {
    const { ctx, p } = await open(b); await p.click('label:has(#shipRM)');
    await p.fill('#orderTown', 'viña del mar'); await leave(p); let s = await state(p);
    check('4 despacho RM con comuna de otra región: explica y ofrece Blue Express', s.ayuda === 'Este despacho es solo para la Región Metropolitana.' && s.boton === 'Enviar a Viña del Mar por Blue Express', JSON.stringify(s));
    await p.click('#townFix'); await priced(p); s = await state(p);
    check('4 el botón cambia a Blue Express con la región correcta', await p.isChecked('#shipBlue') && s.region === 'Valparaíso' && s.envio === clp(FEE), JSON.stringify(s));
    await p.fill('#orderTown', 'Tiltil'); await leave(p); s = await state(p);
    check('4 comuna que la tienda no cubre: lo dice y da otra salida', /Por ahora no enviamos a esa comuna/.test(s.ayuda) && !s.boton, s.ayuda);
    await p.fill('#orderTown', 'Comuna inventada'); await leave(p); s = await state(p);
    check('4 comuna inexistente: pide elegir una de la lista', s.ayuda === 'No encontramos esa comuna. Elige una de la lista.', s.ayuda);
    await p.click('label:has(#shipPickup)'); await priced(p); s = await state(p);
    check('4 retiro en tienda: sin avisos de comuna y sin costo', !s.ayuda && !s.boton && s.envio === 'Gratis' && s.total === clp(SUBTOTAL), JSON.stringify(s)); await ctx.close();
  },
  /* 5. Lo que se envía a Webpay */
  async b => {
    const { ctx, p, sent } = await open(b); await p.click('label:has(#shipBlue)'); await autofill(ctx, p, 'Magallanes'); await priced(p);
    await p.fill('#orderName', 'Persona de Prueba'); await p.fill('#orderEmail', 'prueba@example.com'); await p.fill('#orderPhone', '912345678');
    await p.fill('#orderStreet', 'Los Aromos'); await p.fill('#orderNumber', '123'); await p.check('#purchaseConsent');
    check('5 con todo completo, el botón de pago se habilita', await p.isEnabled('.pay-submit'));
    await p.click('.pay-submit'); await p.waitForURL('**/webpay3gint.transbank.cl/**').catch(() => {});
    const d = sent.start || {};
    check('5 el pedido lleva la entrega y el total que vio el comprador', d.customer?.metodo_envio === 'blue' && d.customer?.region === RM && d.customer?.comuna === 'Maipú' && d.expectedShipping === FEE && d.expectedTotal === SUBTOTAL + FEE && d.deliveryConsent === true, JSON.stringify({ ...d, customer: { region: d.customer?.region, comuna: d.customer?.comuna, metodo: d.customer?.metodo_envio } }).slice(0, 260));
    check('5 el navegador entrega el token a la página de Transbank', /token_ws=e{64}/.test(sent.bank || '')); await ctx.close();
  },
  /* 6. El aviso de prueba depende del modo que informa el servidor */
  async b => { for (const [modo, visible] of [['prueba', true], ['produccion', false]]) { const { ctx, p } = await open(b, { modo }); check(`6 servidor en «${modo}»: el aviso de prueba ${visible ? 'se muestra' : 'no aparece'}`, await p.isVisible('#testMode') === visible); await ctx.close(); } },
  /* 7. Teléfono */
  ...[390, 320].map(width => async b => {
    const { ctx, p } = await open(b, { phone: true, width }); await p.click('label:has(#shipBlue)'); await p.selectOption('#orderRegion', 'Biobío'); await p.fill('#orderTown', 'Maipú'); await leave(p);
    const m = await p.evaluate(() => ({ exceso: document.documentElement.scrollWidth - document.documentElement.clientWidth, alto: Math.round(townFix.getBoundingClientRect().height) }));
    check(`7 a ${width} px el aviso y el botón caben sin desplazamiento horizontal`, m.exceso <= 0 && m.alto >= 24, JSON.stringify(m)); await ctx.close();
  }),
];

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  let next = 0; const worker = async () => { while (next < groups.length) { const g = groups[next++]; try { await g(b); } catch (e) { check('grupo ' + groups.indexOf(g) + ' terminó sin excepción', false, e.message.split('\n')[0]); } } };
  await Promise.all([worker(), worker(), worker()]); await b.close();
  check('sin errores de JavaScript', !errors.length, errors.slice(0, 3).join(' | '));
  console.log(results.sort().join('\n')); console.log(`\n${results.length - FAILS} de ${results.length} comprobaciones bien`); process.exit(FAILS ? 1 : 0);
})();
