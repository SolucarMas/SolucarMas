do $$ begin if not exists (select 1 from pg_roles where rolname='anon') then create role anon; create role authenticated; create role service_role; end if; end $$;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid());
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table public.store_products(id text primary key, name text not null, price_clp integer not null, active boolean not null default true, image_path text);
create function public.is_store_admin() returns boolean language sql as $$ select false $$;
create table public.customer_orders(id uuid primary key default gen_random_uuid(), user_id uuid, order_number text unique, status text, total_clp bigint, items jsonb, created_at timestamptz, tracking text);
