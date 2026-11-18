-- Every completed customer order creates a linked seven-year order-summary record.
-- It is deliberately labelled an order summary until the seller's tax details are verified.
create or replace function public.place_kpp_order(p_items jsonb, p_address jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_user uuid := auth.uid(); v_order public.kpp_orders; v_item jsonb; v_product public.kpp_products;
  v_quantity integer; v_subtotal numeric(12,2) := 0;
begin
  if v_user is null then raise exception 'Sign in before placing an order'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then raise exception 'Your bag must contain between 1 and 20 items'; end if;
  if jsonb_typeof(p_address) <> 'object' or coalesce(trim(p_address->>'full_name'),'')='' or coalesce(trim(p_address->>'phone'),'')='' or coalesce(trim(p_address->>'address_line1'),'')='' or coalesce(trim(p_address->>'city'),'')='' or coalesce(trim(p_address->>'state'),'')='' or coalesce(trim(p_address->>'postal_code'),'')='' then raise exception 'Complete all required delivery address fields'; end if;
  insert into public.kpp_orders(user_id,shipping_address) values(v_user,p_address) returning * into v_order;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 or v_quantity > 20 then raise exception 'Invalid item quantity'; end if;
    select * into v_product from public.kpp_products where id=(v_item->>'product_id')::uuid and is_published and not is_demo for update;
    if not found then raise exception 'A saree in your bag is no longer available'; end if;
    if v_product.price_inr is null then raise exception 'A saree in your bag needs a confirmed price before checkout'; end if;
    if v_product.stock_count < v_quantity then raise exception 'Insufficient stock for %',v_product.name; end if;
    update public.kpp_products set stock_count=stock_count-v_quantity,updated_at=now() where id=v_product.id;
    insert into public.kpp_order_items(order_id,product_id,product_name,sku,quantity,unit_price_inr) values(v_order.id,v_product.id,v_product.name,v_product.sku,v_quantity,v_product.price_inr);
    v_subtotal := v_subtotal + v_product.price_inr*v_quantity;
  end loop;
  update public.kpp_orders set subtotal_inr=v_subtotal,total_inr=v_subtotal,updated_at=now() where id=v_order.id returning * into v_order;
  insert into public.kpp_invoices(
    bill_no,invoice_date,customer_name,customer_email,customer_phone,billing_address,
    subtotal_inr,total_inr,line_items,invoice_payload,retention_until,customer_user_id,order_id
  ) values (
    v_order.order_number,current_date,p_address->>'full_name',
    (select u.email::text from auth.users u where u.id=v_user),p_address->>'phone',
    concat_ws(', ',p_address->>'address_line1',nullif(p_address->>'address_line2',''),p_address->>'city',p_address->>'state',p_address->>'postal_code',coalesce(p_address->>'country','India')),
    v_subtotal,v_subtotal,
    (select coalesce(jsonb_agg(jsonb_build_object('name',i.product_name,'sku',i.sku,'quantity',i.quantity,'unit_price_inr',i.unit_price_inr,'line_total_inr',i.line_total_inr)),'[]'::jsonb) from public.kpp_order_items i where i.order_id=v_order.id),
    jsonb_build_object('document_type','Order summary','tax_invoice','KPP must confirm seller tax details before treating this as a tax invoice','payment_method','Cash on delivery'),
    current_date + interval '7 years',v_user,v_order.id
  );
  return to_jsonb(v_order);
end;
$function$;
revoke all on function public.place_kpp_order(jsonb,jsonb) from public, anon;
grant execute on function public.place_kpp_order(jsonb,jsonb) to authenticated;
