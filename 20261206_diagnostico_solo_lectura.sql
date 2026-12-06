-- SOLUCAR MÁS | Diagnóstico de esquema (SOLO LECTURA) · 2026-12-06
-- Objetivo: documentar la base de datos REAL antes de cualquier migración de la etapa 2.
-- No crea, modifica ni borra nada. Ejecutar en Supabase > SQL Editor y exportar cada resultado (CSV).
-- Nota: muestra nombres de tablas, columnas, políticas y firmas de funciones; NO muestra datos de clientes.

-- 1) Tablas y columnas del esquema public
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

-- 2) Políticas RLS vigentes
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname in ('public','storage')
order by tablename, policyname;

-- 3) Tablas con RLS activado o desactivado (todas deberían estar activadas)
select c.relname as tabla, c.relrowsecurity as rls_activo, c.relforcerowsecurity as rls_forzado
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by 1;

-- 4) Funciones del esquema public: seguridad y permisos de ejecución
select p.proname as funcion, pg_get_function_identity_arguments(p.oid) as argumentos,
       case when p.prosecdef then 'SECURITY DEFINER' else 'INVOKER' end as seguridad,
       p.proconfig as configuracion,
       array(select r.rolname from pg_roles r where has_function_privilege(r.oid, p.oid, 'EXECUTE') and r.rolname in ('anon','authenticated','service_role')) as pueden_ejecutar
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
order by 1;

-- 5) Privilegios de tablas para anon / authenticated
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privilegios
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon','authenticated')
group by table_name, grantee order by table_name, grantee;

-- 6) Buckets de Storage
select id, name, public, file_size_limit, allowed_mime_types from storage.buckets order by id;

-- 7) Conteos (sin datos personales) para dimensionar paginación y métricas
select 'store_products' as tabla, count(*) from public.store_products
union all select 'webpay_orders', count(*) from public.webpay_orders
union all select 'customer_orders', count(*) from public.customer_orders;

-- 8) Administradores autorizados (solo cantidad; verificar manualmente que corresponda a contacto@solucarmas.cl)
select count(*) as administradores from public.store_admins;
