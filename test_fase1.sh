#!/bin/bash
# Pruebas SQL de la fase 1 (V3.0). Ejecutar después de supabase/tests/preparar_bd.sh.
set -u
cd "$(dirname "$0")/../../.."
P="psql -h /tmp/pgtest -p 55432 -U postgres -d sm -v ON_ERROR_STOP=1 -qAt"
FAILS=0; ok(){ echo "PASS: $1"; }; bad(){ echo "FAIL: $1 (obtenido: $2)"; FAILS=$((FAILS+1)); }
check(){ local got; got=$($P -c "$2" 2>&1); [ "$got" == "$3" ] && ok "$1" || bad "$1" "$got"; }
denied(){ local got; got=$($P -c "$2" 2>&1 | grep -c "permission denied"); [ "$got" == "1" ] && ok "$1" || bad "$1" "$got"; }
H64=$(printf 'a%.0s' {1..64}); H64B=$(printf 'b%.0s' {1..64})
$P -c "truncate public.webpay_orders cascade; delete from public.store_products; insert into public.store_products(id,name,price_clp,stock) values ('aceite','Aceite',1000,5)"
mk(){ $P -c "insert into public.webpay_orders(id,buy_order,session_id,amount_clp,items,customer,environment,status) values ('$1','BO-$1','S-$1',1000,'[{\"id\":\"aceite\",\"nombre\":\"Aceite\",\"cantidad\":1}]','{}','production','creating')"; $P -c "select public.sm_reserve_order_stock('$1')" >/dev/null; }
echo "--- A. Reserva vencida de un pago enviado a Transbank"
A=00000000-0000-0000-0000-0000000000a1; B=00000000-0000-0000-0000-0000000000b1; C=00000000-0000-0000-0000-0000000000c1
mk $A; $P -c "update public.webpay_orders set status='pending', token_ws='tok-$A' where id='$A'"
mk $B; $P -c "update public.webpay_orders set status='pending' where id='$B'"
mk $C; $P -c "update public.webpay_orders set status='pending', token_ws='tok-$C' where id='$C'"
$P -c "update public.store_stock_reservations set expires_at=now()-interval '1 minute' where order_id in ('$A','$B')"
check "solo se libera el pendiente SIN token" "select public.sm_release_expired_stock()" "1"
check "A (con token) mantiene su reserva" "select state from public.store_stock_reservations where order_id='$A'" "held"
check "B (sin token) liberado" "select state from public.store_stock_reservations where order_id='$B'" "released"
check "candidatos a verificar con Transbank: solo A (C no venció)" "select string_agg(id::text,',') from public.sm_expired_payment_candidates(5)" "$A"
check "stock: 5 - A - C = 3" "select stock from public.store_products where id='aceite'" "3"
$P -c "update public.webpay_orders set status='aborted' where id='$A'"
check "tras confirmar «sin pago» y abortar, la liberación procede" "select public.sm_release_order_stock('$A','vencida sin pago')" "1"
check "A ya no es candidato" "select count(*) from public.sm_expired_payment_candidates(5)" "0"
$P -c "update public.webpay_orders set status='review' where id='$C'; update public.store_stock_reservations set expires_at=now()-interval '1 minute' where order_id='$C'"
check "un pago en revisión (banco dijo AUTHORIZED) nunca se libera por vencimiento" "select public.sm_release_expired_stock()" "0"
echo "--- B. Límite de solicitudes"
for i in 1 2 3; do $P -c "select public.sm_rate_limit_hit('prueba','$H64',60,3)" >/dev/null; done
check "4.º intento bloqueado" "select (public.sm_rate_limit_hit('prueba','$H64',60,3))->>'ok'" "false"
check "otra conexión no se ve afectada" "select (public.sm_rate_limit_hit('prueba','$H64B',60,3))->>'ok'" "true"
check "otro tramo no se ve afectado" "select (public.sm_rate_limit_hit('otro','$H64',60,3))->>'ok'" "true"
check "retry_after dentro de la ventana" "select ((public.sm_rate_limit_hit('prueba','$H64',60,3))->>'retry_after')::int between 1 and 60" "t"
got=$($P -c "select public.sm_rate_limit_hit('prueba','192.168.0.1',60,3)" 2>&1 | grep -c "Clave inválida"); [ "$got" == "1" ] && ok "rechaza IP sin hash (no se guardan IP)" || bad "rechaza IP sin hash" "$got"
check "la tabla solo guarda hashes" "select count(*) from public.sm_rate_limits where key_hash !~ '^[0-9a-f]{64}$'" "0"
$P -c "insert into public.sm_rate_limits values ('prueba','$H64B',now()-interval '3 days',9)"
$P -c "do \$\$ begin for i in 1..2000 loop perform public.sm_rate_limit_hit('limpieza','$H64',60,100000); end loop; end \$\$"
check "limpieza automática de ventanas antiguas" "select count(*) from public.sm_rate_limits where window_start < now()-interval '2 days'" "0"
echo "--- C. Permisos"
for r in anon authenticated; do
  denied "$r no puede usar el límite" "set role $r; select public.sm_rate_limit_hit('prueba','$H64',60,3)"
  denied "$r no lee contadores" "set role $r; select * from public.sm_rate_limits"
  denied "$r no lista pagos pendientes" "set role $r; select * from public.sm_expired_payment_candidates(5)"
  denied "$r no libera reservas" "set role $r; select public.sm_release_expired_stock()"
done
echo "--- D. Reversión y reaplicación"
$P -f supabase/sql/20261207_reserva_pagos_pendientes_reversion.sql >/dev/null && $P -f supabase/sql/20261207_limite_solicitudes_reversion.sql >/dev/null && ok "reversiones aplican" || bad "reversiones aplican" "error"
check "función original restaurada (vuelve a incluir 'pending')" "select position('''pending''' in prosrc)>0 and position('token_ws' in prosrc)=0 from pg_proc where proname='sm_release_expired_stock'" "t"
check "datos de pedidos intactos tras revertir" "select count(*) from public.webpay_orders" "3"
$P -f supabase/sql/20261207_limite_solicitudes.sql >/dev/null && $P -f supabase/sql/20261207_reserva_pagos_pendientes.sql >/dev/null && $P -f supabase/sql/20261207_reserva_pagos_pendientes.sql >/dev/null && ok "migraciones reaplicables (idempotentes)" || bad "migraciones reaplicables" "error"
echo "TOTAL FALLOS: $FAILS"
