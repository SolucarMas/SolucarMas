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

const ALLOWED = new Set(['https://solucarmas.cl', 'https://www.solucarmas.cl']);
const PROVIDER = 'https://api.autoriesgo.cl/api/v1/report/agent/lookup?patente=';
const ALIASES: Record<string, string[]> = {
  marca: ['marca', 'brand', 'make'],
  modelo: ['modelo', 'model'],
  anio: ['anio', 'ano', 'año', 'year', 'anio_fabricacion', 'year_of_manufacture'],
  version: ['version', 'versión', 'variant', 'trim'],
  motor: ['motor', 'engine', 'cilindrada', 'motorizacion', 'motorización', 'engine_size'],
  combustible: ['combustible', 'fuel', 'fuel_type'],
  tipo: ['tipo', 'tipo_vehiculo', 'vehicle_type', 'type'],
};
// Ramas que nunca se recorren: datos personales, legales o financieros.
const BLOCKED = /(propiet|owner|titular|persona|rut|run|nombre|name|direcc|address|multa|fine|deuda|debt|prenda|embargo|compra|purchase|pago|payment|email|tel)/i;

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
function pick(obj: unknown, depth = 0, out: Record<string, string> = {}): Record<string, string> {
  if (!obj || typeof obj !== 'object' || depth > 4) return out;
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (BLOCKED.test(key)) continue;
    if (value && typeof value === 'object') { pick(value, depth + 1, out); continue; }
    const k = key.toLowerCase();
    for (const [field, names] of Object.entries(ALIASES)) {
      if (out[field] || !names.includes(k)) continue;
      const text = String(value ?? '').trim();
      if (!text || text.length > 60) continue;
      if (field === 'anio' && !/^(19[5-9]\d|20\d\d|2100)$/.test(text)) continue;
      out[field] = text.replace(/[<>]/g, '');
    }
  }
  return out;
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  if (!ALLOWED.has(origin)) return new Response('Forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return respond({ ok: true }, 200, origin);
  if (req.method !== 'POST') return respond({ ok: false, error: 'Método no permitido.' }, 405, origin);
  if (Number(req.headers.get('content-length') || 0) > 512) return respond({ ok: false, error: 'Solicitud inválida.' }, 413, origin);
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'desconocida';
  if (limited(ip)) return respond({ ok: false, error: 'Demasiadas consultas seguidas. Espera un momento.' }, 429, origin, { 'Retry-After': '60' });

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
    if (r.status === 404) { cache.set(plate, { at: Date.now(), data: null }); return respond({ ok: false, error: 'No encontramos datos técnicos para esta patente.' }, 404, origin); }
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
