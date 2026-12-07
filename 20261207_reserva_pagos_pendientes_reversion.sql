-- SOLUCAR MÁS | Reversión de 20261207_reserva_pagos_pendientes.sql
-- Restaura sm_release_expired_stock tal como la dejó 20261206_reserva_stock.sql y quita la función nueva.
-- Antes de revertir, vuelve a desplegar la versión anterior de webpay (sin «PAGOS-PENDIENTES»):
-- la nueva llama a sm_expired_payment_candidates (si falta, solo registra un aviso y sigue).
begin;
create or replace function public.sm_release_expired_stock()
returns integer language plpgsql security definer set search_path = '' as $$
declare r record; n integer := 0;
begin
  for r in select distinct s.order_id from public.store_stock_reservations s
           join public.webpay_orders o on o.id = s.order_id
           where s.state = 'held' and s.expires_at < now()
             and o.status in ('creating','pending','aborted','failed','rejected')
  loop
    n := n + public.sm_release_order_stock(r.order_id, 'vencida');
  end loop;
  return n;
end $$;
revoke all on function public.sm_release_expired_stock() from public, anon, authenticated;
grant execute on function public.sm_release_expired_stock() to service_role;
drop function if exists public.sm_expired_payment_candidates(integer);
commit;
