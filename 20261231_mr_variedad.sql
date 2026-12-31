-- Orden estable para mezclar los tipos de repuesto sin repetir códigos entre páginas.
CREATE OR REPLACE FUNCTION public.sm_mr_search(q text DEFAULT ''::text, f text DEFAULT ''::text, make text DEFAULT ''::text, model text DEFAULT ''::text, yr integer DEFAULT 0, off integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY INVOKER
 SET search_path TO ''
 SET statement_timeout TO '5s'
AS $function$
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
), diverse as (
 select h.*,
   row_number() over (partition by h.name order by h.sku) type_position,
   coalesce(array_position(array['Kit de embrague','Amortiguador','Filtro de aceite','Juego de pastillas de freno','Bujía','Batería','Alternador','Correa de distribución','Bandeja de suspensión','Óptico','Bomba de agua','Farol trasero','Disco de freno','Ampolleta halógena','Bobina de encendido','Maza de rueda','Filtro de aire','Aceite']::text[],h.name),99) priority
 from hits h
), slice as (select * from diverse order by exact desc,type_position,priority,name,sku limit 12 offset greatest(0,off))
select jsonb_build_object('total',(select count(*) from hits),'items',coalesce((
 select jsonb_agg(jsonb_build_object('sku',p.sku,'name',p.name,'brand',p.brand,'spec',p.spec,'family',p.family,'applications',p.applications) order by s.exact desc,s.type_position,s.priority,s.name,s.sku)
 from slice s join public.sm_mr_parts p using(sku)), '[]'::jsonb))
$function$
;
