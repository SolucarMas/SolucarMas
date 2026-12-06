-- =====================================================================================
-- SOLUCAR MÁS | V3.0 Fase 1 · Límite persistente de solicitudes (anti-abuso)
-- Archivo:   supabase/sql/20261207_limite_solicitudes.sql
-- Depende:   nada (independiente de las demás migraciones).
-- Tipo:      100 % ADITIVA. Crea una tabla de contadores y una función. No toca datos existentes.
-- Reversión: supabase/sql/20261207_limite_solicitudes_reversion.sql
--
-- Uso: SOLO desde Edge Functions con la service_role (vehiculo-patente, enviar-cotizacion,
-- contacto y webpay?accion=iniciar). El navegador no puede llamarla.
-- Privacidad: nunca se guarda la IP. La función recibe un hash SHA-256 de «tramo|IP»
-- calculado en la Edge Function, y los contadores se borran solos a los 2 días.
-- Si esta migración no está aplicada, las funciones siguen operando sin límite (fallan abiertas):
-- así un despliegue en distinto orden no bloquea cotizaciones ni compras.
-- =====================================================================================
begin;

create table if not exists public.sm_rate_limits (
  bucket       text        not null check (bucket ~ '^[a-z0-9_-]{2,40}$'),
  key_hash     text        not null check (key_hash ~ '^[0-9a-f]{64}$'),
  window_start timestamptz not null,
  hits         integer     not null default 0 check (hits >= 0),
  primary key (bucket, key_hash, window_start)
);
create index if not exists sm_rate_limits_window_idx on public.sm_rate_limits (window_start);
alter table public.sm_rate_limits enable row level security;
-- Sin políticas: nadie la lee desde el navegador.
revoke all on public.sm_rate_limits from public, anon, authenticated;

-- Registra un intento y responde si está dentro del límite.
-- Devuelve {ok:boolean, hits:int, retry_after:int (segundos hasta que se abre la ventana)}.
create or replace function public.sm_rate_limit_hit(p_bucket text, p_key_hash text, p_window_seconds integer, p_max integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  ws timestamptz;
  n integer;
begin
  if p_bucket is null or p_bucket !~ '^[a-z0-9_-]{2,40}$' then raise exception 'Tramo inválido'; end if;
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then raise exception 'Clave inválida'; end if;
  if p_window_seconds is null or p_window_seconds < 10 or p_window_seconds > 86400 then raise exception 'Ventana inválida'; end if;
  if p_max is null or p_max < 1 or p_max > 100000 then raise exception 'Máximo inválido'; end if;
  ws := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  insert into public.sm_rate_limits as r (bucket, key_hash, window_start, hits)
  values (p_bucket, p_key_hash, ws, 1)
  on conflict (bucket, key_hash, window_start) do update set hits = r.hits + 1
  returning r.hits into n;
  -- Limpieza ocasional (≈1 de cada 200 llamadas) de ventanas antiguas: datos efímeros, sin valor histórico.
  if random() < 0.005 then
    delete from public.sm_rate_limits where window_start < now() - interval '2 days';
  end if;
  return jsonb_build_object(
    'ok', n <= p_max,
    'hits', n,
    'retry_after', greatest(1, ceil(extract(epoch from (ws + make_interval(secs => p_window_seconds) - now())))::integer)
  );
end $$;

revoke all on function public.sm_rate_limit_hit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.sm_rate_limit_hit(text, text, integer, integer) to service_role;

commit;
