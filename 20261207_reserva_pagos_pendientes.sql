-- =====================================================================================
-- SOLUCAR MÁS | V3.0 Fase 1 · Reservas vencidas con pago en curso
-- Archivo:   supabase/sql/20261207_reserva_pagos_pendientes.sql
-- Depende:   supabase/sql/20261206_reserva_stock.sql (debe estar aplicada antes).
-- Tipo:      ADITIVA. Reemplaza SOLO sm_release_expired_stock (función creada por la migración
--            20261206, no por producción) y agrega sm_expired_payment_candidates.
-- Reversión: supabase/sql/20261207_reserva_pagos_pendientes_reversion.sql
--
-- Problema que corrige: un pedido 'pending' YA TIENE token de Transbank (el cliente fue enviado
-- a pagar). Si su reserva vencía, la liberación automática devolvía las unidades al stock aunque
-- el banco todavía pudiera estar procesando el pago. Ahora:
--   * sm_release_expired_stock ya NO libera pedidos 'pending' con token.
--   * La función webpay consulta a Transbank esos pedidos (sm_expired_payment_candidates) y solo
--     libera si el banco confirma que no hubo pago; si el banco dice AUTHORIZED, pasa a 'review'
--     y la reserva se mantiene para conciliar. Si Transbank no responde, no se toca nada.
-- =====================================================================================
begin;

do $$ begin
  if to_regprocedure('public.sm_release_order_stock(uuid,text)') is null
     or to_regclass('public.store_stock_reservations') is null then
    raise exception 'Aplica primero supabase/sql/20261206_reserva_stock.sql';
  end if;
end $$;

create or replace function public.sm_release_expired_stock()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select distinct s.order_id from public.store_stock_reservations s
           join public.webpay_orders o on o.id = s.order_id
           where s.state = 'held' and s.expires_at < now()
             and (o.status in ('creating','aborted','failed','rejected')
                  -- 'pending' SIN token: nunca llegó a Transbank, no hay pago posible.
                  or (o.status = 'pending' and o.token_ws is null))
  loop
    n := n + public.sm_release_order_stock(r.order_id, 'vencida');
  end loop;
  return n;
end $$;

-- Pedidos con pago enviado a Transbank cuya reserva venció: la función webpay los verifica con el banco.
create or replace function public.sm_expired_payment_candidates(p_limit integer default 5)
returns table (id uuid, token_ws text, environment text) language sql security definer set search_path = '' stable as $$
  select o.id, o.token_ws, o.environment
  from public.webpay_orders o
  where o.status = 'pending' and o.token_ws is not null
    and exists (select 1 from public.store_stock_reservations s
                where s.order_id = o.id and s.state = 'held' and s.expires_at < now())
  order by o.updated_at
  limit greatest(1, least(coalesce(p_limit, 5), 20));
$$;

revoke all on function public.sm_release_expired_stock() from public, anon, authenticated;
grant execute on function public.sm_release_expired_stock() to service_role;
revoke all on function public.sm_expired_payment_candidates(integer) from public, anon, authenticated;
grant execute on function public.sm_expired_payment_candidates(integer) to service_role;

commit;
