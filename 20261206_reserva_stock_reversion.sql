-- =====================================================================================
-- SOLUCAR MÁS | REVERSIÓN de 20261206_reserva_stock.sql
-- Qué hace (en este orden, en una transacción):
--   1. Devuelve al stock TODAS las reservas aún 'held' (pedidos no pagados).
--   2. Restaura finalize_webpay_sale a la versión de 20261129_postventa.sql.
--   3. Elimina las funciones nuevas (sm_reserve_order_stock, sm_release_order_stock,
--      sm_release_expired_stock).
-- NO elimina la tabla store_stock_reservations ni la columna webpay_orders.stock_reservation:
-- quedan como registro histórico. Si de verdad quieres quitarlas, al final hay líneas comentadas.
-- IMPORTANTE: antes de revertir SQL, vuelve a desplegar la versión anterior de la función webpay
-- (la que no llama a sm_reserve_order_stock), o los pagos nuevos fallarán al iniciar.
-- =====================================================================================
begin;
update public.store_products p set stock = p.stock + r.qty
from public.store_stock_reservations r
where r.state = 'held' and r.product_id = p.id and p.stock is not null;
update public.store_stock_reservations set state = 'released', closed_at = now(), close_reason = 'reversion' where state = 'held';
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
drop function if exists public.sm_reserve_order_stock(uuid, integer);
drop function if exists public.sm_release_order_stock(uuid, text);
drop function if exists public.sm_release_expired_stock();
commit;
-- Opcional y DESTRUCTIVO (pierdes el historial de reservas); no ejecutar sin respaldo:
-- alter table public.webpay_orders drop column if exists stock_reservation;
-- drop table if exists public.store_stock_reservations;
-- Si programaste pg_cron: select cron.unschedule('sm-liberar-reservas');
