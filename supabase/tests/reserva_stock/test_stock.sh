#!/bin/bash
set -u
P="psql -h /tmp/pgtest -p 55432 -U postgres -d sm -v ON_ERROR_STOP=1 -qAt"
ok(){ echo "PASS: $1"; }; bad(){ echo "FAIL: $1 (obtenido: $2)"; FAILS=$((FAILS+1)); }
FAILS=0
check(){ local got; got=$($P -c "$2"); [ "$got" == "$3" ] && ok "$1" || bad "$1" "$got"; }
mkorder(){ # id items
$P -c "insert into public.webpay_orders(id,buy_order,session_id,amount_clp,items,customer,environment,status) values ('$1','BO-$1','S-$1',1000,'$2'::jsonb,'{}'::jsonb,'production','creating')"; }
resp(){ echo "{\"status\":\"AUTHORIZED\",\"response_code\":\"0\",\"buy_order\":\"BO-$1\",\"session_id\":\"S-$1\",\"amount\":1000}"; }
$P -c "truncate public.webpay_orders cascade; delete from public.store_products; insert into public.store_products(id,name,price_clp,stock) values ('ultimo','Filtro última unidad',1000,1),('aceite','Aceite',1000,5),('pastilla','Pastillas',1000,1),('manual','Manual',1000,null)"
A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
mkorder $A '[{"id":"ultimo","nombre":"Filtro","cantidad":1}]'; mkorder $B '[{"id":"ultimo","nombre":"Filtro","cantidad":1}]'
echo "--- 1. Dos clientes compran la última unidad al mismo tiempo (dos transacciones reales)"
( $P -c "begin; select public.sm_reserve_order_stock('$A'); select pg_sleep(2); commit;" > /tmp/pgtest/t1.out 2>&1 ) &
sleep 0.5
T0=$(date +%s.%N)
( $P -c "begin; select public.sm_reserve_order_stock('$B'); commit;" > /tmp/pgtest/t2.out 2>&1 ) &
wait; T1=$(date +%s.%N)
echo "  T1: $(cat /tmp/pgtest/t1.out | head -1)"; echo "  T2: $(cat /tmp/pgtest/t2.out | head -1)  (esperó $(printf '%.1f' $(echo "$T1-$T0"|bc)) s por el bloqueo)"
check "T1 reservó" "select stock_reservation||'/'||status from public.webpay_orders where id='$A'" "held/creating"
check "T2 rechazado sin descontar" "select stock_reservation||'/'||status from public.webpay_orders where id='$B'" "insufficient/failed"
check "stock final 0 (nunca negativo)" "select stock from public.store_products where id='ultimo'" "0"
echo "--- 2. Pago de A confirmado dos veces: no descuenta dos veces"
$P -c "update public.webpay_orders set status='processing' where id='$A'"
$P -c "select public.sm_finalize_reserved_sale('$A','$(resp $A)'::jsonb)"
$P -c "update public.webpay_orders set status='processing' where id='$A'"  # simula carrera: reintento con estado processing
$P -c "select public.sm_finalize_reserved_sale('$A','$(resp $A)'::jsonb)"
check "A autorizado, inventario ok, reserva consumida" "select status||'/'||inventory_status||'/'||stock_reservation from public.webpay_orders where id='$A'" "processing/ok/consumed"
check "stock sigue en 0 tras confirmación repetida" "select stock from public.store_products where id='ultimo'" "0"
check "reserva consumida una vez" "select string_agg(state||':'||qty,',') from public.store_stock_reservations where order_id='$A'" "consumed:1"
$P -c "update public.webpay_orders set status='authorized' where id='$A'"
echo "--- 3. Carrito con varias líneas y stock insuficiente en una"
C=00000000-0000-0000-0000-00000000000c
mkorder $C '[{"id":"aceite","nombre":"Aceite","cantidad":2},{"id":"pastilla","nombre":"Pastillas","cantidad":2}]'
check "reserva rechazada con detalle" "select (public.sm_reserve_order_stock('$C'))->'faltantes'->0->>'id'" "pastilla"
check "ninguna línea descontada" "select string_agg(id||'='||stock,',' order by id) from public.store_products where id in ('aceite','pastilla')" "aceite=5,pastilla=1"
check "pedido C failed/insufficient" "select status||'/'||stock_reservation from public.webpay_orders where id='$C'" "failed/insufficient"
check "sin reservas para C" "select count(*) from public.store_stock_reservations where order_id='$C'" "0"
echo "--- 4. Pago rechazado: libera una sola vez"
D=00000000-0000-0000-0000-00000000000d
mkorder $D '[{"id":"aceite","nombre":"Aceite","cantidad":2},{"id":"pastilla","nombre":"Pastillas","cantidad":1}]'
$P -c "select public.sm_reserve_order_stock('$D')" >/dev/null
check "reserva todo-o-nada OK" "select string_agg(id||'='||stock,',' order by id) from public.store_products where id in ('aceite','pastilla')" "aceite=3,pastilla=0"
$P -c "update public.webpay_orders set status='rejected' where id='$D'"
check "liberación devuelve 2 líneas" "select public.sm_release_order_stock('$D','rechazado')" "2"
check "liberación repetida no devuelve nada" "select public.sm_release_order_stock('$D','rechazado')" "0"
check "stock restaurado exacto" "select string_agg(id||'='||stock,',' order by id) from public.store_products where id in ('aceite','pastilla')" "aceite=5,pastilla=1"
echo "--- 5. Reserva vencida de pedido abandonado"
E=00000000-0000-0000-0000-00000000000e
mkorder $E '[{"id":"aceite","nombre":"Aceite","cantidad":1}]'
$P -c "select public.sm_reserve_order_stock('$E')" >/dev/null; $P -c "update public.webpay_orders set status='pending' where id='$E'"
check "pendiente no vencida no se libera" "select public.sm_release_expired_stock()" "0"
$P -c "update public.store_stock_reservations set expires_at=now()-interval '1 minute' where order_id='$E'"
check "vencida se libera" "select public.sm_release_expired_stock()" "1"
check "stock aceite vuelve a 5" "select stock from public.store_products where id='aceite'" "5"
echo "--- 6. Pedido en processing con reserva vencida NO se libera (banco respondiendo)"
F=00000000-0000-0000-0000-00000000000f
mkorder $F '[{"id":"aceite","nombre":"Aceite","cantidad":1}]'
$P -c "select public.sm_reserve_order_stock('$F')" >/dev/null; $P -c "update public.webpay_orders set status='processing' where id='$F'; update public.store_stock_reservations set expires_at=now()-interval '1 minute' where order_id='$F'"
check "no libera processing" "select public.sm_release_expired_stock()" "0"
check "aceite sigue 4" "select stock from public.store_products where id='aceite'" "4"
$P -c "select public.sm_finalize_reserved_sale('$F','$(resp $F)'::jsonb)"
check "F consumido, aceite 4" "select stock_reservation||'/'||(select stock from public.store_products where id='aceite') from public.webpay_orders where id='$F'" "consumed/4"
echo "--- 7. Pedido antiguo sin reserva y stock insuficiente en una línea: sin descuento parcial"
G=00000000-0000-0000-0000-000000000010
mkorder $G '[{"id":"aceite","nombre":"Aceite","cantidad":1},{"id":"pastilla","nombre":"Pastillas","cantidad":3}]'
$P -c "update public.webpay_orders set status='processing' where id='$G'"
$P -c "select public.sm_finalize_reserved_sale('$G','$(resp $G)'::jsonb)"
check "G en revisión, sin descuento parcial (finalize desplegado descontó aceite y se devolvió)" "select inventory_status||'/'||stock_reservation||'/'||(select string_agg(id||'='||stock,',' order by id) from public.store_products where id in ('aceite','pastilla')) from public.webpay_orders where id='$G'" "review/insufficient/aceite=4,pastilla=1"
check "G queda autorizado (el cliente pagó)" "select status from public.webpay_orders where id='$G'" "authorized"
echo "--- 8. Pedido antiguo sin reserva con stock suficiente: descuenta todo una vez"
H=00000000-0000-0000-0000-000000000011
mkorder $H '[{"id":"aceite","nombre":"Aceite","cantidad":2},{"id":"manual","nombre":"Manual","cantidad":1}]'
$P -c "update public.webpay_orders set status='processing' where id='$H'"
$P -c "select public.sm_finalize_reserved_sale('$H','$(resp $H)'::jsonb)"
$P -c "select public.sm_finalize_reserved_sale('$H','$(resp $H)'::jsonb)"
check "H descuenta aceite 2; manual queda en revisión" "select inventory_status||'/'||(select stock from public.store_products where id='aceite') from public.webpay_orders where id='$H'" "review/2"
echo "--- 8b. Respuesta bancaria inválida: todo se revierte, la reserva sigue vigente"
K=00000000-0000-0000-0000-000000000014
mkorder $K '[{"id":"aceite","nombre":"Aceite","cantidad":1}]'
$P -c "select public.sm_reserve_order_stock('$K')" >/dev/null; $P -c "update public.webpay_orders set status='processing' where id='$K'"
got=$($P -c "select public.sm_finalize_reserved_sale('$K','{\"status\":\"FAILED\"}'::jsonb)" 2>&1 | grep -c "no validada"); [ "$got" == "1" ] && ok "finalize rechaza respuesta inválida" || bad "finalize rechaza respuesta inválida" "$got"
check "reserva sigue held y stock sin cambios" "select (select state from public.store_stock_reservations where order_id='$K')||'/'||(select stock from public.store_products where id='aceite')" "held/1"
echo "--- 8c. Dos confirmaciones simultáneas del mismo pago"
( $P -c "begin; select public.sm_finalize_reserved_sale('$K','$(resp $K)'::jsonb); select pg_sleep(1); commit;" >/dev/null 2>&1 ) &
sleep 0.3; ( $P -c "select public.sm_finalize_reserved_sale('$K','$(resp $K)'::jsonb)" >/dev/null 2>&1 ) & wait
check "un solo descuento con confirmación concurrente" "select (select stock from public.store_products where id='aceite')||'/'||stock_reservation||'/'||status from public.webpay_orders where id='$K'" "1/consumed/authorized"
echo "--- 9. Integración (pruebas Transbank) no toca stock real"
I=00000000-0000-0000-0000-000000000012
$P -c "insert into public.webpay_orders(id,buy_order,session_id,amount_clp,items,customer,environment,status) values ('$I','BO-$I','S-$I',1000,'[{\"id\":\"aceite\",\"cantidad\":1}]','{}','integration','creating')"
check "integración omitida" "select public.sm_reserve_order_stock('$I')->>'omitido'" "integration"
check "aceite sigue 1" "select stock from public.store_products where id='aceite'" "1"
echo "--- 10. Permisos: anon/authenticated no pueden ejecutar"
for r in anon authenticated; do got=$($P -c "set role $r; select public.sm_finalize_reserved_sale('$A','{}'::jsonb)" 2>&1 | grep -c "permission denied"); [ "$got" == "1" ] && ok "$r no puede confirmar" || bad "$r no puede confirmar" "$got"; got=$($P -c "set role $r; select public.sm_reserve_order_stock('$A')" 2>&1 | grep -c "permission denied"); [ "$got" == "1" ] && ok "$r sin permiso" || bad "$r sin permiso" "$got"; done
got=$($P -c "set role anon; select * from public.store_stock_reservations" 2>&1 | grep -c "permission denied"); [ "$got" == "1" ] && ok "anon no lee reservas" || bad "anon no lee reservas" "$got"
echo "TOTAL FALLOS: $FAILS"
