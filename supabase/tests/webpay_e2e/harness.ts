// Prueba de punta a punta de la función webpay (fusionada) con PostgreSQL local.
// Simula PostgREST (subconjunto), Transbank y Resend interceptando fetch. Sin red real.
import pg from 'npm:pg@8';
pg.types.setTypeParser(20, (v: string) => Number(v)); // PostgREST entrega bigint como número
export const pool = new pg.Pool({ host: '/tmp/pgtest', port: 55432, user: 'postgres', database: 'sm', max: 10 });
const SUPA = 'https://test.supabase.co';
Deno.env.set('SUPABASE_URL', SUPA); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service'); Deno.env.set('SUPABASE_ANON_KEY', 'anon');
Deno.env.set('WEBPAY_ENV', 'production'); Deno.env.set('WEBPAY_CATALOG_READY', 'true');
Deno.env.set('WEBPAY_COMMERCE_CODE', '597000000000'); Deno.env.set('WEBPAY_API_KEY', 'x'); Deno.env.set('RESEND_API_KEY', 're_x'); Deno.env.set('SALES_FROM_EMAIL', 'ventas@solucarmas.cl');
const TBK = 'https://webpay3g.transbank.cl';
export const tbkState: { failCreate: boolean; commit: Record<string, 'AUTHORIZED' | 'FAILED' | 'INITIALIZED'>; getHttp: Record<string, number>; gets: string[]; mails: number; rpcs: string[] } = { failCreate: false, commit: {}, getHttp: {}, gets: [], mails: 0, rpcs: [] };
const asParam = (v: unknown) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : v);
function parseFilters(u: URL, offset = 0) {
  const where: string[] = []; const vals: unknown[] = [];
  for (const [k, v] of u.searchParams) {
    if (['select', 'order', 'limit', 'columns', 'on_conflict'].includes(k)) continue;
    let m;
    if ((m = v.match(/^eq\.(.*)$/))) { vals.push(m[1]); where.push(`${k}::text = $${vals.length + offset}`); }
    else if ((m = v.match(/^gt\.(.*)$/))) { vals.push(m[1]); where.push(`${k} > $${vals.length + offset}`); }
    else if ((m = v.match(/^in\.\((.*)\)$/))) { vals.push(m[1].split(',').map(x => x.replace(/^"|"$/g, ''))); where.push(`${k}::text = any($${vals.length + offset})`); }
    else if (v === 'is.null') where.push(`${k} is null`);
    else if (v === 'not.is.null') where.push(`${k} is not null`);
    else throw new Error('filtro no soportado ' + k + '=' + v);
  }
  return { where: where.length ? ' where ' + where.join(' and ') : '', vals };
}
const cols = (u: URL) => (u.searchParams.get('select') || '*').split(',').map(c => c.trim()).filter(Boolean).join(',');
const jres = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } });
const respond = (rows: unknown[], req: Request, status = 200) => {
  if ((req.headers.get('accept') || '').includes('vnd.pgrst.object')) return rows.length === 1 ? jres(rows[0], status) : jres({ code: 'PGRST116', message: 'filas ' + rows.length }, 406);
  return jres(rows, status);
};
async function rest(req: Request): Promise<Response> {
  const u = new URL(req.url); const path = u.pathname.replace('/rest/v1/', '');
  try {
    if (path.startsWith('rpc/')) {
      const fn = path.slice(4); tbkState.rpcs.push(fn);
      const args = await req.json().catch(() => ({})); const keys = Object.keys(args);
      const call = `public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')})`;
      const setof = (await pool.query('select bool_or(proretset) as s from pg_proc where proname=$1', [fn])).rows[0]?.s;
      if (setof) { const r = await pool.query(`select * from ${call}`, keys.map(k => asParam(args[k]))); return jres(r.rows); }
      const r = await pool.query(`select ${call} as r`, keys.map(k => asParam(args[k])));
      return jres(r.rows[0].r ?? null);
    }
    const table = 'public.' + path;
    if (req.method === 'GET') { const f = parseFilters(u); const r = await pool.query(`select ${cols(u)} from ${table}${f.where}`, f.vals); return respond(r.rows, req); }
    if (req.method === 'POST') {
      const body = await req.json(); const out: unknown[] = [];
      for (const row of Array.isArray(body) ? body : [body]) { const ks = Object.keys(row); const r = await pool.query(`insert into ${table}(${ks.join(',')}) values (${ks.map((_, i) => '$' + (i + 1)).join(',')}) returning ${cols(u)}`, ks.map(k => asParam(row[k]))); out.push(...r.rows); }
      return respond(out, req, 201);
    }
    if (req.method === 'PATCH') {
      const body = await req.json(); const ks = Object.keys(body); const f = parseFilters(u, ks.length);
      const r = await pool.query(`update ${table} set ${ks.map((k, i) => `${k} = $${i + 1}`).join(',')}${f.where} returning ${u.searchParams.get('select') ? cols(u) : '1 as ok'}`, [...ks.map(k => asParam(body[k])), ...f.vals]);
      return respond(u.searchParams.get('select') ? r.rows : [], req);
    }
    throw new Error('método no soportado');
  } catch (e) { return jres({ message: String((e as Error).message), code: 'P0001' }, 400); }
}
async function transbank(req: Request): Promise<Response> { try { return await transbankInner(req); } catch (e) { console.log("TBK-ERR", e); throw e; } }
async function transbankInner(req: Request): Promise<Response> {
  const u = new URL(req.url);
  if (req.method === 'POST') { if (tbkState.failCreate) return jres({ error_message: 'fallo' }, 500); const b = await req.json(); return jres({ token: 'tok' + b.buy_order + 'xxxxxxxxxxxxxxxxxxxx', url: TBK + '/webpayserver/initTransaction' }); }
  const token = decodeURIComponent(u.pathname.split('/').pop() || '');
  if (req.method === 'GET') { tbkState.gets.push(token); const h = tbkState.getHttp[token]; if (h) return jres({ error_message: 'simulado' }, h); }
  const r = await pool.query('select buy_order,session_id,amount_clp from public.webpay_orders where token_ws=$1', [token]);
  const o = r.rows[0]; const st = tbkState.commit[token] || 'AUTHORIZED';
  return jres({ status: st, response_code: st === 'AUTHORIZED' ? 0 : -1, buy_order: o.buy_order, session_id: o.session_id, amount: Number(o.amount_clp), authorization_code: '1213', card_detail: { card_number: '6623' } });
}
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const req = input instanceof Request ? input : new Request(String(input), init);
  if (req.url.startsWith(SUPA + '/rest/v1/')) return rest(req);
  if (req.url.startsWith(TBK)) return transbank(req).catch(e => { console.log('TBK-ERR', req.method, e); throw e; });
  if (req.url.startsWith('https://api.resend.com')) { tbkState.mails++; return jres({ id: 'mail_' + tbkState.mails }); }
  throw new Error('red bloqueada en prueba: ' + req.url);
}) as typeof fetch;
export let handler: (r: Request) => Promise<Response>;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: (r: Request) => Promise<Response>) => { handler = h; return {}; };
