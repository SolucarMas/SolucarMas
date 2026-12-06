-- SOLUCAR MÁS | Reversión de 20261207_limite_solicitudes.sql
-- Antes: vuelve a desplegar las Edge Functions anteriores o déjalas así: sin la función,
-- operan sin límite (fallan abiertas). La tabla solo contiene contadores efímeros (sin IP ni datos personales).
begin;
drop function if exists public.sm_rate_limit_hit(text, text, integer, integer);
drop table if exists public.sm_rate_limits;
commit;
