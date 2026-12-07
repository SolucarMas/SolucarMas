// Arnés local: ejecuta el código REAL de enviar-cotizacion (recuperado) y vehiculo-patente
// con AutoRiesgo y Resend SIMULADOS (sin red, sin correos reales). Puerto 8790.
// GET /__emails devuelve los correos que «se habrían enviado».
// Uso: deno run --allow-env --allow-read --allow-net=127.0.0.1 harness.ts
const emails: unknown[] = [];
const lookups: string[] = [];
// Respuestas simuladas con la forma que documenta la función desplegada:
// { patente, vehicle_data:{ make, model, year, type, ... }, purchase_full_report:{...} }.
// Incluyen datos de propietario para comprobar que NUNCA se copian.
const AUTORIESGO: Record<string, { status: number; body?: unknown }> = {
  BBBB12: { status: 200, body: { patente: 'BBBB12', vehicle_data: { make: 'Toyota', model: 'Yaris', year: 2018, type: 'Automóvil', vin: 'JTDBT923X81234567', owner: { nombre: 'Persona Privada', rut: '11.111.111-1' } }, purchase_full_report: { url: 'https://x' } } },
  CCCC34: { status: 200, body: { patente: 'CCCC34', vehicle_data: { data: { marca: 'Kia', modelo: 'Rio', anio: '2015', tipo: 'Automóvil' } }, propietario: { nombre: 'Otra Persona' } } },
  DDDD56: { status: 404 },
  EEEE78: { status: 422 },
};
Deno.env.set('RESEND_API_KEY', 're_simulada_no_real');
Deno.env.set('QUOTE_FROM_EMAIL', 'SOLUCAR MÁS <cotizaciones@ejemplo.invalid>');
// Límite de solicitudes (fase 1): PostgREST simulado con la misma regla que la función SQL.
Deno.env.set('SUPABASE_URL', 'https://sim.supabase.co'); Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-simulada');
const counters = new Map<string, number>();
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (url.startsWith('https://api.autoriesgo.cl/')) {
    const plate = new URL(url).searchParams.get('patente') || '';
    lookups.push(plate);
    const r = AUTORIESGO[plate] || { status: 404 };
    return new Response(r.body ? JSON.stringify(r.body) : '', { status: r.status, headers: { 'content-type': 'application/json' } });
  }
  if (url === 'https://sim.supabase.co/rest/v1/rpc/sm_rate_limit_hit') {
    const b = JSON.parse(String(init?.body));
    if (!/^[0-9a-f]{64}$/.test(b.p_key_hash)) return new Response('{"message":"Clave inválida"}', { status: 400 });
    // Ventana fija en SQL; aquí sin ventana para que la prueba no dependa de cruzar un límite de reloj.
    const k = b.p_bucket + '|' + b.p_key_hash;
    const n = (counters.get(k) || 0) + 1; counters.set(k, n);
    return Response.json({ ok: n <= b.p_max, hits: n, retry_after: 60 });
  }
  if (url === 'https://api.resend.com/emails') {
    emails.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify({ id: 'sim-' + emails.length }), { status: 200 });
  }
  if (url.startsWith('http://127.0.0.1')) return realFetch(input, init);
  throw new Error('Red bloqueada en el arnés: ' + url);
}) as typeof fetch;

const handlers: Record<string, (r: Request) => Response | Promise<Response>> = {};
let capture = '';
const realServe = Deno.serve;
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (h: any) => { handlers[capture] = h; return { finished: Promise.resolve() }; };
const root = new URL('../../functions/', import.meta.url);
capture = 'enviar-cotizacion'; await import(new URL('enviar-cotizacion/index.ts', root).href);
capture = 'vehiculo-patente'; await import(new URL('vehiculo-patente/index.ts', root).href);
// deno-lint-ignore no-explicit-any
(Deno as any).serve = realServe;

Deno.serve({ port: 8790, hostname: '127.0.0.1', onListen: () => console.log('arnés listo') }, (req) => {
  const path = new URL(req.url).pathname.replace(/^\/+/, '');
  if (path === '__emails') return Response.json({ emails, lookups });
  if (path === '__reset') { emails.length = 0; lookups.length = 0; return Response.json({ ok: true }); }
  const h = handlers[path];
  return h ? h(req) : new Response('no encontrado', { status: 404 });
});
