#!/bin/bash
# Recrea la base de pruebas local «sm» (PostgreSQL 16) con las migraciones del repositorio, en orden.
# Uso: supabase/tests/preparar_bd.sh   (requiere un PostgreSQL local en /tmp/pgtest, puerto 55432)
# NUNCA apuntar a la base de producción: borra y recrea «sm».
set -euo pipefail
cd "$(dirname "$0")/../.."
H="-h /tmp/pgtest -p 55432 -U postgres"
psql $H -d postgres -qAt -c "drop database if exists sm" -c "create database sm" >/dev/null
P="psql $H -d sm -v ON_ERROR_STOP=1 -qAt"
$P -f supabase/tests/reserva_stock/00_stubs.sql >/dev/null 2>&1 || $P -f supabase/tests/reserva_stock/00_stubs.sql
for f in supabase/sql/historico/20261104_webpay_orders.sql supabase/sql/historico/20261129_postventa.sql \
         supabase/tests/reserva_stock/01_deployed_cols.sql supabase/sql/20261206_reserva_stock.sql \
         supabase/sql/20261207_limite_solicitudes.sql supabase/sql/20261207_reserva_pagos_pendientes.sql; do
  $P -f "$f" >/dev/null && echo "aplicada: $f"
done
