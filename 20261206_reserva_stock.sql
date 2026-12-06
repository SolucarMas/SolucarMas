-- =====================================================================================
-- SOLUCAR MÁS | Reserva atómica de stock antes del pago (Webpay Plus)
-- Archivo: supabase/sql/20261206_reserva_stock.sql
-- Orden:   ejecutar DESPUÉS de 20261104_webpay_orders.sql y 20261129_postventa.sql,
--          y ANTES de desplegar la versión de la función webpay que llama a
--          sm_reserve_order_stock / sm_release_order_stock.
-- Tipo:    100 % ADITIVA. No borra tablas, columnas, pedidos ni productos.
--          Reemplaza la definición de finalize_webpay_sale (misma firma, mismos permisos).
-- Reversión: supabase/sql/20261206_reserva_stock_reversion.sql
--
-- Modelo:
--   * store_products.stock pasa a significar "unidades disponibles para vender".
--     Al iniciar el pago se descuentan TODAS las unidades de TODAS las líneas en una sola
--     transacción (todo o nada), con bloqueo de filas ordenado por id (sin interbloqueos).
--   * Si el pago se rechaza, se anula, falla al crearse o la reserva vence sin pago,
--     las unidades vuelven al stock (una sola vez: el estado de la reserva lo impide dos veces).
--   * Al confirmar el pago, la reserva se marca "consumed": NO se descuenta de nuevo.
--     Una confirmación repetida termina en finalized_at y no toca el stock.
--   * stock NULL = control manual (comportamiento anterior): no se reserva y la venta queda
--     en inventory_status = 'review' para revisión humana, igual que antes.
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
-- finalize_webpay_sale v2 (misma firma). Cambios respecto de 20261129_postventa.sql:
--   * Con reserva vigente: la consume sin volver a descontar.
--   * Sin reserva (pedido anterior a esta migración o reserva vencida): intenta tomar todas
--     las líneas con stock controlado en un solo paso; si falta alguna, NO descuenta ninguna
--     y deja inventory_status = 'review' con el detalle (nunca un descuento parcial).
--   * Repetir la confirmación no hace nada (finalized_at).
-- -------------------------------------------------------------------------------------
create or replace function public.finalize_webpay_sale(p_id uuid, p_response jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.webpay_orders%rowtype; line record; available integer;
  notes jsonb := '[]'::jsonb; short boolean := false; held integer := 0;
begin
  select * into strict o from public.webpay_orders where id = p_id for update;
  if o.finalized_at is not null then return; end if;
  if o.status not in ('processing','review') or p_response->>'status' is distinct from 'AUTHORIZED'
     or p_response->>'response_code' is distinct from '0' or p_response->>'buy_order' is distinct from o.buy_order
     or p_response->>'session_id' is distinct from o.session_id or (p_response->>'amount')::numeric is distinct from o.amount_clp then
    raise exception 'Transacción no validada';
  end if;
  if o.environment = 'production' then
    select count(*) into held from public.store_stock_reservations where order_id = p_id and state = 'held';
    if held > 0 then
      update public.store_stock_reservations set state = 'consumed', closed_at = now(), close_reason = 'pago autorizado'
      where order_id = p_id and state = 'held';
      -- Líneas sin control de stock (NULL) se informan para revisión, como antes.
      for line in select value->>'id' as id, max(value->>'nombre') as nombre, sum((value->>'cantidad')::integer)::integer as qty
                  from jsonb_array_elements(o.items) group by 1 order by 1 loop
        if not exists (select 1 from public.store_stock_reservations where order_id = p_id and product_id = line.id) then
          notes := notes || jsonb_build_array(jsonb_build_object('id', line.id, 'nombre', line.nombre, 'cantidad', line.qty, 'disponible', null, 'motivo', 'stock sin control'));
        end if;
      end loop;
    else
      -- Paso 1: bloquear y verificar todo.
      for line in select value->>'id' as id, max(value->>'nombre') as nombre, sum((value->>'cantidad')::integer)::integer as qty
                  from jsonb_array_elements(o.items) group by 1 order by 1 loop
        select p.stock into available from public.store_products p where p.id = line.id for update;
        if not found or available is null then
          notes := notes || jsonb_build_array(jsonb_build_object('id', line.id, 'nombre', line.nombre, 'cantidad', line.qty, 'disponible', available, 'motivo', 'stock sin control'));
        elsif available < line.qty then
          short := true;
          notes := notes || jsonb_build_array(jsonb_build_object('id', line.id, 'nombre', line.nombre, 'cantidad', line.qty, 'disponible', available, 'motivo', 'stock insuficiente'));
        end if;
      end loop;
      -- Paso 2: solo si TODAS las líneas controladas alcanzan.
      if not short then
        for line in select value->>'id' as id, sum((value->>'cantidad')::integer)::integer as qty
                    from jsonb_array_elements(o.items) group by 1 order by 1 loop
          update public.store_products set stock = stock - line.qty where id = line.id and stock is not null;
          if found then
            insert into public.store_stock_reservations(order_id, product_id, qty, state, expires_at, closed_at, close_reason)
            values (p_id, line.id, line.qty, 'consumed', now(), now(), 'descontado al confirmar')
            on conflict (order_id, product_id) do update set state = 'consumed', qty = excluded.qty, closed_at = now(), close_reason = excluded.close_reason;
          end if;
        end loop;
      end if;
    end if;
    if o.user_id is not null then
      insert into public.customer_orders(user_id, order_number, status, total_clp, items, created_at)
      values (o.user_id, o.buy_order, 'Pago recibido', o.amount_clp, o.items, now())
      on conflict (order_number) do nothing;
    end if;
    insert into public.webpay_mail_outbox(order_id, kind) values (p_id,'customer'), (p_id,'store') on conflict do nothing;
  end if;
  update public.webpay_orders set status = 'authorized', tbk_response = p_response, finished_at = now(), updated_at = now(), finalized_at = now(),
    inventory_status = case when o.environment = 'integration' then 'test' when notes = '[]'::jsonb then 'ok' else 'review' end,
    inventory_notes = notes,
    stock_reservation = case when o.environment = 'integration' then o.stock_reservation when short then 'insufficient' else 'consumed' end
  where id = p_id;
end $$;

revoke all on function public.sm_reserve_order_stock(uuid, integer) from public, anon, authenticated;
revoke all on function public.sm_release_order_stock(uuid, text) from public, anon, authenticated;
revoke all on function public.sm_release_expired_stock() from public, anon, authenticated;
revoke all on function public.finalize_webpay_sale(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.sm_reserve_order_stock(uuid, integer) to service_role;
grant execute on function public.sm_release_order_stock(uuid, text) to service_role;
grant execute on function public.sm_release_expired_stock() to service_role;
grant execute on function public.finalize_webpay_sale(uuid, jsonb) to service_role;

commit;

-- Opcional (si el proyecto tiene pg_cron habilitado): liberar reservas vencidas cada 5 minutos.
-- select cron.schedule('sm-liberar-reservas', '*/5 * * * *', $$select public.sm_release_expired_stock()$$);
