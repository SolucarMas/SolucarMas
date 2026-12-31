-- Catálogo externo destinado exclusivamente a cotizar. No se escriben productos de venta.
create function public.sm_mr_norm(t text) returns text language sql immutable strict parallel safe
set search_path = '' as $fn$
 select trim(regexp_replace(translate(lower(t),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g'))
$fn$;
revoke all on function public.sm_mr_norm(text) from public;
grant execute on function public.sm_mr_norm(text) to authenticated,anon;

create function public.sm_mr_valid(rows_in jsonb) returns boolean language sql immutable strict set search_path='' as $fn$
 select not exists (select 1 from jsonb_array_elements(rows_in) a
 where (jsonb_typeof(a)='array' and jsonb_array_length(a)=4
 and jsonb_typeof(a->0)='string' and length(a->>0) between 1 and 60
 and jsonb_typeof(a->1)='string' and length(a->>1) between 1 and 180
 and (a->>2) ~ '^(19|20)[0-9]{2}$' and (a->>3) ~ '^(19|20)[0-9]{2}$'
 and (a->>2)<=(a->>3)) is not true)
$fn$;
revoke all on function public.sm_mr_valid(jsonb) from public;
grant execute on function public.sm_mr_valid(jsonb) to authenticated;
create table public.sm_mr_parts(
 sku text primary key check (sku ~ '^[0-9A-Z][0-9A-Z._/-]{1,47}$'),
 name text not null check(length(trim(name)) between 2 and 120),
 family text not null check (family in ('accesorios','baterias-para-auto','carroceria','electricos','embrague-y-transmision','encendido','filtros','frenos','herramientas','iluminacion','limpieza-y-cuidado-del-vehiculo','lubricantes','motor','selladores-y-adhesivos','sistema-de-combustible','suspension-y-direccion')),
 brand text not null check(length(trim(brand)) between 1 and 64),
 spec text not null default '' check(length(spec)<=140),
 applications jsonb not null default '[]'::jsonb
   check(jsonb_typeof(applications)='array' and jsonb_array_length(applications)<=2000 and public.sm_mr_valid(applications)),
 active boolean not null default true,
 search_text text generated always as
 (public.sm_mr_norm(sku || ' ' || name || ' ' || brand || ' ' || spec || ' ' || family || ' ' || applications::text)) stored
);
alter table public.sm_mr_parts enable row level security;
revoke all on public.sm_mr_parts from public,anon,authenticated;
grant select on public.sm_mr_parts to anon,authenticated;
grant insert(sku,name,family,brand,spec,applications,active),update(sku,name,family,brand,spec,applications,active)
 on public.sm_mr_parts to authenticated;
create policy mr_public on public.sm_mr_parts for select to anon, authenticated using(active);
create policy mr_admin_read on public.sm_mr_parts for select to authenticated using((select public.is_store_admin()));
create policy mr_admin_add on public.sm_mr_parts for insert to authenticated with check((select public.is_store_admin()));
create policy mr_admin_edit on public.sm_mr_parts for update to authenticated using((select public.is_store_admin())) with check((select public.is_store_admin()));
create index mr_family on public.sm_mr_parts(family,name,sku) where active;
create index mr_name on public.sm_mr_parts(name,sku) where active;

-- Cada aplicación contiene marca, variante, año inicial y año final. Una coincidencia no certifica compatibilidad.
create function public.sm_mr_search(q text default '',f text default '',make text default '',model text default '',yr integer default 0,off integer default 0)
 returns jsonb language sql stable security invoker set search_path = '' set statement_timeout='5s' as $fn$
with inputs as (
 select public.sm_mr_norm(left(coalesce(q,''),100)) term,
 public.sm_mr_norm(left(coalesce(make,''),60)) car,public.sm_mr_norm(left(coalesce(model,''),90)) variant
), args as (
 select *,array(select '%'||case when length(w)>4 then regexp_replace(w,'s$','') else w end||'%'
  from regexp_split_to_table(term,' ') w where w not in ('','de','del','para','la','el','y') limit 14) tokens
 from inputs
), hits as materialized (
 select p.sku, p.name, p.sku=upper(trim(q)) exact
 from public.sm_mr_parts p cross join args a
 where p.active and (f='' or p.family=f) and p.search_text like all (a.tokens)
 and (a.term not in ('embrague','embragues') or p.name ilike '%embrague%')
 and (a.term not in ('bujia','bujias') or p.name ilike '%bujía%' or p.name ilike '%bujia%')
 and ((a.car='' and a.variant='' and yr=0 and
      (cardinality(a.tokens)<2 or public.sm_mr_norm(p.sku||' '||p.name||' '||p.spec||' '||p.brand||' '||p.family) like all(a.tokens))) or exists (
    select 1 from jsonb_array_elements(p.applications) r
    where (a.car='' or public.sm_mr_norm(r->>0)=a.car)
      and (a.variant='' or (' '||public.sm_mr_norm(r->>1)||' ') like ('% '||a.variant||' %'))
      and (cardinality(a.tokens)=0 or public.sm_mr_norm(p.sku||' '||p.name||' '||p.spec||' '||p.brand||' '||p.family||' '||r::text) like all (a.tokens))
      and (yr=0 or yr between (r->>2)::int and (r->>3)::int)))
), slice as (select * from hits order by exact desc,name,sku limit 12 offset greatest(0,off))
select jsonb_build_object('total',(select count(*) from hits),'items',coalesce((
 select jsonb_agg(jsonb_build_object('sku',p.sku,'name',p.name,'brand',p.brand,'spec',p.spec,'family',p.family,'applications',p.applications) order by s.exact desc,s.name,s.sku)
 from slice s join public.sm_mr_parts p using(sku)), '[]'::jsonb))
$fn$;
revoke all on function public.sm_mr_search(text,text,text,text,int,int) from public;
grant execute on function public.sm_mr_search(text,text,text,text,int,int) to anon,authenticated;
