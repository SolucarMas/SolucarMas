// Uso: deno run -A test.ts <ruta a supabase/functions/webpay/index.ts>
import { handler, pool, tbkState } from './harness.ts';
await import(new URL(Deno.args[0], 'file://' + Deno.cwd() + '/').href);
let fails = 0; const ok = (n: string, c: boolean, x = '') => { console.log((c ? 'PASS' : 'FAIL') + ': ' + n + (x ? ' — ' + x : '')); if (!c) fails++; };
const q = async (sql: string, v: unknown[] = []) => (await pool.query(sql, v)).rows;
const stock = async (id: string) => (await q('select stock from public.store_products where id=$1', [id]))[0].stock;
const FN = 'https://test.supabase.co/functions/v1/webpay';
const customer = { nombre: 'Cliente Prueba', correo: 'c@example.com', telefono: '+56 9 1234 5678', comuna: 'Santiago', region: 'Metropolitana', calle: 'Calle', numero: '1', receptor: 'Cliente' };
const start = (items: { id: string; qty: number; expectedPrice: number }[]) => handler(new Request(FN + '?accion=iniciar', { method: 'POST', headers: { origin: 'https://solucarmas.cl', 'content-type': 'application/json' }, body: JSON.stringify({ customer, deliveryConsent: true, coupon: '', expectedDiscount: 0, items }) }));
const ret = (body: string) => handler(new Request(FN + '?accion=retorno', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body }));
const order = async (id: string) => (await q('select status,stock_reservation,inventory_status,finalized_at,token_ws,buy_order,session_id from public.webpay_orders where id=$1', [id]))[0];

await q('truncate public.webpay_orders cascade'); await q('delete from public.store_products');
await q(`insert into public.store_products(id,name,price_clp,active,stock) values ('ultimo','Filtro última unidad',1000,true,1),('aceite','Aceite',2000,true,5),('pastilla','Pastillas',3000,true,1)`);

console.log('--- 1. Dos clientes inician el pago de la última unidad a la vez');
const [r1, r2] = await Promise.all([start([{ id: 'ultimo', qty: 1, expectedPrice: 1000 }]), start([{ id: 'ultimo', qty: 1, expectedPrice: 1000 }])]);
const b1 = await r1.json(), b2 = await r2.json();
const codes = [r1.status, r2.status].sort().join(',');
ok('uno obtiene Transbank y el otro 409 (sin cobro)', codes === '200,409', codes + ' ' + JSON.stringify([b1.error, b2.error]));
ok('stock de la última unidad queda en 0 (reservada)', (await stock('ultimo')) === 0);
const win = b1.ok ? b1 : b2;
ok('el pedido ganador quedó pending con reserva held', JSON.stringify(await order(win.pedido)).includes('"status":"pending","stock_reservation":"held"'));
ok('se llamó a sm_reserve_order_stock antes de Transbank', tbkState.rpcs.includes('sm_reserve_order_stock'));

console.log('--- 2. Pago autorizado y retorno repetido');
let res = await ret('token_ws=' + win.token);
ok('retorno redirige al resultado', res.status === 303);
let o = await order(win.pedido);
ok('pedido autorizado, inventario ok, reserva consumida', o.status === 'authorized' && o.inventory_status === 'ok' && o.stock_reservation === 'consumed', JSON.stringify(o));
ok('stock sigue en 0 (un solo descuento)', (await stock('ultimo')) === 0);
ok('se enviaron los 2 correos de venta (outbox)', tbkState.mails === 2, 'correos=' + tbkState.mails);
await ret('token_ws=' + win.token);
ok('retorno repetido no cambia stock ni reenvía', (await stock('ultimo')) === 0 && tbkState.mails === 2);
const est = await (await handler(new Request(FN + '?accion=estado&pedido=' + win.pedido, { headers: { origin: 'https://solucarmas.cl' } }))).json();
ok('acción estado sigue funcionando', est.ok === true && est.estado === 'authorized');

console.log('--- 3. Carrito con varias líneas y una sin stock suficiente');
const before = [await stock('aceite'), await stock('pastilla')];
res = await start([{ id: 'aceite', qty: 2, expectedPrice: 2000 }, { id: 'pastilla', qty: 2, expectedPrice: 3000 }]);
ok('rechazado con 409', res.status === 409, (await res.json()).error);
ok('ninguna línea descontada', JSON.stringify([await stock('aceite'), await stock('pastilla')]) === JSON.stringify(before));

console.log('--- 4. Pago anulado por el cliente (TBK_TOKEN)');
let b = await (await start([{ id: 'aceite', qty: 2, expectedPrice: 2000 }])).json();
ok('reserva descuenta 2', (await stock('aceite')) === 3);
await ret('TBK_TOKEN=' + b.token + '&TBK_ORDEN_COMPRA=x&TBK_ID_SESION=y');
o = await order(b.pedido);
ok('anulado libera la reserva', o.status === 'aborted' && o.stock_reservation === 'released' && (await stock('aceite')) === 5, JSON.stringify(o));
await ret('TBK_TOKEN=' + b.token);
ok('anulación repetida no suma de nuevo', (await stock('aceite')) === 5);

console.log('--- 5. Pago rechazado por el banco');
b = await (await start([{ id: 'aceite', qty: 1, expectedPrice: 2000 }, { id: 'pastilla', qty: 1, expectedPrice: 3000 }])).json();
tbkState.commit[b.token] = 'FAILED';
await ret('token_ws=' + b.token);
o = await order(b.pedido);
ok('rechazado libera todas las líneas', o.status === 'rejected' && o.stock_reservation === 'released' && (await stock('aceite')) === 5 && (await stock('pastilla')) === 1, JSON.stringify(o));

console.log('--- 6. Transbank falla al crear la transacción');
tbkState.failCreate = true;
res = await start([{ id: 'aceite', qty: 1, expectedPrice: 2000 }]);
const failed = (await q(`select id,status,stock_reservation from public.webpay_orders order by created_at desc limit 1`))[0];
ok('502 sin cobro y reserva liberada', res.status === 502 && failed.status === 'failed' && failed.stock_reservation === 'released' && (await stock('aceite')) === 5, JSON.stringify(failed));
tbkState.failCreate = false;

console.log('--- 7. Acciones intactas');
const sp = await handler(new Request(FN + '?accion=seguimiento-publico', { method: 'POST', headers: { origin: 'https://solucarmas.cl' }, body: JSON.stringify({ key: 'no-uuid' }) }));
ok('seguimiento-publico responde (400 con clave inválida)', sp.status === 400);
const nf = await handler(new Request(FN + '?accion=otra', { headers: { origin: 'https://solucarmas.cl' } }));
ok('ruta desconocida 404', nf.status === 404);

console.log('--- 8. FASE 1: reservas vencidas con pago en curso (se verifica con Transbank)');
await q(`update public.store_products set stock=5 where id='aceite'`);
const mkPending = async () => await (await start([{ id: 'aceite', qty: 1, expectedPrice: 2000 }])).json();
const p1 = await mkPending(), p2 = await mkPending(), p3 = await mkPending(), p4 = await mkPending();
ok('4 pagos pendientes reservan 4 unidades', (await stock('aceite')) === 1);
await q(`update public.store_stock_reservations set expires_at=now()-interval '1 minute' where order_id = any($1)`, [[p1.pedido, p2.pedido, p3.pedido, p4.pedido]]);
ok('la base ya NO libera por vencimiento un pago enviado a Transbank', (await q('select public.sm_release_expired_stock() as n'))[0].n === 0 && (await stock('aceite')) === 1);
tbkState.commit[p1.token] = 'INITIALIZED';   // el cliente nunca pagó
tbkState.getHttp[p2.token] = 422;            // token vencido en Transbank
tbkState.commit[p3.token] = 'AUTHORIZED';    // el banco autorizó y el retorno nunca llegó
tbkState.getHttp[p4.token] = 503;            // Transbank no responde
const sw = await handler(new Request(FN + '?accion=mantenimiento', { method: 'POST', headers: { 'x-sm-mantenimiento': 'x' } }));
ok('ruta de mantenimiento oculta sin secreto configurado', sw.status === 404);
Deno.env.set('WEBPAY_MAINTENANCE_SECRET', 'secreto-de-prueba-con-24-caracteres-o-mas');
ok('secreto incorrecto rechazado', (await handler(new Request(FN + '?accion=mantenimiento', { method: 'POST', headers: { 'x-sm-mantenimiento': 'malo' } }))).status === 401);
const mres = await (await handler(new Request(FN + '?accion=mantenimiento', { method: 'POST', headers: { 'x-sm-mantenimiento': 'secreto-de-prueba-con-24-caracteres-o-mas' } }))).json();
ok('mantenimiento revisa 4, libera 2 y deja 1 en revisión', mres.revisados === 4 && mres.liberados === 2 && mres.revision === 1, JSON.stringify(mres));
const s1 = await order(p1.pedido), s2 = await order(p2.pedido), s3 = await order(p3.pedido), s4 = await order(p4.pedido);
ok('sin pago (INITIALIZED) → aborted + liberado', s1.status === 'aborted' && s1.stock_reservation === 'released', JSON.stringify(s1));
ok('token vencido (422) → aborted + liberado', s2.status === 'aborted' && s2.stock_reservation === 'released');
ok('AUTHORIZED → review con la reserva intacta', s3.status === 'review' && s3.stock_reservation === 'held', JSON.stringify(s3));
ok('Transbank caído → no se toca nada', s4.status === 'pending' && s4.stock_reservation === 'held');
ok('stock: solo vuelven las 2 unidades sin pago', (await stock('aceite')) === 3);
const late = await ret('token_ws=' + p1.token);
ok('retorno tardío de un pedido abortado no confirma ni cobra', late.status === 303 && (await order(p1.pedido)).status === 'aborted' && (await stock('aceite')) === 3);
const mails0 = tbkState.mails;
delete tbkState.getHttp[p4.token]; tbkState.commit[p4.token] = 'INITIALIZED';
await handler(new Request(FN + '?accion=mantenimiento', { method: 'POST', headers: { 'x-sm-mantenimiento': 'secreto-de-prueba-con-24-caracteres-o-mas' } }));
ok('en la siguiente pasada, con Transbank de vuelta, se libera el restante', (await order(p4.pedido)).stock_reservation === 'released' && (await stock('aceite')) === 4 && tbkState.mails === mails0);

console.log('--- 9. FASE 1: límite de intentos de pago por conexión');
const ipStart = () => handler(new Request(FN + '?accion=iniciar', { method: 'POST', headers: { origin: 'https://solucarmas.cl', 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.7' }, body: JSON.stringify({ customer, deliveryConsent: true, coupon: '', expectedDiscount: 0, items: [{ id: 'nadie', qty: 1, expectedPrice: 1 }] }) }));
const statuses: number[] = []; for (let i = 0; i < 13; i++) statuses.push((await ipStart()).status);
ok('12 intentos pasan al validador y el 13.º recibe 429', statuses.slice(0, 12).every(s => s !== 429) && statuses[12] === 429, statuses.join(','));
const other = await handler(new Request(FN + '?accion=iniciar', { method: 'POST', headers: { origin: 'https://solucarmas.cl', 'content-type': 'application/json', 'x-forwarded-for': '198.51.100.9' }, body: '{}' }));
ok('otra conexión no queda bloqueada', other.status !== 429);
ok('la base guardó el hash SHA-256 de la conexión, no la IP', (await q(`select count(*)::int as n from public.sm_rate_limits where bucket='webpay-iniciar' and key_hash=encode(sha256(convert_to('webpay-iniciar|203.0.113.7','UTF8')),'hex')`))[0].n === 1 && (await q(`select count(*)::int as n from public.sm_rate_limits where key_hash ~ '[.]'`))[0].n === 0);

console.log('TOTAL FALLOS: ' + fails);
await pool.end();
Deno.exit(fails ? 1 : 0);
