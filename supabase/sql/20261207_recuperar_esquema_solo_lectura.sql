-- SOLUCAR MÁS | Recuperación del esquema real (SOLO LECTURA) · V3.0 fase 1 · 07-12-2026
-- Objetivo: obtener el código de las funciones, restricciones, índices y triggers que hoy solo
-- existen en producción, para guardarlos en el repositorio ANTES de las fases 3 y 4.
-- No crea, modifica ni borra nada. No muestra datos de clientes.
-- Cómo usarlo: Supabase → SQL Editor → pegar → Run → descargar cada resultado como CSV y enviarlos.
-- Alternativa más completa (CLI): supabase db dump --schema public -f esquema_produccion.sql

-- 1) Código completo de TODAS las funciones del esquema public (incluye finalize_webpay_sale,
--    is_store_admin, sm_catalog_fitment_v3, sm_ops_*, save_webpay_fulfillment_v2, etc.)
select p.proname as funcion, pg_get_function_identity_arguments(p.oid) as argumentos,
       pg_get_functiondef(p.oid) as definicion
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f'
order by 1, 2;

-- 2) Restricciones (claves, únicos, CHECK como los estados de despacho) de cada tabla
select c.conrelid::regclass as tabla, c.conname as restriccion, pg_get_constraintdef(c.oid) as definicion
from pg_constraint c join pg_namespace n on n.oid = c.connamespace
where n.nspname = 'public'
order by 1, 2;

-- 3) Índices
select tablename as tabla, indexname as indice, indexdef as definicion
from pg_indexes where schemaname = 'public' order by 1, 2;

-- 4) Triggers
select event_object_table as tabla, trigger_name, action_timing, event_manipulation, action_statement
from information_schema.triggers where trigger_schema = 'public' order by 1, 2;

-- 5) Políticas de Storage (fotos de productos y comprobantes de entrega)
select policyname, cmd, roles, qual, with_check from pg_policies where schemaname = 'storage' order by 1;

-- 6) Tareas programadas (si pg_cron está activo; si da error «cron no existe», ignóralo)
select jobname, schedule, command, active from cron.job order by 1;
