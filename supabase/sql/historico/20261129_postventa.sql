-- SOLUCAR MÁS | Postventa. Ejecutar después de esquema.sql y 20261104_webpay_orders.sql.
-- Requiere store_products e is_store_admin() ya instalados. No modifica compras históricas.
begin;
alter table public.store_products add column if not exists stock integer check (stock >= 0);
alter table public.webpay_orders add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.webpay_orders add column if not exists fulfillment_status text not null default 'Pago recibido' check (fulfillment_status in ('Pago recibido','En preparación','Despachado','Entregado'));
alter table public.webpay_orders add column if not exists inventory_status text not null default 'pending' check (inventory_status in ('pending','ok','review','test'));
alter table public.webpay_orders add column if not exists inventory_notes jsonb not null default '[]'::jsonb;
alter table public.webpay_orders add column if not exists tracking text;
alter table public.webpay_orders add column if not exists finalized_at timestamptz;
alter table public.customer_orders add column if not exists tracking text;
create table if not exists public.webpay_mail_outbox (
  order_id uuid not null references public.webpay_orders(id) on delete cascade,
  kind text not null check (kind in ('customer','store')),
  state text not null default 'pending' check (state in ('pending','sending','sent','failed')),
  first_attempt_at timestamptz,
  lease_until timestamptz,
  claim_id uuid,
  provider_id text,
  primary key (order_id,kind)
);
alter table public.webpay_mail_outbox enable row level security;
revoke all on public.webpay_mail_outbox from public, anon, authenticated;
grant select,update on public.webpay_mail_outbox to service_role;
-- Only the server may finalize. Row lock makes the purchase and inventory mutation atomic.
create or replace function public.finalize_webpay_sale(p_id uuid,p_response jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.webpay_orders%rowtype; item jsonb; available integer; notes jsonb := '[]'::jsonb;
begin
  select * into strict o from public.webpay_orders where id=p_id for update;
  if o.finalized_at is not null then return; end if;
  if o.status not in ('processing','review') or p_response->>'status' is distinct from 'AUTHORIZED'
     or p_response->>'response_code' is distinct from '0' or p_response->>'buy_order' is distinct from o.buy_order
     or p_response->>'session_id' is distinct from o.session_id or (p_response->>'amount')::numeric is distinct from o.amount_clp then
    raise exception 'Transacción no validada';
  end if;
  if o.environment='production' then
    for item in select value from jsonb_array_elements(o.items) order by value->>'id' loop
      select stock into available from public.store_products where id=item->>'id' for update;
      if not found or available is null or available < (item->>'cantidad')::integer then
        notes := notes || jsonb_build_array(jsonb_build_object('id',item->>'id','nombre',item->>'nombre','cantidad',item->>'cantidad','disponible',available));
      else
        update public.store_products set stock=stock-(item->>'cantidad')::integer where id=item->>'id';
      end if;
    end loop;
    if o.user_id is not null then
      insert into public.customer_orders(user_id,order_number,status,total_clp,items,created_at)
      values(o.user_id,o.buy_order,'Pago recibido',o.amount_clp,o.items,now())
      on conflict(order_number) do nothing;
    end if;
    insert into public.webpay_mail_outbox(order_id,kind) values(p_id,'customer'),(p_id,'store') on conflict do nothing;
  end if;
  update public.webpay_orders set status='authorized',tbk_response=p_response,finished_at=now(),updated_at=now(),finalized_at=now(),
    inventory_status=case when o.environment='integration' then 'test' when notes='[]'::jsonb then 'ok' else 'review' end,inventory_notes=notes where id=p_id;
end $$;
revoke all on function public.finalize_webpay_sale(uuid,jsonb) from public, anon, authenticated;
grant execute on function public.finalize_webpay_sale(uuid,jsonb) to service_role;
-- Resend conserva idempotency keys durante 24h. No reintentar automáticamente fuera de 23h desde el primer intento.
create or replace function public.claim_webpay_mail(p_id uuid,p_kind text)
returns uuid language plpgsql security definer set search_path='' as $$
declare c uuid := gen_random_uuid();
begin
  update public.webpay_mail_outbox set state='sending',claim_id=c,lease_until=now()+interval '2 minutes',first_attempt_at=coalesce(first_attempt_at,now())
  where order_id=p_id and kind=p_kind and state<>'sent' and (lease_until is null or lease_until<now())
    and (first_attempt_at is null or first_attempt_at>now()-interval '23 hours');
  if found then return c; end if; return null;
end $$;
revoke all on function public.claim_webpay_mail(uuid,text) from public, anon, authenticated;
grant execute on function public.claim_webpay_mail(uuid,text) to service_role;
-- Administradores autorizados: no devolver token_ws, session_id ni la respuesta bancaria completa.
create or replace function public.list_webpay_sales()
returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
  if not coalesce(public.is_store_admin(),false) then raise exception 'Sin autorización' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at desc),'[]'::jsonb) into result from (
    select o.id,o.buy_order,o.amount_clp,o.customer,o.items,o.environment,o.status,o.fulfillment_status,o.inventory_status,o.inventory_notes,o.tracking,o.created_at,o.finalized_at,
      o.tbk_response->>'authorization_code' as authorization_code,
      (select coalesce(jsonb_object_agg(m.kind,m.state),'{}'::jsonb) from public.webpay_mail_outbox m where m.order_id=o.id) as mail
    from public.webpay_orders o order by o.created_at desc limit 100
  ) s;
  return result;
end $$;
revoke all on function public.list_webpay_sales() from public, anon, authenticated;
grant execute on function public.list_webpay_sales() to authenticated;
create or replace function public.update_webpay_fulfillment(p_id uuid,p_status text,p_tracking text)
returns void language plpgsql security definer set search_path='' as $$
declare o public.webpay_orders%rowtype;
begin
  if not coalesce(public.is_store_admin(),false) then raise exception 'Sin autorización' using errcode='42501'; end if;
  if p_status not in ('Pago recibido','En preparación','Despachado','Entregado') or p_status is null then raise exception 'Estado inválido'; end if;
  update public.webpay_orders set fulfillment_status=p_status,tracking=nullif(left(trim(p_tracking),200),''),updated_at=now()
    where id=p_id and status='authorized' and finalized_at is not null and environment='production' returning * into o;
  if not found then raise exception 'Pedido no disponible para despacho'; end if;
  update public.customer_orders set status=o.fulfillment_status,tracking=o.tracking where order_number=o.buy_order and user_id=o.user_id;
end $$;
revoke all on function public.update_webpay_fulfillment(uuid,text,text) from public, anon, authenticated;
grant execute on function public.update_webpay_fulfillment(uuid,text,text) to authenticated;
commit;
