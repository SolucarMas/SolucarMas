// SOLUCAR MÁS | Webpay Plus (Transbank API v1.2)
// ─────────────────────────────────────────────────────────────────────────────────────────
// ATENCIÓN (06-12-2026): este archivo es la versión ANTIGUA que venía en el ZIP (raíz/index.ts)
// + los ganchos de reserva de stock marcados con «RESERVA-STOCK». La función desplegada en
// Supabase es MÁS NUEVA (tiene seguimiento-publico, seguimiento-admin, simular-postventa y
// cupones). NO desplegar este archivo tal cual: descarga el código desplegado
// (supabase functions download webpay) y aplica solo los bloques «RESERVA-STOCK»
// (ver docs/webpay_reserva_stock.patch y docs/GUIA_DESPLIEGUE_20261206.md).
// ─────────────────────────────────────────────────────────────────────────────────────────
// Supabase Edge Function pública: desplegar con --no-verify-jwt para aceptar el retorno de Transbank.
// La llave de producción y la service_role nunca se envían al navegador.
import { createClient } from 'npm:@supabase/supabase-js@2';

type Item = { id: string; nombre: string; cantidad: number; precio: number; subtotal: number };
type Order = {
  id: string; buy_order: string; session_id: string; token_ws: string | null;
  amount_clp: number; status: string; items: Item[]; environment: string;
  updated_at: string; finalized_at: string | null; fulfillment_status: string; tracking: string | null;
  user_id: string | null; customer: Record<string,string>; tbk_response: Record<string,unknown> | null; inventory_status: string;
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
const allowedOrigins = new Set([siteOrigin, 'https://www.solucarmas.cl']);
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
  const { data, error } = await admin.from('webpay_orders').select('id,buy_order,session_id,token_ws,amount_clp,status,items,environment,updated_at,finalized_at,fulfillment_status,tracking,user_id,customer,tbk_response,inventory_status').eq(column, value).maybeSingle();
  if (error) throw error;
  return (data as Order | null);
}
// RESERVA-STOCK: devuelve las unidades reservadas si el pago no se concretó (idempotente en SQL).
async function releaseStock(id: string, reason: string) {
  const { error } = await admin.rpc('sm_release_order_stock', { p_order: id, p_reason: reason });
  if (error) console.error('Reserva de stock: liberación pendiente', id, error.message);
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
  const buyer = {
    nombre: plain(customer.nombre, 100), correo: plain(customer.correo, 160),
    telefono: plain(customer.telefono, 40), comuna: plain(customer.comuna, 110),
    notas: plain(customer.notas, 1200),
  };
  if (buyer.nombre.length < 4 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.correo)
      || buyer.telefono.length < 7 || buyer.comuna.length < 2)
    return json({ ok: false, error: 'Completa tus datos de contacto correctamente.' }, 400, responseHeaders);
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
    if (environment === 'production' && product.stock != null && product.stock < requestItem.qty)
      return json({ok:false,error:`Stock insuficiente: ${product.name}. Actualiza tu carrito.`},409,responseHeaders);
    if (product.price_clp !== requestItem.expectedPrice)
      return json({ ok: false, error: 'Los precios cambiaron. Actualiza el carrito antes de pagar.' }, 409, responseHeaders);
    items.push({ id: product.id, nombre: product.name, cantidad: requestItem.qty,
      precio: product.price_clp, subtotal: requestItem.qty * product.price_clp });
  }
  const amount = items.reduce((sum, item) => sum + item.subtotal, 0);
  if (amount <= 0 || amount > 5000000) return json({ ok: false, error: 'Monto de compra no permitido.' }, 400, responseHeaders);
  const buyOrder = `SM${Date.now().toString(36).toUpperCase()}${crypto.randomUUID().replaceAll('-', '').slice(0, 8).toUpperCase()}`;
  const sessionId = crypto.randomUUID();
  const { data, error } = await admin.from('webpay_orders')
    .insert({ buy_order: buyOrder, session_id: sessionId, amount_clp: amount,
      customer: buyer, items, status: 'creating', environment, user_id: userId })
    .select('id').single();
  if (error || !data?.id) return json({ ok: false, error: 'No se pudo registrar el pedido.' }, 503, responseHeaders);
  // RESERVA-STOCK: reserva TODAS las unidades de TODAS las líneas antes de crear el cobro.
  // Si falta stock en cualquier línea, la base marca el pedido 'failed' y no descuenta nada.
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
// El correo nunca determina si un pago fue aprobado. El outbox ya está guardado en SQL.
async function sendSaleMail(id: string) {
  const row = await fetchOrder('id',id);
  if (!row || row.status !== 'authorized' || !row.finalized_at || row.environment !== 'production') return;
  const key = env('RESEND_API_KEY');
  const from = env('SALES_FROM_EMAIL') || env('CONTACT_FROM_EMAIL') || env('QUOTE_FROM_EMAIL');
  if (!key || !from) return;
  const money = (n: number) => new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
  const lines = row.items.map(i=>`${i.nombre} × ${i.cantidad} — ${money(i.subtotal)}`).join('\n');
  const common = `Pedido: ${row.buy_order}\n${lines}\nTotal pagado: ${money(row.amount_clp)}\nDespacho no incluido en el pago.`;
  await Promise.all(['customer','store'].map(async kind=>{
    const {data:claim,error} = await admin.rpc('claim_webpay_mail',{p_id:id,p_kind:kind});
    if (error || !claim) return;
    const buyer = row.customer;
    const customerMail = kind==='customer';
    const subject = customerMail ? `[SOLUCAR MÁS] Confirmación de compra ${row.buy_order}` : `[SOLUCAR MÁS] NUEVA VENTA | ${row.buy_order}`;
    const text = customerMail ? `Gracias por tu compra, ${buyer.nombre}.\nTu pago fue aprobado.\n\n${common}\n\nCoordinaremos la entrega contigo. Consultas: contacto@solucarmas.cl.` :
      `Nueva venta pagada.\n${common}\n\nCliente: ${buyer.nombre}\nCorreo: ${buyer.correo}\nTeléfono: ${buyer.telefono}\nComuna: ${buyer.comuna}\nIndicaciones: ${buyer.notas || 'No indicadas'}\nAutorización: ${row.tbk_response?.authorization_code || 'No disponible'}\n${row.inventory_status==='review'?'ATENCIÓN: revisar inventario en el panel.':''}`;
    let sent = false; let providerId: string|null = null;
    try {
      const response = await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(8000),headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Idempotency-Key':`solucar-sale-${id}-${kind}`},body:JSON.stringify({from,to:[customerMail?buyer.correo:'contacto@solucarmas.cl'],subject,text,reply_to:'contacto@solucarmas.cl'})});
      const data = await response.json().catch(()=>({}));
      sent = response.ok && typeof data.id==='string'; providerId=sent?data.id:null;
    } catch { /* mantener pendiente de reintento */ }
    const {error:saveError} = await admin.from('webpay_mail_outbox').update({state:sent?'sent':'failed',provider_id:providerId,lease_until:null}).eq('order_id',id).eq('kind',kind).eq('claim_id',claim);
    if (saveError) console.error('No se pudo guardar estado de correo',kind);
  }));
}
async function finishResult(row: Order, result: Record<string,unknown>) {
  if (approved(result,row)) {
    const {error} = await admin.rpc('finalize_webpay_sale',{p_id:row.id,p_response:responseSubset(result)});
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
  return json({ok:true},200,h);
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
    await releaseStock(row.id, 'pago anulado'); // RESERVA-STOCK (SQL no libera si el pedido no está anulado/fallido)
    return landing(row.id);
  }
  if (orderOk(abortOrder) && abortSession) {
    const row = await fetchOrder('buy_order', abortOrder);
    if (!row || row.session_id !== abortSession) return landing(undefined, 'pedido-no-reconocido');
    if (['pending', 'creating'].includes(row.status)) await admin.from('webpay_orders').update({ status: 'aborted', finished_at: new Date().toISOString() }).eq('id',row.id).in('status',['pending','creating']);
    await releaseStock(row.id, 'pago anulado'); // RESERVA-STOCK (SQL no libera si el pedido no está anulado/fallido)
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
  return json({ ok: true, pedido: row.id, orden: row.buy_order, total: row.amount_clp,
    estado: row.status, correo_aceptado: mailAccepted, prueba: row.environment==='integration', asociado: !!row.user_id && !!row.finalized_at && row.environment==='production', despacho: row.status==='authorized' && row.finalized_at && row.environment==='production' ? row.fulfillment_status : null, productos: row.items.map(item => ({ nombre: item.nombre, cantidad: item.cantidad, subtotal: item.subtotal })) }, 200, h);
}
Deno.serve(async (request: Request): Promise<Response> => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(request) });
  const action = new URL(request.url).searchParams.get('accion');
  try {
    if (action === 'iniciar' && request.method === 'POST') return await start(request);
    if (action === 'retorno' && ['GET', 'POST'].includes(request.method)) return await callback(request);
    if (action === 'postventa-admin' && request.method === 'POST') return await adminRetry(request);
    if (action === 'estado' && request.method === 'GET') return await status(request);
    return json({ ok: false, error: 'Ruta no encontrada.' }, 404, cors(request));
  } catch (e) {
    console.error('Error Webpay:', e);
    if (action === 'retorno') return landing(undefined, 'no-verificado');
    return json({ ok: false, error: 'No pudimos verificar la operación. Contacta a la tienda antes de reintentar.' }, 500, cors(request));
  }
});
