-- ReStock v0.3: atomic inventory transactions
-- Run this once in Supabase SQL Editor after the original schema.sql.
-- These SECURITY INVOKER functions preserve the caller's RLS permissions.

create or replace function public.record_sale(
  p_product_id uuid, p_quantity numeric, p_unit_price numeric
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare v_product public.products%rowtype; v_sale public.sales%rowtype;
begin
  if p_quantity <= 0 or p_unit_price < 0 then raise exception 'Quantity must be positive and price cannot be negative'; end if;
  select * into v_product from public.products where id = p_product_id and user_id = auth.uid() for update;
  if not found then raise exception 'Product not found or access denied'; end if;
  if v_product.stock < p_quantity then raise exception 'Insufficient stock'; end if;
  update public.products set stock = stock - p_quantity, sold30 = sold30 + p_quantity where id = p_product_id and user_id = auth.uid();
  insert into public.sales(user_id, product_id, product_name, quantity, unit_price, unit_cost, total)
  values(auth.uid(), v_product.id, v_product.name, p_quantity, p_unit_price, v_product.cost, p_quantity * p_unit_price) returning * into v_sale;
  return to_jsonb(v_sale);
end; $$;

create or replace function public.record_purchase(
  p_product_id uuid, p_quantity numeric, p_unit_cost numeric, p_supplier text default 'Not specified'
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare v_product public.products%rowtype; v_purchase public.purchases%rowtype;
begin
  if p_quantity <= 0 or p_unit_cost < 0 then raise exception 'Quantity must be positive and cost cannot be negative'; end if;
  select * into v_product from public.products where id = p_product_id and user_id = auth.uid() for update;
  if not found then raise exception 'Product not found or access denied'; end if;
  update public.products set stock = stock + p_quantity, cost = p_unit_cost where id = p_product_id and user_id = auth.uid();
  insert into public.purchases(user_id, product_id, product_name, supplier, quantity, unit_cost, total)
  values(auth.uid(), v_product.id, v_product.name, coalesce(nullif(trim(p_supplier), ''), 'Not specified'), p_quantity, p_unit_cost, p_quantity * p_unit_cost) returning * into v_purchase;
  return to_jsonb(v_purchase);
end; $$;

revoke all on function public.record_sale(uuid,numeric,numeric) from public;
revoke all on function public.record_purchase(uuid,numeric,numeric,text) from public;
grant execute on function public.record_sale(uuid,numeric,numeric) to authenticated;
grant execute on function public.record_purchase(uuid,numeric,numeric,text) to authenticated;
