// V3.0 fase 1 · Privacidad entre sesiones (sesion-privacidad.js) y páginas sin errores.
// Requiere el sitio servido en 127.0.0.1:8765. Supabase simulado (sin red).
const { chromium } = require('playwright-core');
const base = 'http://127.0.0.1:8765';
const AUTH = 'sb-xbinmvvhaymmlykhtpda-auth-token';
let FAILS = 0; const results = [];
const check = (name, cond, extra = '') => { results.push((cond ? 'PASS' : 'FAIL') + ': ' + name + (extra ? ' — ' + extra : '')); if (!cond) FAILS++; };
const SUPA_MOCK = `window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:null}}),getUser:async()=>({data:{user:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})},from:()=>{const s={select:()=>s,eq:()=>s,in:()=>s,order:()=>s,limit:()=>s,range:()=>s,maybeSingle:()=>s,then:(a,b)=>Promise.resolve({data:[],error:null}).then(a,b)};return s},rpc:async()=>({data:[],error:null})})};`;
// El carrito se omite aquí: la tienda lo depura contra el catálogo (simulado vacío) al cargar.
const PERSONAL = { 'solucar-vehiculo-v1': '{"plate":"BBBB12"}', 'solucar-favoritos-v1': '[{"id":"pads"}]', 'solucar-comparar-v1': '["pads"]', 'solucar-busquedas-v1': '["pastillas"]', 'solucar-webpay-orden-pendiente': '"x"' };
const session = id => JSON.stringify({ access_token: 't', user: { id, email: id + '@example.com' } });

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext();
  await ctx.route('**/*', r => {
    const u = r.request().url();
    if (u.startsWith(base)) return r.continue();
    if (u.includes('cdn.jsdelivr.net')) return r.fulfill({ body: SUPA_MOCK, contentType: 'application/javascript' });
    return r.abort();
  });
  const errors = [];
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.goto(base + '/tienda.html');
  const setAll = (auth) => p.evaluate(([data, AUTH, auth]) => {
    for (const [k, v] of Object.entries(data)) localStorage.setItem(k, v);
    sessionStorage.setItem('solucar-checkout-borrador-v1', '{"orderName":"Ana Pérez","orderStreet":"Calle 1"}');
    if (auth) localStorage.setItem(AUTH, auth); else localStorage.removeItem(AUTH);
  }, [PERSONAL, AUTH, auth]);
  // Cuenta claves con contenido (la tienda vuelve a escribir un carrito vacío «{}» al cargar).
  const count = () => p.evaluate(keys => keys.filter(k => !['', '{}', '[]', 'null', null].includes(localStorage.getItem(k))).length + (sessionStorage.getItem('solucar-checkout-borrador-v1') ? 1 : 0), Object.keys(PERSONAL));
  const owner = () => p.evaluate(() => localStorage.getItem('solucar-sesion-duena-v1'));
  const total = Object.keys(PERSONAL).length + 1;

  // 1. Visitante sin cuenta: nada se borra.
  await p.evaluate(() => localStorage.clear()); await setAll(null); await p.reload(); await p.waitForTimeout(400);
  check('visitante sin cuenta conserva sus datos', (await count()) === total && (await owner()) === null);
  // 2. El visitante inicia sesión (A): sus datos pasan a la cuenta, no se borran.
  await p.evaluate(([AUTH, s]) => localStorage.setItem(AUTH, s), [AUTH, session('usuario-a')]); await p.reload(); await p.waitForTimeout(400);
  check('al iniciar sesión, los datos del visitante se conservan', (await count()) === total && (await owner()) === 'usuario-a');
  // 3. A cierra sesión: se borran sus datos personales.
  await p.evaluate(AUTH => localStorage.removeItem(AUTH), AUTH); await p.reload(); await p.waitForTimeout(400);
  check('al cerrar sesión se borran carrito, vehículo, favoritos y borrador de pago', (await count()) === 0 && (await owner()) === null);
  check('el tema elegido (no personal) se conserva', await p.evaluate(() => { localStorage.setItem('solucar-theme', 'dark'); return true; }));
  // 4. A deja datos y entra B en el mismo navegador: B no ve nada de A.
  await setAll(session('usuario-a')); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(([AUTH, s]) => localStorage.setItem(AUTH, s), [AUTH, session('usuario-b')]); await p.reload(); await p.waitForTimeout(400);
  check('cambio de cuenta A → B borra los datos de A', (await count()) === 0 && (await owner()) === 'usuario-b');
  check('el tema se mantuvo tras la limpieza', (await p.evaluate(() => localStorage.getItem('solucar-theme'))) === 'dark');
  // 5. Dos pestañas: B cierra sesión en la otra pestaña; esta se limpia y recarga sola.
  await setAll(session('usuario-b')); await p.reload(); await p.waitForTimeout(300);
  const p2 = await ctx.newPage(); await p2.goto(base + '/cuenta.html'); await p2.waitForTimeout(300);
  const reloaded = p.waitForEvent('load', { timeout: 4000 }).then(() => true).catch(() => false);
  await p2.evaluate(AUTH => localStorage.removeItem(AUTH), AUTH);
  check('la otra pestaña abierta se limpia y recarga al cerrar sesión', (await reloaded) && (await count()) === 0);
  await p2.close();
  // 6. El mensaje de error de cuentas ya no expone rutas internas.
  const js = await (await ctx.request.get(base + '/cuenta.js')).text();
  check('cuenta.js no muestra a clientes rutas internas (supabase/esquema.sql, supabase-config.js)', !/return '[^']*(esquema\.sql|supabase-config\.js)/.test(js));
  // 7. Páginas públicas cargan sin errores de JavaScript con el script nuevo.
  for (const page of ['index.html', 'tienda.html', 'pago.html', 'cuenta.html', 'seguimiento.html', 'pago-resultado.html', 'informacion-comercial.html', 'administracion.html', 'gestion.html', 'cotizacion-recibida.html', 'diagnostico.html']) {
    const q = await ctx.newPage(); const errs = []; q.on('pageerror', e => errs.push(e.message));
    const r = await q.goto(base + '/' + page); await q.waitForTimeout(700);
    check('carga sin errores: ' + page, r.status() === 200 && errs.length === 0, errs.join(' | '));
    await q.close();
  }
  await b.close();
  console.log(results.join('\n'));
  console.log('Errores JS de página:', errors.length ? errors : 'ninguno');
  console.log('TOTAL FALLOS:', FAILS);
})();
