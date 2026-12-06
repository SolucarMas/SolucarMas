// Compatibilidad formulario de cotización ↔ función enviar-cotizacion DESPLEGADA (código recuperado).
// El navegador real envía el formulario; la petición se reenvía al arnés Deno
// (supabase/tests/cotizacion_compat/harness.ts, puerto 8790), que ejecuta el código real con
// AutoRiesgo y Resend simulados. Requiere el sitio servido en 127.0.0.1:8765 y el arnés recién
// iniciado (guarda caché y límite por IP en memoria: reinícialo antes de cada corrida).
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
const H = 'http://127.0.0.1:8790';
let FAILS = 0; let IP = ''; const results = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SUPA_MOCK = `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from:()=>{const s={select:()=>s,eq:()=>s,in:()=>s,order:()=>s,limit:()=>s,maybeSingle:()=>s,then:(a,b)=>Promise.resolve({data:null,error:null}).then(a,b)};return s},rpc:async()=>({data:null,error:null})})};`;

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const pageErrors = []; const responses = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route('**/*', async r => {
    const u = r.request().url();
    const m = u.match(/\/functions\/v1\/(enviar-cotizacion|vehiculo-patente)/);
    if (m) {
      const req = r.request();
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' } });
      // Se reenvía tal cual, con el Origin de producción que la función exige.
      const res = await fetch(H + '/' + m[1], { method: req.method(), headers: { 'content-type': 'application/json', origin: 'https://solucarmas.cl', 'x-forwarded-for': IP }, body: req.postData() });
      const body = await res.text();
      if (m[1] === 'enviar-cotizacion') responses.push({ status: res.status, body: JSON.parse(body || '{}') });
      return r.fulfill({ status: res.status, body, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
    }
    if (u.startsWith(base)) return r.continue();
    if (u.includes('cdn.jsdelivr.net')) return r.fulfill({ body: SUPA_MOCK, contentType: 'application/javascript' });
    return r.abort();
  });
  const emails = async () => (await (await fetch(H + '/__emails')).json());
  const reset = () => fetch(H + '/__reset');

  async function send({ plate, desc, phone = '912345678', country = '+56', comuna = '', ip = '' }) {
    await reset(); responses.length = 0; IP = ip || ('198.51.100.' + Math.floor(Math.random() * 250));
    const p = await ctx.newPage(); p.on('pageerror', e => pageErrors.push(e.message)); p.on('popup', pp => pp.close().catch(() => {}));
    await p.goto(base + '/index.html'); await p.waitForTimeout(900);
    await p.fill('#quotePlate', plate); await p.waitForTimeout(1500);
    const shown = await p.evaluate(() => { const el = document.querySelector('#vehicleResult'); return el && !el.hidden ? el.innerText : ''; });
    await p.fill('#quoteDescription', desc); await p.fill('#quoteName', 'Prueba Compatibilidad');
    await p.fill('#quoteEmail', 'c' + Math.random().toString(36).slice(2, 7) + '@example.com');
    if (await p.locator('#quotePhoneCountry').count()) await p.selectOption('#quotePhoneCountry', country);
    await p.fill('#quotePhone', phone);
    if (comuna && await p.locator('#quoteTown').count()) await p.fill('#quoteTown', comuna);
    await p.click('.quote-submit'); await sleep(2500);
    const out = { shown, resp: responses.at(-1), ...(await emails()) };
    await p.close(); return out;
  }
  const internal = o => o.emails.find(e => e.to?.[0] === 'contacto@solucarmas.cl');
  const client = o => o.emails.find(e => e.to?.[0] !== 'contacto@solucarmas.cl');
  const rows = o => internal(o)?.text || '';
  const necesidad = o => (rows(o).match(/Necesidad \/ descripción: ([\s\S]*?)\nConsulta de datos/) || [])[1] || '';

  // A) Patente conocida: pantalla y correo muestran el mismo vehículo; sin datos del propietario.
  let o = await send({ plate: 'BBBB12', desc: 'Pastillas de freno delanteras', comuna: 'santiago' });
  check('A respuesta 200 ok:true', o.resp?.status === 200 && o.resp.body.ok === true, JSON.stringify(o.resp));
  check('A pantalla muestra Toyota Yaris 2018', /Toyota/.test(o.shown) && /Yaris/.test(o.shown) && /2018/.test(o.shown), o.shown);
  check('A correo interno con filas del servidor (Marca/Modelo/Año)', /Vehículo · Marca: Toyota/.test(rows(o)) && /Vehículo · Modelo: Yaris/.test(rows(o)) && /Vehículo · Año: 2018/.test(rows(o)));
  check('A la ficha de pantalla llega en la descripción', /\[Vehículo identificado automáticamente por patente\] Marca: Toyota · Modelo: Yaris · Año: 2018/.test(necesidad(o)), necesidad(o));
  check('A confirmación al cliente enviada', !!client(o) && o.resp.body.customer_email_sent === true);
  check('A comuna llega normalizada', /Comuna: Santiago/.test(rows(o)));
  check('A ningún dato del propietario en los correos', !/Persona Privada|11\.111/.test(JSON.stringify(o.emails)));
  check('A una sola consulta a AutoRiesgo por parte de enviar-cotizacion + una de la pantalla', o.lookups.length === 2, o.lookups.join(','));

  // B) Respuesta anidada en vehicle_data.data: ambas funciones leen lo mismo.
  o = await send({ plate: 'CCCC34', desc: 'Filtro de aceite' });
  check('B pantalla y correo coinciden (Kia Rio 2015)', /Kia/.test(o.shown) && /Rio/.test(o.shown) && /Vehículo · Marca: Kia/.test(rows(o)) && /Vehículo · Modelo: Rio/.test(rows(o)));
  check('B ningún dato del propietario', !/Otra Persona/.test(JSON.stringify(o.emails)) && !/Otra Persona/.test(o.shown));

  // C) Patente sin datos (404) y D) 422: la cotización igual se recibe.
  o = await send({ plate: 'DDDD56', desc: 'Ampolleta H4' });
  check('C sin datos: se recibe igual y el correo lo indica', o.resp?.body.ok === true && /AutoRiesgo no encontró información/.test(rows(o)));
  o = await send({ plate: 'EEEE78', desc: 'Correa de distribución' });
  check('D 422: se recibe igual', o.resp?.body.ok === true);

  // E) Descripción de 2.000 caracteres + ficha del vehículo: no supera el límite del servidor.
  o = await send({ plate: 'BBBB12', desc: 'x'.repeat(2000) });
  check('E 2.000 caracteres + ficha: aceptada (no 400)', o.resp?.status === 200, JSON.stringify(o.resp?.body));
  check('E la ficha no se perdió', /\[Vehículo identificado automáticamente por patente\]/.test(necesidad(o)));

  // F) Formatos de teléfono y patente antigua de 5 caracteres.
  for (const [phone, country] of [['+56 9 1234 5678', '+56'], ['09 1234 5678', '+56'], ['1123456789', '+54']]) {
    o = await send({ plate: 'DDDD56', desc: 'Prueba teléfono', phone, country });
    check('F teléfono «' + country + ' ' + phone + '» aceptado', o.resp?.body.ok === true && (country !== '+56' || /Teléfono: \+56 9 1234 5678\n/.test(rows(o))), JSON.stringify(o.resp?.body) + ' ' + (rows(o).match(/Teléfono: .*/) || [''])[0]);
  }
  o = await send({ plate: 'ABC12', desc: 'Patente antigua' });
  check('F patente ABC12 llega como ABC012', /Patente: ABC012/.test(rows(o)), (rows(o).match(/Patente: .*/) || [''])[0]);

  // G) Fase 1: límite persistente de envíos (5 cada 10 minutos por conexión).
  const seen = [];
  for (let i = 1; i <= 6; i++) { o = await send({ plate: 'DDDD56', desc: 'Límite ' + i + ' ' + Math.random(), ip: '203.0.113.50' }); seen.push(o.resp?.status); }
  check('G 5 cotizaciones pasan y la 6.ª recibe 429 sin enviar correos', seen.slice(0, 5).every(s => s === 200) && seen[5] === 429 && o.emails.length === 0, seen.join(','));
  o = await send({ plate: 'DDDD56', desc: 'Otra conexión', ip: '203.0.113.51' });
  check('G otra conexión no queda bloqueada', o.resp?.status === 200);

  await b.close();
  console.log(results.join('\n'));
  console.log('Errores JS de página:', pageErrors.length ? pageErrors : 'ninguno');
  console.log('TOTAL FALLOS:', FAILS);
})();
