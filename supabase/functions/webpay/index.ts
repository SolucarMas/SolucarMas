// SOLUCAR MÁS | Webpay Plus (Transbank API v1.2)
// Supabase Edge Function pública: desplegar con --no-verify-jwt para aceptar el retorno de Transbank.
// La llave de producción y la service_role nunca se envían al navegador.
// RESERVA-STOCK (06-12-2026): requiere supabase/sql/20261206_reserva_stock.sql aplicado ANTES de desplegar.
//   iniciar → sm_reserve_order_stock (todo o nada) antes de crear la transacción en Transbank.
//   rechazo / anulación / error al crear → sm_release_order_stock (idempotente).
//   pago autorizado → sm_finalize_reserved_sale (consume la reserva y llama a finalize_webpay_sale sin doble descuento).
// PAGOS-PENDIENTES (07-12-2026, V3.0 fase 1): requiere supabase/sql/20261207_reserva_pagos_pendientes.sql.
//   Una reserva vencida de un pedido que YA fue a Transbank solo se libera si el banco confirma que no hubo pago.
// LIMITE-SOLICITUDES (07-12-2026): requiere supabase/sql/20261207_limite_solicitudes.sql (si falta, no limita).
import { createClient } from 'npm:@supabase/supabase-js@2';

type Item = { id: string; nombre: string; cantidad: number; precio: number; subtotal: number };
type Order = {
  id: string; buy_order: string; session_id: string; token_ws: string | null;
  amount_clp: number; status: string; items: Item[]; environment: string;
  updated_at: string; finalized_at: string | null; fulfillment_status: string; tracking: string | null;
  tracking_key: string; discount_clp?: number; coupon_code?: string | null; user_id: string | null; customer: Record<string,string>; tbk_response: Record<string,unknown> | null; inventory_status: string;
};
const env = (name: string) => Deno.env.get(name)?.trim() || '';
const site = env('WEBPAY_SITE_URL') || 'https://solucarmas.cl';
const siteOrigin = new URL(site).origin;
const supabaseUrl = env('SUPABASE_URL');
const supabaseKey = env('SUPABASE_SERVICE_ROLE_KEY');
const admin = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
const environment = env('WEBPAY_ENV') === 'production' ? 'production' : 'integration';
const host = environment === 'production'
  ? 'https://webpay3g.transbank.cl'
  : 'https://webpay3gint.transbank.cl';
const transactionUrl = `${host}/rswebpaytransaction/api/webpay/v1.2/transactions`;
const commerceCode = env('WEBPAY_COMMERCE_CODE');
const apiKey = env('WEBPAY_API_KEY');
const headersTBK = {
  'Tbk-Api-Key-Id': commerceCode,
  'Tbk-Api-Key-Secret': apiKey,
  'Content-Type': 'application/json',
};
const json = (data: unknown, status = 200, extra: HeadersInit = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
});
const allowedOrigins = new Set([siteOrigin, 'https://www.solucarmas.cl','https://solucarmas.cl']);
if (environment !== 'production') { allowedOrigins.add('http://localhost:5500'); allowedOrigins.add('http://127.0.0.1:5500'); }
const cors = (request: Request): HeadersInit => {
  const origin = request.headers.get('origin') || '';
  return allowedOrigins.has(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info', Vary: 'Origin' }
    : { Vary: 'Origin' };
};
const uuidOk = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const tokenOk = (s: string) => /^[a-zA-Z0-9._-]{20,256}$/.test(s);
const orderOk = (s: string) => /^[a-zA-Z0-9-]{5,26}$/.test(s);
const plain = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const approved = (result: Record<string, unknown>, row: Order) =>
  result.status === 'AUTHORIZED' && result.response_code === 0 &&
  result.buy_order === row.buy_order && result.session_id === row.session_id &&
  Number(result.amount) === row.amount_clp;
const responseSubset = (r: Record<string, unknown>) => ({
  status: r.status, response_code: r.response_code, buy_order: r.buy_order,
  session_id: r.session_id, amount: r.amount, authorization_code: r.authorization_code,
  transaction_date: r.transaction_date, payment_type_code: r.payment_type_code,
  installments_number: r.installments_number, vci: r.vci,
  // Los únicos dígitos de tarjeta admitidos son los últimos que entregue Transbank (dato enmascarado).
  card_detail: { card_number: (r.card_detail as Record<string, unknown> | undefined)?.card_number ?? null },
});
async function tbk(method: string, url: string, payload?: unknown) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 14000);
  try {
    const res = await fetch(url, {
      method, headers: headersTBK, body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Transbank HTTP ${res.status}`);
    return body as Record<string, unknown>;
  } finally { clearTimeout(timeout); }
}
async function fetchOrder(column: 'id' | 'token_ws' | 'buy_order', value: string): Promise<Order | null> {
  const { data, error } = await admin.from('webpay_orders').select('id,buy_order,session_id,token_ws,amount_clp,status,items,environment,updated_at,finalized_at,fulfillment_status,tracking,tracking_key,discount_clp,coupon_code,user_id,customer,tbk_response,inventory_status').eq(column, value).maybeSingle();
  if (error) throw error;
  return (data as Order | null);
}
// RESERVA-STOCK: devuelve las unidades reservadas si el pago no se concretó. La base solo libera
// pedidos creating/pending/aborted/failed/rejected y nunca dos veces (estado de la reserva).
async function releaseStock(id: string, reason: string) {
  const { error } = await admin.rpc('sm_release_order_stock', { p_order: id, p_reason: reason });
  if (error) console.error('Reserva de stock: liberación pendiente', id, error.message);
}
// LIMITE-SOLICITUDES: contador persistente por hash de IP (nunca se guarda la IP).
// Falla ABIERTO: si la migración no está aplicada o la base no responde, no bloquea la compra.
async function rateLimited(req: Request, bucket: string, windowSeconds: number, max: number): Promise<number> {
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || '';
  if (!ip) return 0;
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bucket + '|' + ip));
    const hash = Array.from(new Uint8Array(digest)).map((n) => n.toString(16).padStart(2, '0')).join('');
    const { data, error } = await admin.rpc('sm_rate_limit_hit', { p_bucket: bucket, p_key_hash: hash, p_window_seconds: windowSeconds, p_max: max });
    if (error) { console.warn('Límite de solicitudes no disponible:', error.code || 'error'); return 0; }
    return data && data.ok === false ? Math.max(1, Number(data.retry_after) || 60) : 0;
  } catch { return 0; }
}
// PAGOS-PENDIENTES: pedidos 'pending' (ya enviados a Transbank) con la reserva vencida.
// Se consulta el estado real al banco y SOLO se libera el stock si el banco confirma que no hubo pago.
//   AUTHORIZED → 'review' (se conserva la reserva; conciliar desde el panel).
//   404/422 o cualquier otro estado → 'aborted' + liberación (sin commit, Transbank no completa el cobro).
//   Error de red/credenciales → no se toca nada; se reintentará en la próxima pasada.
async function sweepExpiredPayments(limit = 3): Promise<{ revisados: number; liberados: number; revision: number }> {
  const out = { revisados: 0, liberados: 0, revision: 0 };
  const { data, error } = await admin.rpc('sm_expired_payment_candidates', { p_limit: limit });
  if (error) { console.warn('Pagos pendientes: verificación no disponible', error.code || ''); return out; }
  for (const c of (data || []) as { id: string; token_ws: string; environment: string }[]) {
    if (c.environment !== environment || !tokenOk(String(c.token_ws || ''))) continue;
    out.revisados++;
    let result: Record<string, unknown> | null = null; let httpStatus = 0;
    try { result = await tbk('GET', `${transactionUrl}/${encodeURIComponent(c.token_ws)}`); }
    catch (e) { httpStatus = Number(String(e).match(/HTTP (\d+)/)?.[1] || 0); }
    if (!result && httpStatus !== 404 && httpStatus !== 422) continue; // sin respuesta clara: no tocar
    if (result && result.status === 'AUTHORIZED') {
      const { data: moved } = await admin.from('webpay_orders').update({ status: 'review', tbk_response: responseSubset(result), updated_at: new Date().toISOString() })
        .eq('id', c.id).eq('status', 'pending').select('id');
      if (moved?.length) out.revision++;
      continue;
    }
    const { data: aborted } = await admin.from('webpay_orders').update({ status: 'aborted', finished_at: new Date().toISOString(), updated_at: new Date().toISOString() })
      .eq('id', c.id).eq('status', 'pending').select('id');
    if (aborted?.length) { await releaseStock(c.id, 'vencida sin pago (verificado con Transbank)'); out.liberados++; }
  }
  return out;
}
// Ejecuta trabajo de mantenimiento sin demorar la respuesta al cliente.
function inBackground(task: Promise<unknown>) {
  const runtime = (globalThis as unknown as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  const guarded = task.catch((e) => console.error('Mantenimiento:', String(e).slice(0, 200)));
  if (runtime?.waitUntil) runtime.waitUntil(guarded);
}
async function maintenance(req: Request): Promise<Response> {
  // Pensado para pg_cron + pg_net (ver guía). Sin secreto configurado, la ruta no existe.
  const secret = env('WEBPAY_MAINTENANCE_SECRET');
  if (!secret || secret.length < 24) return json({ ok: false, error: 'Ruta no encontrada.' }, 404);
  const given = req.headers.get('x-sm-mantenimiento') || '';
  const a = new TextEncoder().encode(given), b = new TextEncoder().encode(secret);
  let diff = a.length ^ b.length; for (let i = 0; i < Math.min(a.length, b.length); i++) diff |= a[i] ^ b[i];
  if (diff !== 0) return json({ ok: false }, 401);
  return json({ ok: true, ...(await sweepExpiredPayments(10)) });
}
async function updateOrder(id: string, values: Record<string, unknown>) {
  const { error } = await admin.from('webpay_orders').update({ ...values, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw error;
}
function landing(orderId?: string, error?: string): Response {
  const url = new URL('pago-resultado.html', siteOrigin + '/');
  if (orderId) url.searchParams.set('pedido', orderId);
  else url.searchParams.set('error', error || 'no-reconocido');
  return new Response(null, { status: 303, headers: { Location: url.toString(), 'Cache-Control': 'no-store' } });
}
async function start(req: Request): Promise<Response> {
  const responseHeaders = cors(req);
  if (!allowedOrigins.has(req.headers.get('origin') || '')) return json({ ok: false, error: 'Origen no autorizado.' }, 403, responseHeaders);
  if (!commerceCode || !apiKey) return json({ ok: false, error: 'El comercio aún no configuró las credenciales de Webpay.' }, 503, responseHeaders);
  // Protección intencional: jamás activar cobros de producción hasta confirmar stock y condiciones comerciales.
  if (environment === 'production' && env('WEBPAY_CATALOG_READY') !== 'true')
    return json({ ok: false, error: 'La tienda aún debe confirmar precios, stock y condiciones de despacho antes de activar cobros reales.' }, 503, responseHeaders);
  // LIMITE-SOLICITUDES: máximo 12 intentos de pago cada 10 minutos por conexión.
  const wait = await rateLimited(req, 'webpay-iniciar', 600, 12);
  if (wait) return json({ ok: false, error: 'Demasiados intentos de pago seguidos. Espera unos minutos e inténtalo de nuevo. No se realizó ningún cobro.' }, 429, { ...responseHeaders, 'Retry-After': String(wait) });
  // PAGOS-PENDIENTES: revisión en segundo plano de reservas vencidas con pago en curso.
  inBackground(sweepExpiredPayments(3));
  let payload: Record<string, unknown>;
  try { payload = await req.json(); } catch { return json({ ok: false, error: 'Solicitud inválida.' }, 400, responseHeaders); }
  let userId: string | null = null;
  const bearer = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (bearer) {
    const {data:{user},error} = await admin.auth.getUser(bearer);
    if (error || !user?.email_confirmed_at) return json({ok:false,error:'Tu sesión no es válida. Inicia sesión nuevamente o compra como invitado.'},401,responseHeaders);
    userId = user.id;
  }
  const customer = (payload.customer && typeof payload.customer === 'object') ? payload.customer as Record<string, unknown> : {};
  const method = customer.metodo_envio === undefined ? 'propio' : customer.metodo_envio;
  if (method !== 'propio' && method !== 'blue_por_pagar')
    return json({ok:false,error:'Modalidad de despacho inválida.'},400,responseHeaders);
  const blue = method === 'blue_por_pagar';
  const buyer = {
    metodo_envio:method,
    nombre: plain(customer.nombre, 100), correo: plain(customer.correo, 160),
    telefono: plain(customer.telefono, 40), comuna: plain(customer.comuna, 110),
    notas: plain(customer.notas, 1200), region:plain(customer.region,100),calle:plain(customer.calle,160),numero:plain(customer.numero,30),unidad:plain(customer.unidad,80),receptor:plain(customer.receptor,100),
  };
  if (buyer.nombre.length < 4 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.correo)
      || buyer.telefono.length < 7 || buyer.comuna.length < 2)
    return json({ ok: false, error: 'Completa tus datos de contacto correctamente.' }, 400, responseHeaders);
  const {data:delivery,error:deliveryError}=await admin.rpc('sm_ops_public_settings');
  if(deliveryError||!delivery?.enabled||!Array.isArray(delivery.communes))return json({ok:false,error:'Condiciones de despacho pendientes de aprobación.'},503,responseHeaders);
  if(payload.deliveryConsent!==true||!buyer.region||!buyer.calle||!buyer.numero||buyer.receptor.length<2||!delivery.communes.some((c:string)=>c.toLocaleLowerCase('es-CL')===buyer.comuna.toLocaleLowerCase('es-CL')))return json({ok:false,error:'Completa la dirección y selecciona una comuna con cobertura.'},400,responseHeaders);
  Object.assign(buyer,{delivery_terms:blue?'Blue Express a domicilio. El destinatario paga el flete al transportista.':delivery.delivery_terms,delivery_window:blue?'A confirmar con Blue Express':`${delivery.min_days} a ${delivery.max_days} días corridos`});
  if (!Array.isArray(payload.items) || !payload.items.length || payload.items.length > 8)
    return json({ ok: false, error: 'Carrito inválido.' }, 400, responseHeaders);
  // Los precios y nombres los obtiene el SERVIDOR desde Supabase, no del navegador.
  // Rechaza productos ocultos, borrados o con un precio cambiado.
  const ids = new Set<string>();
  const requested: { id: string; qty: number; expectedPrice: number }[] = [];
  for (const raw of payload.items) {
    if (!raw || typeof raw !== 'object') return json({ ok: false, error: 'Producto inválido.' }, 400, responseHeaders);
    const data = raw as Record<string, unknown>;
    const id = typeof data.id === 'string' ? data.id : '';
    const qty = data.qty;
    const expectedPrice = data.expectedPrice;
    if (!/^[a-z0-9-]{3,50}$/.test(id) || ids.has(id) || !Number.isInteger(qty) || Number(qty) < 1 || Number(qty) > 20 || !Number.isInteger(expectedPrice))
      return json({ ok: false, error: 'Revisa los productos y cantidades.' }, 400, responseHeaders);
    ids.add(id);
    requested.push({ id, qty: Number(qty), expectedPrice: Number(expectedPrice) });
  }
  const { data: dbProducts, error: catalogError } = await admin.from('store_products')
    .select('id,name,price_clp,active,stock').in('id', [...ids]);
  if (catalogError || !dbProducts || dbProducts.length !== requested.length)
    return json({ ok: false, error: 'Un producto ya no está disponible en el catálogo.' }, 409, responseHeaders);
  const byId = new Map(dbProducts.map(p => [p.id, p]));
  const items: Item[] = [];
  for (const requestItem of requested) {
    const product = byId.get(requestItem.id);
    if (!product?.active || typeof product.name !== 'string' || !Number.isInteger(product.price_clp) || product.price_clp < 1 || product.price_clp > 5000000)
      return json({ ok: false, error: 'Uno de los productos ya no está disponible.' }, 409, responseHeaders);
    if (environment === 'production' && (product.stock == null || product.stock < requestItem.qty))
      return json({ok:false,error:`Stock insuficiente: ${product.name}. Actualiza tu carrito.`},409,responseHeaders);
    if (product.price_clp !== requestItem.expectedPrice)
      return json({ ok: false, error: 'Los precios cambiaron. Actualiza el carrito antes de pagar.' }, 409, responseHeaders);
    items.push({ id: product.id, nombre: product.name, cantidad: requestItem.qty,
      precio: product.price_clp, subtotal: requestItem.qty * product.price_clp });
  }
  const subtotal = items.reduce((sum, item) => sum + item.subtotal, 0);
  if(subtotal<1||subtotal>5000000)return json({ok:false,error:'Subtotal no permitido.'},400,responseHeaders);
  const coupon=plain(payload.coupon,30).toUpperCase();
  const {data:discount,error:couponError}=await admin.rpc('sm_ops_coupon_quote',{p_code:coupon,p_subtotal:subtotal});
  if(couponError||!Number.isInteger(discount)||discount<0||discount!==Number(payload.expectedDiscount??0))return json({ok:false,error:'El cupón cambió o no es válido. Revisa el total antes de pagar.'},409,responseHeaders);
  const amount=subtotal-discount;
  if (amount <= 0 || amount > 5000000) return json({ ok: false, error: 'Monto de compra no permitido.' }, 400, responseHeaders);
  const buyOrder = `SM${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`;
  const sessionId = crypto.randomUUID();
  const { data, error } = await admin.from('webpay_orders')
    .insert({ buy_order: buyOrder, session_id: sessionId, amount_clp: amount,
      customer: buyer, items, discount_clp:discount,coupon_code:coupon||null,status: 'creating', environment, user_id: userId })
    .select('id').single();
  if (error || !data?.id) return json({ ok: false, error: 'No se pudo registrar el pedido.' }, 503, responseHeaders);
  // RESERVA-STOCK: reserva TODAS las unidades de TODAS las líneas antes de crear el cobro.
  // Si falta stock en cualquier línea, la base marca el pedido 'failed' y no descuenta nada.
  // En integración la función SQL no toca el stock real (responde ok sin reservar).
  const { data: reservation, error: reserveError } = await admin.rpc('sm_reserve_order_stock', { p_order: data.id, p_minutes: 30 });
  if (reserveError) {
    console.error('Reserva de stock:', reserveError.message);
    await updateOrder(data.id, { status: 'failed' });
    return json({ ok: false, error: 'No pudimos reservar el stock de tu pedido. No se realizó ningún cobro.' }, 503, responseHeaders);
  }
  if (!reservation?.ok) {
    const names = Array.isArray(reservation?.faltantes) ? reservation.faltantes.map((f: Record<string, unknown>) => String(f.nombre || f.id)).join(', ') : '';
    return json({ ok: false, error: `Stock insuficiente${names ? ': ' + names : ''}. Actualiza tu carrito. No se realizó ningún cobro.` }, 409, responseHeaders);
  }
  try {
    const returnUrl = `${supabaseUrl}/functions/v1/webpay?accion=retorno`;
    const payment = await tbk('POST', transactionUrl, {
      buy_order: buyOrder, session_id: sessionId, amount, return_url: returnUrl,
    });
    const token = String(payment.token ?? '');
    const url = String(payment.url ?? '');
    if (!tokenOk(token) || !url.startsWith(`${host}/`)) throw new Error('Respuesta de Transbank inválida');
    await updateOrder(data.id, { token_ws: token, status: 'pending' });
    return json({ ok: true, url, token, pedido: data.id }, 200, responseHeaders);
  } catch (e) {
    console.error('webpay iniciar:', e);
    await updateOrder(data.id, { status: 'failed' });
    await releaseStock(data.id, 'error al crear transacción'); // RESERVA-STOCK
    return json({ ok: false, error: 'No se pudo iniciar Webpay. No se realizó ningún cobro.' }, 502, responseHeaders);
  }
}
// Plantillas compartidas: la simulación no llama al finalizador ni al outbox real.
const money = (n: number) => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
const escapeHtml = (value: unknown) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('\"', '&quot;')
  .replaceAll("'", '&#39;');
const nl2br = (value: unknown) => escapeHtml(value).replaceAll('\n', '<br>');
function saleMailContent(
  row: Pick<Order,'buy_order'|'items'|'amount_clp'|'customer'|'tbk_response'|'inventory_status'|'fulfillment_status'|'discount_clp'|'coupon_code'>,
  customerMail: boolean,
  simulated = false,
  trackingKey = '',
) {
  const buyer = row.customer;
  const trackingUrl = customerMail && uuidOk(trackingKey) ? siteOrigin+'/seguimiento.html#'+trackingKey : '';
  const orderLabel = escapeHtml(row.buy_order);
  const shippingInfo = buyer.metodo_envio==='blue_por_pagar'
    ? 'Blue Express a domicilio · Envío por pagar. El destinatario paga el flete a Blue Express por separado.'
    : buyer.metodo_envio==='propio' ? 'Reparto de Solucar Más. Despacho no incluido en el pago.' : 'Despacho no incluido en el pago.';
  const deliveryAddress=[buyer.calle,buyer.numero,buyer.unidad,buyer.comuna,buyer.region].filter(Boolean).join(', ');
  const productLines = row.items.map(i => `${i.nombre} × ${i.cantidad} — ${money(i.subtotal)}`);
  const itemsRows = row.items.map(item => `
    <tr>
      <td style="padding:12px 0;border-bottom:1px solid #e5edf7;color:#123;">${escapeHtml(item.nombre)}</td>
      <td style="padding:12px 0;border-bottom:1px solid #e5edf7;color:#466;text-align:center;">${escapeHtml(item.cantidad)}</td>
      <td style="padding:12px 0;border-bottom:1px solid #e5edf7;color:#123;text-align:right;font-weight:700;">${escapeHtml(money(item.subtotal))}</td>
    </tr>`).join('');
  const inventoryLabel = row.inventory_status === 'review' ? 'Revisar inventario' : row.inventory_status === 'test' ? 'Prueba' : 'Correcto';
  const authorization = row.tbk_response?.authorization_code ? String(row.tbk_response.authorization_code) : (simulated ? 'SIMULADO - SIN AUTORIZACIÓN BANCARIA' : 'No disponible');
  const headline = simulated
    ? (customerMail ? 'Confirmación de compra de prueba' : 'Aviso de venta de prueba')
    : (customerMail ? 'Tu compra fue confirmada' : 'Nueva venta recibida');
  const intro = simulated
    ? 'Esto es una simulación de postventa. No existe cobro real y no debes preparar ni despachar este pedido.'
    : (customerMail
      ? 'Recibimos tu pago correctamente. A continuación encontrarás el resumen de tu pedido.'
      : 'Se registró una nueva venta pagada. Revisa a continuación el detalle del pedido y los datos del comprador.');
  const statusText = simulated ? 'Prueba sin cobro' : (customerMail ? 'Pago aprobado' : 'Venta pagada');
  const subject = customerMail
    ? `[SOLUCAR MÁS] Confirmación de compra ${row.buy_order}`
    : `[SOLUCAR MÁS] NUEVA VENTA | ${row.buy_order}`;
  const textHeader = simulated ? 'SIMULACIÓN DE POSTVENTA — SIN COBRO REAL.' : 'SOLUCAR MÁS — POSTVENTA.';
  const textCommon = [
    `${textHeader}`,
    intro,
    '',
    `Pedido: ${row.buy_order}`,
    `Estado: ${statusText}`,
    ...productLines,
    ...(row.discount_clp?[`Descuento: ${money(row.discount_clp)} (${row.coupon_code||''})`]:[]),
    ...(buyer.calle?[`Dirección: ${deliveryAddress}`,`Receptor: ${buyer.receptor||''}`,`Plazo: ${buyer.delivery_window||''}`]:[]),
    `Total: ${money(row.amount_clp)}`,
    shippingInfo,
  ];
  const customerText = [
    `Cliente: ${buyer.nombre}`,
    `Correo: ${buyer.correo}`,
    `Teléfono: ${buyer.telefono}`,
    `Comuna: ${buyer.comuna}`,
    buyer.notas ? `Indicaciones: ${buyer.notas}` : 'Indicaciones: No indicadas',
  ];
  const sellerExtra = [
    `Autorización: ${authorization}`,
    `Inventario: ${inventoryLabel}`,
    row.inventory_status === 'review' ? 'ATENCIÓN: revisar inventario en el panel.' : '',
  ].filter(Boolean);
  const text = customerMail
    ? [...textCommon, '', 'Coordinaremos la entrega contigo. Consultas: contacto@solucarmas.cl.', trackingUrl ? 'Consulta el estado actualizado en este enlace privado: '+trackingUrl : '', simulated ? 'Cobro real: $0. Este correo es únicamente una prueba.' : ''].filter(Boolean).join('\n')
    : [...textCommon, '', ...customerText, ...sellerExtra, simulated ? 'Cobro real: $0. Este correo es únicamente una prueba.' : ''].filter(Boolean).join('\n');

  const topNotice = simulated ? `
    <div style="background:#fff0f3;border:1px solid #f4c3cf;color:#a61b3c;padding:12px 16px;border-radius:14px;font-size:13px;line-height:1.5;margin-bottom:18px;">
      <strong>Prueba sin cobro:</strong> este correo es una simulación de postventa. Cobro real: $0. No preparar ni despachar.
    </div>` : '';
  const buyerCard = customerMail ? '' : `
    <div style="background:#f7fbff;border:1px solid #d9e8f7;border-radius:16px;padding:18px 18px 6px;margin-top:18px;">
      <div style="font-size:14px;font-weight:800;color:#0b2239;margin-bottom:12px;">Datos del comprador</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;color:#24435f;">
        <tr><td style="padding:0 0 10px 0;width:120px;font-weight:700;">Nombre</td><td style="padding:0 0 10px 0;">${escapeHtml(buyer.nombre)}</td></tr>
        <tr><td style="padding:0 0 10px 0;font-weight:700;">Correo</td><td style="padding:0 0 10px 0;">${escapeHtml(buyer.correo)}</td></tr>
        <tr><td style="padding:0 0 10px 0;font-weight:700;">Teléfono</td><td style="padding:0 0 10px 0;">${escapeHtml(buyer.telefono)}</td></tr>
        <tr><td style="padding:0 0 10px 0;font-weight:700;">Comuna</td><td style="padding:0 0 10px 0;">${escapeHtml(buyer.comuna)}</td></tr>
        <tr><td style="padding:0 0 10px 0;font-weight:700;vertical-align:top;">Indicaciones</td><td style="padding:0 0 10px 0;">${nl2br(buyer.notas || 'No indicadas')}</td></tr>
      </table>
    </div>`;
  const infoChips = customerMail
    ? `
      <td style="width:50%;padding-right:8px;">
        <div style="background:#f5f9ff;border:1px solid #dce9f6;border-radius:14px;padding:14px;">
          <div style="font-size:12px;color:#51708f;text-transform:uppercase;letter-spacing:.08em;">Estado</div>
          <div style="font-size:18px;font-weight:800;color:#0d243c;margin-top:6px;">${escapeHtml(statusText)}</div>
        </div>
      </td>
      <td style="width:50%;padding-left:8px;">
        <div style="background:#f5f9ff;border:1px solid #dce9f6;border-radius:14px;padding:14px;">
          <div style="font-size:12px;color:#51708f;text-transform:uppercase;letter-spacing:.08em;">Pedido</div>
          <div style="font-size:18px;font-weight:800;color:#0d243c;margin-top:6px;">${orderLabel}</div>
        </div>
      </td>`
    : `
      <td style="width:33.33%;padding-right:8px;"><div style="background:#f5f9ff;border:1px solid #dce9f6;border-radius:14px;padding:14px;"><div style="font-size:12px;color:#51708f;text-transform:uppercase;letter-spacing:.08em;">Estado</div><div style="font-size:18px;font-weight:800;color:#0d243c;margin-top:6px;">${escapeHtml(statusText)}</div></div></td>
      <td style="width:33.33%;padding-left:4px;padding-right:4px;"><div style="background:#f5f9ff;border:1px solid #dce9f6;border-radius:14px;padding:14px;"><div style="font-size:12px;color:#51708f;text-transform:uppercase;letter-spacing:.08em;">Autorización</div><div style="font-size:16px;font-weight:800;color:#0d243c;margin-top:6px;">${escapeHtml(authorization)}</div></div></td>
      <td style="width:33.33%;padding-left:8px;"><div style="background:#f5f9ff;border:1px solid #dce9f6;border-radius:14px;padding:14px;"><div style="font-size:12px;color:#51708f;text-transform:uppercase;letter-spacing:.08em;">Inventario</div><div style="font-size:18px;font-weight:800;color:#0d243c;margin-top:6px;">${escapeHtml(inventoryLabel)}</div></div></td>`;
  const footerCopy = customerMail
    ? 'Coordinaremos la entrega contigo. Si tienes dudas, responde este correo o escríbenos a contacto@solucarmas.cl.'
    : 'Revisa el panel administrativo para gestionar el estado del pedido, el stock y el seguimiento.';
  const html = `<!doctype html>
<html lang="es">
  <body style="margin:0;padding:0;background:#edf3f8;font-family:Arial,Helvetica,sans-serif;color:#16324f;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#edf3f8;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:680px;background:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #d6e4f2;">
            <tr>
              <td style="background:linear-gradient(135deg,#071a2c 0%,#0d3558 100%);padding:28px 30px 24px;">
                <div style="font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:#8fc0ff;font-weight:700;">Soluciones automotrices</div>
                <div style="font-size:28px;line-height:1.2;font-weight:800;color:#ffffff;margin-top:6px;">SOLUCAR MÁS</div>
                <div style="font-size:16px;line-height:1.5;color:#d9eafe;margin-top:10px;max-width:520px;">${escapeHtml(headline)}</div>
              </td>
            </tr>
            <tr>
              <td style="padding:26px 26px 30px;">
                ${topNotice}
                <div style="font-size:15px;line-height:1.7;color:#37516b;margin-bottom:18px;">${escapeHtml(intro)}</div>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:18px;"><tr>${infoChips}</tr></table>
                <div style="background:#0d3558;border-radius:18px;padding:18px 20px;margin-bottom:18px;">
                  <div style="font-size:12px;color:#9ec6ff;text-transform:uppercase;letter-spacing:.08em;">Total ${simulated ? 'ficticio' : customerMail ? 'pagado' : 'registrado'}</div>
                  <div style="font-size:30px;font-weight:800;color:#ffffff;margin-top:8px;">${escapeHtml(money(row.amount_clp))}</div>
                  <div style="font-size:13px;color:#dcecff;margin-top:8px;">${escapeHtml(shippingInfo)}</div>
                </div>
                <div style="background:#ffffff;border:1px solid #d9e8f7;border-radius:18px;padding:18px 20px;">
                  <div style="font-size:16px;font-weight:800;color:#0b2239;margin-bottom:14px;">Resumen del pedido</div>
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
                    <tr>
                      <th align="left" style="padding:0 0 10px 0;border-bottom:1px solid #d9e8f7;color:#51708f;font-size:12px;text-transform:uppercase;letter-spacing:.08em;">Producto</th>
                      <th align="center" style="padding:0 0 10px 0;border-bottom:1px solid #d9e8f7;color:#51708f;font-size:12px;text-transform:uppercase;letter-spacing:.08em;">Cant.</th>
                      <th align="right" style="padding:0 0 10px 0;border-bottom:1px solid #d9e8f7;color:#51708f;font-size:12px;text-transform:uppercase;letter-spacing:.08em;">Subtotal</th>
                    </tr>
                    ${itemsRows}
                  </table>${row.discount_clp?`<p style="color:#0d3558">Descuento: ${escapeHtml(money(row.discount_clp))} (${escapeHtml(row.coupon_code)})</p>`:''}${buyer.calle?`<p style="color:#24435f;line-height:1.6"><strong>Entrega:</strong> ${escapeHtml(deliveryAddress)}<br>Receptor: ${escapeHtml(buyer.receptor)}<br>Plazo: ${escapeHtml(buyer.delivery_window)}</p>`:''}
                </div>
                ${buyerCard}
                <div style="margin-top:20px;background:#f9fcff;border:1px dashed #b8d0ea;border-radius:16px;padding:16px 18px;font-size:14px;line-height:1.7;color:#3d5872;">
                  ${customerMail ? '<strong>¿Qué sigue?</strong><br>' : '<strong>Acción sugerida</strong><br>'}
                  ${escapeHtml(footerCopy)}
                  ${trackingUrl?`<p style="margin:14px 0 8px">Consulta el estado más reciente del pedido desde el mismo enlace, sin esperar otro correo.</p><table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#0b2039" style="border-radius:8px"><a href="${escapeHtml(trackingUrl)}" style="display:inline-block;padding:14px 22px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none">Seguir mi pedido</a></td></tr></table><p style="font-size:12px;color:#51708f">Enlace privado: no lo compartas.</p>`:''}
                </div>
              </td>
            </tr>
            <tr>
              <td style="background:#eef5fb;padding:18px 26px;border-top:1px solid #d6e4f2;">
                <div style="font-size:12px;line-height:1.7;color:#5d7993;">
                  <strong>Solucar Más</strong> · contacto@solucarmas.cl · ${escapeHtml(siteOrigin)}<br>
                  ${simulated ? 'Correo de simulación generado desde el panel administrativo. No representa una venta real.' : 'Correo automático enviado por el sistema de postventa de Solucar Más.'}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  return { subject, text, html };
}
// El correo nunca determina si un pago fue aprobado. El outbox ya está guardado en SQL.
async function sendSaleMail(id: string) {
  const row = await fetchOrder('id',id);
  if (!row || row.status !== 'authorized' || !row.finalized_at || row.environment !== 'production') return;
  const key = env('RESEND_API_KEY');
  const from = env('SALES_FROM_EMAIL') || env('CONTACT_FROM_EMAIL') || env('QUOTE_FROM_EMAIL');
  if (!key || !from) return;
  await Promise.all(['customer','store'].map(async kind=>{
    const {data:claim,error} = await admin.rpc('claim_webpay_mail',{p_id:id,p_kind:kind});
    if (error || !claim) return;
    const buyer = row.customer;
    const customerMail = kind==='customer';
    const {subject,text,html} = saleMailContent(row,customerMail,false,row.tracking_key);
    let sent = false; let providerId: string|null = null;
    try {
      const response = await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`solucar-sale-${id}-${kind}`},body:JSON.stringify({from,to:[customerMail?buyer.correo:'contacto@solucarmas.cl'],subject,text,html,reply_to:'contacto@solucarmas.cl'})});
      const data = await response.json().catch(()=>({}));
      sent = response.ok && typeof data.id==='string'; providerId=sent?data.id:null;
    } catch { /* mantener pendiente de reintento */ }
    const {error:saveError} = await admin.from('webpay_mail_outbox').update({state:sent?'sent':'failed',provider_id:providerId,lease_until:null}).eq('order_id',id).eq('kind',kind).eq('claim_id',claim);
    if (saveError) console.error('No se pudo guardar estado de correo',kind);
  }));
}
async function finishResult(row: Order, result: Record<string,unknown>) {
  if (approved(result,row)) {
    // RESERVA-STOCK: el envoltorio consume la reserva y llama a finalize_webpay_sale en la MISMA transacción.
    const {error} = await admin.rpc('sm_finalize_reserved_sale',{p_id:row.id,p_response:responseSubset(result)});
    if (error) throw error;
    try { await sendSaleMail(row.id); } catch { console.error('Postventa: correo pendiente'); }
  } else {
    const matches = result.buy_order === row.buy_order && result.session_id === row.session_id && Number(result.amount) === row.amount_clp;
    const state = matches && result.status === 'FAILED' ? 'rejected' : 'review';
    const {error} = await admin.from('webpay_orders').update({status:state,tbk_response:responseSubset(result),updated_at:new Date().toISOString(),finished_at:new Date().toISOString()}).eq('id',row.id).in('status',['processing','review']);
    if (error) throw error;
    if (state === 'rejected') await releaseStock(row.id, 'pago rechazado'); // RESERVA-STOCK ('review' conserva la reserva)
  }
}
async function reconcile(row:Order) {
  if (!row.token_ws || row.environment!==environment || !['processing','review'].includes(row.status)) return;
  // Dejar terminar el commit original antes de consultar Transbank.
  if (row.status==='processing' && Date.now()-Date.parse(row.updated_at)<60000) return;
  try { const result=await tbk('GET',`${transactionUrl}/${encodeURIComponent(row.token_ws)}`); await finishResult(row,result); }
  catch { console.error('Postventa: conciliación pendiente'); }
}
async function adminRetry(req:Request):Promise<Response> {
  const h=cors(req);
  if (!allowedOrigins.has(req.headers.get('origin')||'')) return json({ok:false},403,h);
  const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ok:false},401,h);
  const {data:{user},error}=await admin.auth.getUser(token);
  if (error || !user) return json({ok:false},401,h);
  if (!env('SUPABASE_ANON_KEY')) return json({ok:false},503,h);
  const client=createClient(supabaseUrl,env('SUPABASE_ANON_KEY'),{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false}});
  const {data:allowed,error:roleError}=await client.rpc('is_store_admin');
  if(roleError || allowed!==true) return json({ok:false},403,h);
  const id=new URL(req.url).searchParams.get('pedido')||'';
  if(!uuidOk(id)) return json({ok:false},400,h);
  const row=await fetchOrder('id',id);
  if(!row) return json({ok:false},404,h);
  if(['review','processing'].includes(row.status)) await reconcile(row);
  else await sendSaleMail(id);
  inBackground(sweepExpiredPayments(5)); // PAGOS-PENDIENTES
  return json({ok:true},200,h);
}
// Seguimiento: cada correo es una instantánea de un cambio guardado, no un nuevo pago.
const fulfillmentStages = ['Pago recibido','En preparación','Listo para despacho','Despachado','Entregado','Entrega no concretada'] as const;
async function fulfillmentAdmin(req:Request):Promise<Response> {
  const h=cors(req);
  if(!allowedOrigins.has(req.headers.get('origin')||''))return json({ok:false,error:'Origen no autorizado'},403,h);
  const token=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return json({ok:false,error:'Sesión requerida'},401,h);
  const {data:{user},error}=await admin.auth.getUser(token);
  if(error||!user)return json({ok:false,error:'Sesión inválida'},401,h);
  const anon=env('SUPABASE_ANON_KEY');
  if(!anon)return json({ok:false,error:'Falta configuración de Supabase'},503,h);
  const client=createClient(supabaseUrl,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false}});
  const {data:allowed,error:roleError}=await client.rpc('is_store_admin');
  if(roleError||allowed!==true)return json({ok:false,error:'Sin permiso'},403,h);
  let body:Record<string,unknown>;
  try{const raw=await req.text();if(raw.length>2048)throw Error();body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}catch{return json({ok:false,error:'Solicitud inválida'},400,h);}
  const id=typeof body.id==='string'?body.id:'';
  if(!uuidOk(id))return json({ok:false,error:'Pedido inválido'},400,h);
  if(body.retry===true)return json({ok:false,error:'Los avisos de seguimiento por correo están desactivados.'},409,h);
  if(typeof body.status!=='string'||!fulfillmentStages.includes(body.status as typeof fulfillmentStages[number])||typeof body.tracking!=='string'||body.tracking.length>200)return json({ok:false,error:'Estado o seguimiento inválido'},400,h);
  const {data,error:saveError}=await client.rpc('save_webpay_fulfillment_v2',{p_id:id,p_status:body.status,p_tracking:body.tracking});
  if(saveError)return json({ok:false,error:'No se pudo guardar el estado. Actualiza el panel y comprueba la migración SQL.'},409,h);
  return json({ok:true,changed:!!data?.changed,mail:'disabled'},200,h);
}
// El enlace contiene una clave aleatoria independiente del identificador de pago.
// Solo devuelve estado y número de pedido; no devuelve datos personales ni detalles bancarios.
async function publicTracking(req:Request):Promise<Response>{
  const h=cors(req);
  if(!allowedOrigins.has(req.headers.get('origin')||''))return json({ok:false},403,h);
  let key='';
  try{const raw=await req.text();if(raw.length>256)throw Error();const b=JSON.parse(raw);key=typeof b.key==='string'?b.key.toLowerCase():'';}catch{return json({ok:false},400,h);}
  if(!uuidOk(key))return json({ok:false},400,h);
  const {data:o,error}=await admin.from('webpay_orders').select('buy_order,fulfillment_status,fulfillment_updated_at,tracking,method:customer->>metodo_envio').eq('tracking_key',key).eq('status','authorized').eq('environment','production').not('finalized_at','is',null).maybeSingle();
  if(error)return json({ok:false},503,h);
  if(o){
    // Solo el número de envío explícitamente marcado, nunca notas de despacho.
    const blueExpress = /^Blue Express: ([0-9]{1,30})$/.exec(o.tracking || '')?.[1];
    return json({ok:true,order:o.buy_order,stage:o.fulfillment_status,updated:o.fulfillment_updated_at,simulation:false,bluePorPagar:o.method==='blue_por_pagar',blueExpress},200,h);
  }
  const {data:d,error:de}=await admin.from('sm_tracking_demo').select('id,stage,updated_at').eq('id',key).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(de)return json({ok:false},503,h);
  if(d)return json({ok:true,order:'PRUEBA-'+d.id.slice(0,8).toUpperCase(),stage:d.stage,updated:d.updated_at,simulation:true},200,h);
  return json({ok:false},404,h);
}
async function callback(request: Request): Promise<Response> {
  const url = new URL(request.url);
  let params = url.searchParams;
  if (request.method === 'POST') {
    const raw = await request.text();
    if (raw.length > 4096) return landing(undefined, 'datos-invalidos');
    const incoming = new URLSearchParams(raw);
    for (const [k, v] of incoming) params.set(k, v);
  }
  const token = params.get('token_ws') || '';
  const abortedToken = params.get('TBK_TOKEN') || '';
  const abortOrder = params.get('TBK_ORDEN_COMPRA') || '';
  const abortSession = params.get('TBK_ID_SESION') || params.get('TBK_ID_SESSION') || '';
  if (!commerceCode || !apiKey) return landing(undefined, 'no-configurado');
  if (token && abortedToken) return landing(undefined, 'retorno-no-validado');
  if (tokenOk(token)) {
    const row = await fetchOrder('token_ws', token);
    if (!row) return landing(undefined, 'pedido-no-reconocido');
    if (row.environment !== environment) return landing(row.id);
    if (['authorized', 'rejected', 'aborted', 'failed'].includes(row.status)) return landing(row.id);
    if (['review','processing'].includes(row.status)) { await reconcile(row); return landing(row.id); }
    // Marcar processing de forma condicional evita confirmar dos veces el mismo token.
    const { data: locked, error } = await admin.from('webpay_orders')
      .update({ status: 'processing', updated_at: new Date().toISOString() })
      .eq('id', row.id).eq('status', 'pending').select('id');
    if (error || !locked?.length) return landing(row.id);
    let result: Record<string, unknown>;
    try { result = await tbk('PUT', `${transactionUrl}/${encodeURIComponent(token)}`); }
    catch (e) {
      console.error('Webpay commit incierto; verificando estado:', e);
      try { result = await tbk('GET', `${transactionUrl}/${encodeURIComponent(token)}`); }
      catch {
        await updateOrder(row.id, { status: 'review' });
        return landing(row.id);
      }
    }
    try { await finishResult(row,result); } catch { console.error('Postventa: confirmación pendiente'); }
    return landing(row.id);
  }
  if (tokenOk(abortedToken)) {
    const row = await fetchOrder('token_ws', abortedToken);
    if (!row) return landing(undefined, 'pedido-no-reconocido');
    if (['pending', 'creating'].includes(row.status)) await admin.from('webpay_orders').update({ status: 'aborted', finished_at: new Date().toISOString() }).eq('id',row.id).in('status',['pending','creating']);
    await releaseStock(row.id, 'pago anulado'); // RESERVA-STOCK
    return landing(row.id);
  }
  if (orderOk(abortOrder) && abortSession) {
    const row = await fetchOrder('buy_order', abortOrder);
    if (!row || row.session_id !== abortSession) return landing(undefined, 'pedido-no-reconocido');
    if (['pending', 'creating'].includes(row.status)) await admin.from('webpay_orders').update({ status: 'aborted', finished_at: new Date().toISOString() }).eq('id',row.id).in('status',['pending','creating']);
    await releaseStock(row.id, 'pago anulado'); // RESERVA-STOCK
    return landing(row.id);
  }
  return landing(undefined, 'sin-token');
}
async function status(request: Request): Promise<Response> {
  const h = cors(request);
  if (!allowedOrigins.has(request.headers.get('origin') || '')) return json({ ok: false }, 403, h);
  const id = new URL(request.url).searchParams.get('pedido') || '';
  if (!uuidOk(id)) return json({ ok: false, error: 'Referencia inválida.' }, 400, h);
  const row = await fetchOrder('id', id);
  if (!row) return json({ ok: false, error: 'Pedido no encontrado.' }, 404, h);
  let mailAccepted=false;
  if(row.finalized_at && row.environment==='production' && row.status==='authorized'){
    const {data}=await admin.from('webpay_mail_outbox').select('state').eq('order_id',row.id).eq('kind','customer').maybeSingle();
    mailAccepted=data?.state==='sent';
  }
  // No exponer ni correo, teléfono, dirección ni respuesta financiera completa al consultar públicamente.
  return json({ ok: true, pedido: row.id, orden: row.buy_order, total: row.amount_clp, descuento:row.discount_clp||0,
    bluePorPagar:row.customer?.metodo_envio==='blue_por_pagar', estado: row.status, correo_aceptado: mailAccepted, prueba: row.environment==='integration', asociado: !!row.user_id && !!row.finalized_at && row.environment==='production', despacho: row.status==='authorized' && row.finalized_at && row.environment==='production' ? row.fulfillment_status : null, productos: row.items.map(item => ({ nombre: item.nombre, cantidad: item.cantidad, subtotal: item.subtotal })) }, 200, h);
}
async function simulatePostSale(req: Request): Promise<Response> {
  const h = cors(req);
  if (!allowedOrigins.has(req.headers.get('origin') || '')) return json({ok:false,error:'Origen no autorizado'},403,h);
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return json({ok:false,error:'Sesión requerida'},401,h);
  const {data:{user},error} = await admin.auth.getUser(token);
  if (error || !user) return json({ok:false,error:'Sesión inválida'},401,h);
  const anon = env('SUPABASE_ANON_KEY');
  if (!anon) return json({ok:false,error:'Falta configuración de Supabase'},503,h);
  const client = createClient(supabaseUrl,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false}});
  const {data:allowed,error:roleError} = await client.rpc('is_store_admin');
  if (roleError || allowed !== true) return json({ok:false,error:'Sin permiso'},403,h);
  let body: Record<string,unknown>;
  try {
    const raw=await req.text();
    if(raw.length>2048) return json({ok:false,error:'Solicitud demasiado larga'},400,h);
    body=JSON.parse(raw);
    if(!body || typeof body!=='object' || Array.isArray(body)) throw Error('Solicitud inválida');
  } catch { return json({ok:false,error:'Solicitud inválida'},400,h); }
  const id=typeof body.id==='string'?body.id.toLowerCase():'';
  const mode=body.kind ?? 'ambos'; // compatibilidad con el panel previo
  if (!uuidOk(id) || !['cliente','tienda','ambos','estado'].includes(String(mode))) return json({ok:false,error:'Simulación inválida'},400,h);
  const storeEmail='contacto@solucarmas.cl';
  // Un único destinatario escrito por el administrador; no listas, nombres ni cabeceras.
  const customerEmail=typeof body.customerEmail==='string'?body.customerEmail.trim():'';
  const parts=customerEmail.split('@');
  const local=parts[0]||'', domain=parts[1]||'';
  const valid=customerEmail.length<=254 && parts.length===2 && local.length<=64 &&
    /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/.test(local) &&
    /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(domain);
  if (!valid) return json({ok:false,error:'Ingresa una sola dirección de correo válida (por ejemplo, nombre@gmail.com).'},400,h);
  if (mode!=='tienda' && body.recipientConsent!==true) {
    return json({ok:false,error:'Confirma que el destinatario autorizó recibir este correo de prueba.'},400,h);
  }
  const key = env('RESEND_API_KEY'), from = env('SALES_FROM_EMAIL') || env('CONTACT_FROM_EMAIL') || env('QUOTE_FROM_EMAIL');
  if (!key || !from) return json({ok:false,error:'Falta configuración de Resend'},503,h);
  const order = 'PRUEBA-' + id.slice(0,8).toUpperCase();
  if(mode==='estado'){
    if(typeof body.stage!=='string'||!fulfillmentStages.includes(body.stage as typeof fulfillmentStages[number]))return json({ok:false,error:'Estado inválido'},400,h);
    const {data:updated,error:ue}=await admin.from('sm_tracking_demo').update({stage:body.stage,updated_at:new Date().toISOString()}).eq('id',id).eq('admin_id',user.id).gt('expires_at',new Date().toISOString()).select('id');
    if(ue||!updated?.length)return json({ok:false,error:'Primero envía el correo inicial de este pedido de prueba (o genera uno nuevo si expiró).'},409,h);
    return json({ok:true,order,updated:true},200,h);
  }
  if(mode!=='tienda'){
    const {error:ce}=await admin.from('sm_tracking_demo').upsert({id,admin_id:user.id},{onConflict:'id',ignoreDuplicates:true});
    if(ce)return json({ok:false,error:'No se pudo crear el seguimiento de prueba'},503,h);
    const {data:owned,error:oe}=await admin.from('sm_tracking_demo').select('id').eq('id',id).eq('admin_id',user.id).gt('expires_at',new Date().toISOString()).maybeSingle();
    if(oe||!owned)return json({ok:false,error:'Genera un nuevo pedido ficticio'},409,h);
  }

  const demo = {
    buy_order:order, amount_clp:24990,
    items:[{id:'demo-filtro',nombre:'Filtro de aceite',cantidad:1,precio:9990,subtotal:9990},{id:'demo-pastillas',nombre:'Pastillas de freno',cantidad:1,precio:15000,subtotal:15000}],
    customer:{nombre:'Cliente de prueba',correo:customerEmail,telefono:'No corresponde (prueba)',comuna:'Maipú (ficticia)',notas:'No preparar ni despachar'},
    tbk_response:{authorization_code:'SIMULADO - SIN AUTORIZACIÓN BANCARIA'},inventory_status:'test'
  };
  const kinds=mode==='ambos'?['cliente','tienda']:[String(mode)];
  const results = await Promise.all(kinds.map(async kind => {
    const isCustomer=kind==='cliente';
    const to=isCustomer?customerEmail:storeEmail;
    const template=saleMailContent({...demo, fulfillment_status:'Pago recibido'},isCustomer,true,id);
    // La plantilla HTML y el texto alternativo ya incluyen la advertencia de simulación.
    const text = template.text;
    const html = template.html;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(customerEmail));
    const fingerprint=Array.from(new Uint8Array(digest)).map(n=>n.toString(16).padStart(2,'0')).join('');
    try {
      const r = await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`solucar-test-live-${id}-${kind}-${fingerprint}`},body:JSON.stringify({from,to:[to],subject:`[PRUEBA - SIN COBRO] ${template.subject}`,text,html,reply_to:storeEmail})});
      const data = await r.json().catch(()=>({}));
      const accepted=r.ok && typeof data.id==='string';
      return {kind,to,accepted,http:r.status,providerId:accepted?data.id:null};
    } catch { return {kind,to,accepted:false,http:0,providerId:null}; }
  }));
  return json({ok:true,order,results},200,h);
}

Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) });
  const action = new URL(request.url).searchParams.get('accion');
  try {
    if (action === 'seguimiento-publico' && request.method === 'POST') return await publicTracking(request);
    if (action === 'seguimiento-admin' && request.method === 'POST') return await fulfillmentAdmin(request);
    if (action === 'simular-postventa' && request.method === 'POST') return await simulatePostSale(request);
    if (action === 'metodos-envio' && request.method === 'GET')
      return json({bluePorPagar:true},200,cors(request));
    if (action === 'iniciar' && request.method === 'POST') return await start(request);
    if (action === 'retorno' && ['GET', 'POST'].includes(request.method)) return await callback(request);
    if (action === 'postventa-admin' && request.method === 'POST') return await adminRetry(request);
    if (action === 'estado' && request.method === 'GET') return await status(request);
    if (action === 'mantenimiento' && request.method === 'POST') return await maintenance(request); // PAGOS-PENDIENTES
    return json({ ok: false, error: 'Ruta no encontrada.' }, 404, cors(request));
  } catch (e) {
    console.error('Error Webpay:', e);
    if (action === 'retorno') return landing(undefined, 'no-verificado');
    return json({ ok: false, error: 'No pudimos verificar la operación. Contacta a la tienda antes de reintentar.' }, 500, cors(request));
  }
});
