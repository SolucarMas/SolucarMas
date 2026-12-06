-- =====================================================================================
-- SOLUCAR MÁS | REVERSIÓN de 20261206_reserva_stock.sql
-- Qué hace (en este orden, en una transacción):
--   1. Devuelve al stock TODAS las reservas aún 'held' (pedidos no pagados).
--   2. Elimina las funciones nuevas (sm_finalize_reserved_sale, sm_reserve_order_stock,
--      sm_release_order_stock, sm_release_expired_stock). finalize_webpay_sale nunca se modificó.
-- NO elimina la tabla store_stock_reservations ni la columna webpay_orders.stock_reservation:
-- quedan como registro histórico. Si de verdad quieres quitarlas, al final hay líneas comentadas.
-- IMPORTANTE: antes de revertir SQL, vuelve a desplegar la versión anterior de la función webpay
-- (la que no llama a sm_reserve_order_stock ni a sm_finalize_reserved_sale), o los pagos nuevos fallarán al iniciar.
-- =====================================================================================
begin;
update public.store_products p set stock = p.stock + r.qty
from public.store_stock_reservations r
where r.state = 'held' and r.product_id = p.id and p.stock is not null;
update public.store_stock_reservations set state = 'released', closed_at = now(), close_reason = 'reversion' where state = 'held';
drop function if exists public.sm_finalize_reserved_sale(uuid, jsonb);
drop function if exists public.sm_reserve_order_stock(uuid, integer);
drop function if exists public.sm_release_order_stock(uuid, text);
drop function if exists public.sm_release_expired_stock();
commit;
-- Opcional y DESTRUCTIVO (pierdes el historial de reservas); no ejecutar sin respaldo:
-- alter table public.webpay_orders drop column if exists stock_reservation;
-- drop table if exists public.store_stock_reservations;
-- Si programaste pg_cron: select cron.unschedule('sm-liberar-reservas');
