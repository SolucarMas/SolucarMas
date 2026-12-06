-- =====================================================================================
-- SOLUCAR MÁS | Reserva atómica de stock antes del pago (Webpay Plus)
-- Archivo: supabase/sql/20261206_reserva_stock.sql
-- Orden:   ejecutar DESPUÉS de 20261104_webpay_orders.sql y 20261129_postventa.sql,
--          y ANTES de desplegar la versión de la función webpay que llama a
--          sm_reserve_order_stock / sm_release_order_stock.
-- Tipo:    100 % ADITIVA. No borra tablas, columnas, pedidos ni productos.
--          NO modifica finalize_webpay_sale: la versión desplegada (cupones, seguimiento, outbox)
--          se conserva intacta y se llama desde el envoltorio sm_finalize_reserved_sale.
-- Reversión: supabase/sql/20261206_reserva_stock_reversion.sql
--
-- Modelo:
--   * store_products.stock pasa a significar "unidades disponibles para vender".
--     Al iniciar el pago se descuentan TODAS las unidades de TODAS las líneas en una sola
--     transacción (todo o nada), con bloqueo de filas ordenado por id (sin interbloqueos).
--   * Si el pago se rechaza, se anula, falla al crearse o la reserva vence sin pago,
--     las unidades vuelven al stock (una sola vez: el estado de la reserva lo impide dos veces).
--   * Al confirmar el pago, la reserva se marca "consumed" y el descuento neto es uno solo.
--     Una confirmación repetida termina en finalized_at y no toca el stock.
--   * La función webpay desplegada ya rechaza en producción productos con stock NULL.
--   * Ambiente 'integration' (pruebas Transbank): no se toca el stock real.
-- =====================================================================================
begin;

create table if not exists public.store_stock_reservations (
  order_id   uuid        not null references public.webpay_orders(id) on delete cascade,
  product_id text        not null,
  qty        integer     not null check (qty between 1 and 20),
  state      text        not null default 'held' check (state in ('held','consumed','released')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at  timestamptz,
  close_reason text,
  primary key (order_id, product_id)
);
create index if not exists store_stock_reservations_held_idx
  on public.store_stock_reservations (expires_at) where state = 'held';
alter table public.store_stock_reservations enable row level security;
revoke all on public.store_stock_reservations from public, anon, authenticated;
grant select on public.store_stock_reservations to service_role;

alter table public.webpay_orders add column if not exists stock_reservation text not null default 'none'
  check (stock_reservation in ('none','held','consumed','released','insufficient','manual'));

-- -------------------------------------------------------------------------------------
-- Reserva: todo o nada. Devuelve {ok:true} o {ok:false, faltantes:[...]}.
-- Si falta stock en cualquier línea, el pedido queda 'failed' y NO se descuenta nada.
-- -------------------------------------------------------------------------------------
create or replace function public.sm_reserve_order_stock(p_order uuid, p_minutes integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  o public.webpay_orders%rowtype;
  line record;
  available integer;
  short jsonb := '[]'::jsonb;
  managed integer := 0;
begin
  if p_minutes is null or p_minutes < 5 or p_minutes > 120 then raise exception 'Duración de reserva inválida'; end if;
  perform public.sm_release_expired_stock();
  select * into strict o from public.webpay_orders where id = p_order for update;
  if o.environment <> 'production' then return jsonb_build_object('ok', true, 'omitido', 'integration'); end if;
  if o.stock_reservation in ('held','consumed') then return jsonb_build_object('ok', true, 'repetido', true); end if;
  if o.status <> 'creating' then raise exception 'El pedido no está en creación (%).', o.status; end if;

  -- Paso 1: bloquear y verificar TODAS las líneas (orden por id para evitar interbloqueos).
  for line in
    select value->>'id' as id, max(value->>'nombre') as nombre, sum((value->>'cantidad')::integer)::integer as qty
    from jsonb_array_elements(o.items) group by 1 order by 1
  loop
    select p.stock into available from public.store_products p where p.id = line.id for update;
    if not found then
      short := short || jsonb_build_array(jsonb_build_object('id', line.id, 'nombre', line.nombre, 'cantidad', line.qty, 'disponible', 0));
    elsif available is not null then
      managed := managed + 1;
      if available < line.qty then
        short := short || jsonb_build_array(jsonb_build_object('id', line.id, 'nombre', line.nombre, 'cantidad', line.qty, 'disponible', available));
      end if;
    end if;
  end loop;

  if short <> '[]'::jsonb then
    update public.webpay_orders set status = 'failed', stock_reservation = 'insufficient', finished_at = now(), updated_at = now(),
      inventory_notes = short where id = p_order;
    return jsonb_build_object('ok', false, 'faltantes', short);
  end if;

  -- Paso 2: con todas las filas bloqueadas y verificadas, descontar y registrar la reserva.
  for line in
    select value->>'id' as id, sum((value->>'cantidad')::integer)::integer as qty
    from jsonb_array_elements(o.items) group by 1 order by 1
  loop
    update public.store_products set stock = stock - line.qty where id = line.id and stock is not null;
    if found then
      insert into public.store_stock_reservations(order_id, product_id, qty, expires_at)
      values (p_order, line.id, line.qty, now() + make_interval(mins => p_minutes));
    end if;
  end loop;
  update public.webpay_orders set stock_reservation = case when managed > 0 then 'held' else 'manual' end, updated_at = now()
  where id = p_order;
  return jsonb_build_object('ok', true);
end $$;

-- -------------------------------------------------------------------------------------
-- Liberación idempotente. Nunca libera un pedido en processing/review/authorized
-- (resultado del banco pendiente o pago aprobado).
-- -------------------------------------------------------------------------------------
create or replace function public.sm_release_order_stock(p_order uuid, p_reason text default 'liberada')
returns integer language plpgsql security definer set search_path = '' as $$
declare o public.webpay_orders%rowtype; r record; n integer := 0;
begin
  select * into o from public.webpay_orders where id = p_order for update;
  if not found then return 0; end if;
  if o.status in ('processing','review','authorized') then return 0; end if;
  for r in select * from public.store_stock_reservations
           where order_id = p_order and state = 'held' order by product_id for update
  loop
    update public.store_products set stock = stock + r.qty where id = r.product_id and stock is not null;
    update public.store_stock_reservations set state = 'released', closed_at = now(), close_reason = left(coalesce(p_reason,'liberada'), 60)
    where order_id = r.order_id and product_id = r.product_id;
    n := n + 1;
  end loop;
  if n > 0 then update public.webpay_orders set stock_reservation = 'released', updated_at = now() where id = p_order; end if;
  return n;
end $$;

-- Libera reservas vencidas de pedidos que nunca llegaron a confirmarse.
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

-- -------------------------------------------------------------------------------------
-- sm_finalize_reserved_sale: envoltorio de la confirmación. NO reemplaza finalize_webpay_sale
-- (se conserva la versión DESPLEGADA, con cupones, seguimiento y outbox).
-- En una sola transacción y con las filas de producto bloqueadas:
--   1. Si el pedido tiene reserva vigente, devuelve esas unidades al stock y marca la reserva
--      'consumed'; acto seguido finalize_webpay_sale vuelve a descontarlas => neto: un solo descuento,
--      y nadie puede tomar esas unidades en medio porque las filas siguen bloqueadas.
--   2. Si no hay reserva (pedido anterior a esta migración o reserva vencida), verifica que TODAS las
--      líneas tengan stock; si alguna no alcanza, la confirmación sigue (el cliente ya pagó), NO queda
--      ninguna línea descontada (se devuelve lo que finalize_webpay_sale haya descontado) y el pedido
--      queda inventory_status='review' con el detalle, para revisión humana.
--   3. Si finalize_webpay_sale rechaza la respuesta del banco, TODO se revierte (también el paso 1).
--   4. Repetir la confirmación no hace nada: finalized_at ya está fijado.
-- -------------------------------------------------------------------------------------
create or replace function public.sm_finalize_reserved_sale(p_id uuid, p_response jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.webpay_orders%rowtype; r record; line record; available integer; short jsonb := '[]'::jsonb; held integer := 0;
  before jsonb := '{}'::jsonb; after_stock integer; restored jsonb := '[]'::jsonb; got boolean;
begin
  select * into strict o from public.webpay_orders where id = p_id for update;
  if o.finalized_at is not null then return; end if;
  if o.environment = 'production' then
    -- Bloqueo de todas las filas de producto del pedido, en orden (evita interbloqueos).
    for line in select value->>'id' as id, max(value->>'nombre') as nombre, sum((value->>'cantidad')::integer)::integer as qty
                from jsonb_array_elements(o.items) group by 1 order by 1 loop
      select p.stock into available from public.store_products p where p.id = line.id for update;
      got := found;
      before := before || jsonb_build_object(line.id, available);
      if not exists (select 1 from public.store_stock_reservations s where s.order_id = p_id and s.product_id = line.id and s.state = 'held')
         and (not got or (available is not null and available < line.qty)) then
        short := short || jsonb_build_array(jsonb_build_object('id', line.id, 'nombre', line.nombre, 'cantidad', line.qty, 'disponible', available, 'motivo', 'sin reserva vigente al confirmar'));
      end if;
    end loop;
    for r in select * from public.store_stock_reservations where order_id = p_id and state = 'held' order by product_id loop
      update public.store_products set stock = stock + r.qty where id = r.product_id and stock is not null;
      update public.store_stock_reservations set state = 'consumed', closed_at = now(), close_reason = 'pago autorizado'
      where order_id = r.order_id and product_id = r.product_id;
      held := held + 1;
    end loop;
  end if;
  perform public.finalize_webpay_sale(p_id, p_response);
  -- Nunca un descuento parcial: si faltaba stock en alguna línea, se devuelve lo que
  -- finalize_webpay_sale haya descontado en las demás (comparando con el stock previo).
  if o.environment = 'production' and short <> '[]'::jsonb then
    for line in select key as id, value as prev from jsonb_each(before) loop
      select p.stock into after_stock from public.store_products p where p.id = line.id;
      if line.prev <> 'null'::jsonb and after_stock is not null and after_stock < (line.prev)::text::integer then
        update public.store_products set stock = (line.prev)::text::integer where id = line.id;
        restored := restored || jsonb_build_array(jsonb_build_object('id', line.id, 'devuelto', (line.prev)::text::integer - after_stock));
      end if;
    end loop;
    short := short || jsonb_build_array(jsonb_build_object('motivo', 'sin descuento parcial: no se descontó ninguna línea', 'devueltas', restored));
  end if;
  if o.environment = 'production' then
    update public.webpay_orders set
      stock_reservation = case when short <> '[]'::jsonb then 'insufficient' when held > 0 then 'consumed' else stock_reservation end,
      inventory_status = case when short <> '[]'::jsonb then 'review' else inventory_status end,
      inventory_notes = case when short <> '[]'::jsonb then coalesce(inventory_notes, '[]'::jsonb) || short else inventory_notes end
    where id = p_id;
  end if;
end $$;

revoke all on function public.sm_reserve_order_stock(uuid, integer) from public, anon, authenticated;
revoke all on function public.sm_release_order_stock(uuid, text) from public, anon, authenticated;
revoke all on function public.sm_release_expired_stock() from public, anon, authenticated;
revoke all on function public.sm_finalize_reserved_sale(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.sm_reserve_order_stock(uuid, integer) to service_role;
grant execute on function public.sm_release_order_stock(uuid, text) to service_role;
grant execute on function public.sm_release_expired_stock() to service_role;
grant execute on function public.sm_finalize_reserved_sale(uuid, jsonb) to service_role;

commit;

-- Opcional (si el proyecto tiene pg_cron habilitado): liberar reservas vencidas cada 5 minutos.
-- select cron.schedule('sm-liberar-reservas', '*/5 * * * *', $$select public.sm_release_expired_stock()$$);
