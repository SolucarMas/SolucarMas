-- Solamente hechos técnicos e índices públicos de fabricantes. Sin datos de clientes ni patentes.
create table public.sm_manual_cache(
 source_id text primary key check (source_id ~ '^[a-z0-9_-]{2,120}$'),
 result jsonb check (result is null or (jsonb_typeof(result) = 'object' and pg_column_size(result)<65536)),
 checked_at timestamptz,
 expires_at timestamptz not null default '-infinity',
 lease_until timestamptz not null default '-infinity',
 enabled boolean not null default true
);
alter table public.sm_manual_cache enable row level security;
revoke all on table public.sm_manual_cache from public,anon,authenticated;
grant select,insert,update on table public.sm_manual_cache to service_role;
create policy manual_worker on public.sm_manual_cache for all to service_role using (true) with check (true);
-- Inicio atómico de una sola descarga aunque varios clientes vean el mismo modelo.
create function public.sm_claim_manual(p_key text)
returns boolean language sql volatile security invoker set search_path='' as $$
 with lease as (
   insert into public.sm_manual_cache as m(source_id,lease_until)
    values (p_key,now()+interval '1 minute')
    on conflict (source_id) do update set lease_until=excluded.lease_until
     where m.enabled and m.lease_until<=now() and m.expires_at<=now()
    returning 1
 ) select exists(select from lease);
$$;
revoke all on function public.sm_claim_manual(text) from public,anon,authenticated;
grant execute on function public.sm_claim_manual(text) to service_role;
notify pgrst, 'reload schema';
