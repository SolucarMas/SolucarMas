// SOLUCAR MÁS | Edge Function OPCIONAL «vehiculo-patente» (2026-12-06)
// Consulta datos TÉCNICOS de un vehículo por patente para que el cliente los confirme
// antes de cotizar. NO reemplaza ni modifica «enviar-cotizacion».
//
// - Fuente: endpoint público documentado de AutoRiesgo (el mismo que ya usa enviar-cotizacion, ver LEEME_V18).
// - Devuelve SOLO: marca, modelo, año, versión, motor, combustible y tipo. Nunca datos del propietario.
// - Límite de uso en memoria por IP (mejor esfuerzo) + caché de 24 h por patente.
// - Desplegar con Verify JWT desactivado:  supabase functions deploy vehiculo-patente --no-verify-jwt
// - NO PROBADA contra AutoRiesgo desde el entorno de desarrollo: revisar la respuesta real en los Logs
//   tras desplegar y ajustar ALIASES si el proveedor usa otros nombres de campo.
// - 06-12-2026: alineada con la función desplegada enviar-cotizacion (lee solo vehicle_data).
// - 07-12-2026 (V3.0 fase 1): además del límite en memoria, límite persistente en Postgres (10/min, 60/hora).

const ALLOWED = new Set(['https://solucarmas.cl', 'https://www.solucarmas.cl']);
const PROVIDER = 'https://api.autoriesgo.cl/api/v1/report/agent/lookup?patente=';
// Mismos nombres de campo y MISMA precedencia que lookupVehicle() de enviar-cotizacion (código
// desplegado, recuperado el 06-12-2026): primero los nombres que usa esa función, luego alias extra.
// Así lo que el cliente ve en pantalla coincide con lo que llega en el correo interno.
const ALIASES: Record<string, string[]> = {
  marca: ['make', 'marca', 'brand'],
  modelo: ['model', 'modelo'],
  anio: ['year', 'anio', 'año', 'ano', 'anio_fabricacion', 'year_of_manufacture'],
  version: ['version', 'versión', 'variant', 'trim'],
  motor: ['motor', 'engine', 'cilindrada', 'motorizacion', 'motorización', 'engine_size'],
  combustible: ['combustible', 'fuel', 'fuel_type'],
  tipo: ['type', 'vehicle_type', 'tipo', 'tipo_vehiculo'],
};

const hits = new Map<string, number[]>();
const cache = new Map<string, { at: number; data: Record<string, string> | null }>();

function respond(body: unknown, status: number, origin: string, extra: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type, apikey, authorization, x-client-info', Vary: 'Origin', ...extra,
    },
  });
}
function limited(ip: string) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 3_600_000);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.filter((t) => now - t < 60_000).length > 6 || list.length > 30;
}
const asObject = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};
// Igual que enviar-cotizacion: SOLO se lee «vehicle_data» y «vehicle_data.data». Nunca se recorren
// otras ramas de la respuesta (propietario, informes, compras), aunque vengan en el JSON.
function pick(raw: unknown): Record<string, string> {
  const obj = asObject(asObject(raw).vehicle_data);
  const nested = asObject(obj.data);
  const out: Record<string, string> = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    for (const name of names) {
      let text = '';
      for (const src of [obj, nested]) {
        const v = src[name];
        if (typeof v === 'string' || typeof v === 'number') { text = String(v).trim(); if (text) break; }
      }
      if (!text || text.length > 60) continue;
      if (field === 'anio' && !/^(19[5-9]\d|20\d\d|2100)$/.test(text)) continue;
      out[field] = text.replace(/[<>]/g, '');
      break;
    }
  }
  return out;
}

// LIMITE-SOLICITUDES (07-12-2026, V3.0 fase 1): contador persistente en Postgres por hash de
// «tramo|IP» (nunca se guarda la IP). Requiere supabase/sql/20261207_limite_solicitudes.sql.
// Falla ABIERTO: sin la migración o si la base no responde, el formulario sigue funcionando.
async function rateLimited(req: Request, bucket: string, windowSeconds: number, max: number): Promise<number> {
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('cf-connecting-ip') || '';
  if (!url || !key || !ip) return 0;
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bucket + '|' + ip));
    const hash = Array.from(new Uint8Array(digest)).map((n) => n.toString(16).padStart(2, '0')).join('');
    const r = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/sm_rate_limit_hit', {
      method: 'POST', signal: AbortSignal.timeout(2500),
      headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_bucket: bucket, p_key_hash: hash, p_window_seconds: windowSeconds, p_max: max }),
    });
    if (!r.ok) { console.warn('Límite de solicitudes no disponible: HTTP', r.status); return 0; }
    const data = await r.json();
    return data && data.ok === false ? Math.max(1, Number(data.retry_after) || 60) : 0;
  } catch { return 0; }
}
Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  if (!ALLOWED.has(origin)) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return respond({ ok: true }, 200, origin);
  if (req.method !== 'POST') return respond({ ok: false, error: 'Método no permitido.' }, 405, origin);
  if (Number(req.headers.get('content-length') || 0) > 512) return respond({ ok: false, error: 'Solicitud inválida.' }, 413, origin);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'desconocida';
  if (limited(ip)) return respond({ ok: false, error: 'Demasiadas consultas seguidas. Espera un momento.' }, 429, origin, { 'Retry-After': '60' });

  // FASE1: límite persistente (sobrevive a reinicios y a varias instancias de la función).
  const wait = (await rateLimited(req, 'patente-min', 60, 10)) || (await rateLimited(req, 'patente-hora', 3600, 60));
  if (wait) return respond({ ok: false, error: 'Demasiadas consultas seguidas. Espera un momento o envía tu solicitud igual: con la patente basta.' }, 429, origin, { 'Retry-After': String(wait) });
  let plate = '';
  try { plate = String((await req.json())?.patente || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); } catch { /* inválido */ }
  if (!/^[A-Z0-9]{6}$/.test(plate)) return respond({ ok: false, error: 'Patente inválida.' }, 400, origin);

  const cached = cache.get(plate);
  if (cached && Date.now() - cached.at < 86_400_000) {
    return cached.data ? respond({ ok: true, vehiculo: cached.data, fuente: 'AutoRiesgo' }, 200, origin)
      : respond({ ok: false, error: 'No encontramos datos técnicos para esta patente.' }, 404, origin);
  }
  try {
    const r = await fetch(PROVIDER + encodeURIComponent(plate), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
    if (r.status === 429) return respond({ ok: false, error: 'El servicio de consulta está ocupado. Intenta más tarde o envía tu solicitud igual.' }, 503, origin);
    if (r.status === 404 || r.status === 422) { cache.set(plate, { at: Date.now(), data: null }); return respond({ ok: false, error: 'No encontramos datos técnicos para esta patente.' }, 404, origin); }
    if (!r.ok) throw new Error('Proveedor HTTP ' + r.status);
    const data = pick(await r.json());
    if (!data.marca && !data.modelo) { cache.set(plate, { at: Date.now(), data: null }); return respond({ ok: false, error: 'No encontramos datos técnicos para esta patente.' }, 404, origin); }
    cache.set(plate, { at: Date.now(), data });
    if (cache.size > 2000) cache.clear();
    return respond({ ok: true, vehiculo: data, fuente: 'AutoRiesgo' }, 200, origin);
  } catch (e) {
    console.error('vehiculo-patente', String(e).slice(0, 200)); // sin registrar la patente
    return respond({ ok: false, error: 'La consulta automática no respondió.' }, 502, origin);
  }
});
