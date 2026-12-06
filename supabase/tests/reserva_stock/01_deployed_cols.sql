-- Columnas que existen en la versión desplegada (según el código de webpay compartido).
alter table public.webpay_orders add column if not exists tracking_key uuid default gen_random_uuid();
alter table public.webpay_orders add column if not exists discount_clp integer default 0;
alter table public.webpay_orders add column if not exists coupon_code text;
alter table public.webpay_orders add column if not exists fulfillment_updated_at timestamptz;
alter table public.store_products add column if not exists low_stock integer;
create or replace function public.sm_ops_public_settings() returns jsonb language sql as $$ select jsonb_build_object('enabled',true,'communes',jsonb_build_array('Santiago'),'min_days',1,'max_days',3,'delivery_terms','Prueba') $$;
create or replace function public.sm_ops_coupon_quote(p_code text, p_subtotal integer) returns integer language sql as $$ select 0 $$;
