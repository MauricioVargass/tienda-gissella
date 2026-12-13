-- =====================================================================
--  Gissell Store — Registro de ventas (pedidos por WhatsApp)
--  Supabase > SQL Editor > New query > pega todo > Run.
--  Se puede ejecutar más de una vez. No borra datos.
-- =====================================================================

-- ---------- Tabla de ventas ------------------------------------------
create table if not exists public.ventas (
  id               uuid primary key default gen_random_uuid(),
  cliente_nombre   text not null,
  cliente_telefono text not null default '',
  items            jsonb not null,               -- [{producto_id, nombre, talla, cantidad, precio, imagen}]
  total            numeric(10,2) not null,
  metodo_pago      text not null default '',
  nota             text not null default '',
  estado           text not null default 'vigente' check (estado in ('vigente','anulada')),
  created_at       timestamptz not null default now()
);

alter table public.ventas enable row level security;

drop policy if exists "admin ventas" on public.ventas;
create policy "admin ventas" on public.ventas
  for all using (public.es_admin()) with check (public.es_admin());

-- ---------- Registrar una venta (descuenta stock) ---------------------
create or replace function public.registrar_venta(p jsonb)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  it jsonb; prod public.productos%rowtype;
  disp int; cant int; v_talla text; v_precio numeric;
  v_total numeric := 0; v_items jsonb := '[]'::jsonb; v_id uuid;
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;

  if length(trim(coalesce(p->>'cliente_nombre',''))) < 2 then
    raise exception 'Escribe el nombre del cliente';
  end if;
  if coalesce(jsonb_typeof(p->'items'), '') <> 'array'
     or coalesce(jsonb_array_length(p->'items'), 0) = 0 then
    raise exception 'Agrega al menos una prenda';
  end if;

  for it in select * from jsonb_array_elements(p->'items') loop
    cant    := (it->>'cantidad')::int;
    v_talla := it->>'talla';
    if cant is null or cant < 1 or cant > 100 then
      raise exception 'Cantidad inválida';
    end if;

    select * into prod from public.productos
     where id = (it->>'producto_id')::uuid
     for update;
    if not found then raise exception 'Producto no encontrado'; end if;

    disp := coalesce((prod.tallas->>v_talla)::int, 0);
    if disp < cant then
      raise exception 'No hay stock suficiente de % (talla %). Quedan %', prod.nombre, v_talla, disp;
    end if;

    update public.productos
       set tallas = jsonb_set(tallas, array[v_talla], to_jsonb(disp - cant))
     where id = prod.id;

    v_precio := coalesce((it->>'precio')::numeric, prod.precio);   -- puede vender con descuento
    if v_precio < 0 then raise exception 'Precio inválido'; end if;

    v_total := v_total + v_precio * cant;
    v_items := v_items || jsonb_build_object(
      'producto_id', prod.id, 'nombre', prod.nombre, 'talla', v_talla,
      'cantidad', cant, 'precio', v_precio, 'imagen', coalesce(prod.imagenes[1], '')
    );
  end loop;

  insert into public.ventas (cliente_nombre, cliente_telefono, items, total, metodo_pago, nota)
  values (left(trim(p->>'cliente_nombre'), 120),
          left(trim(coalesce(p->>'cliente_telefono','')), 30),
          v_items, v_total,
          left(coalesce(p->>'metodo_pago',''), 60),
          left(coalesce(p->>'nota',''), 500))
  returning id into v_id;

  return v_id;
end $$;

-- ---------- Anular una venta (devuelve el stock) ----------------------
create or replace function public.anular_venta(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare v public.ventas%rowtype;
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  select * into v from public.ventas where id = p_id for update;
  if not found then raise exception 'Venta no encontrada'; end if;
  if v.estado = 'anulada' then raise exception 'Esta venta ya estaba anulada'; end if;
  perform public._devolver_stock(v.items);
  update public.ventas set estado = 'anulada' where id = p_id;
end $$;

revoke all on function public.registrar_venta(jsonb) from public, anon;
revoke all on function public.anular_venta(uuid)     from public, anon;
grant execute on function public.registrar_venta(jsonb) to authenticated;
grant execute on function public.anular_venta(uuid)     to authenticated;

-- ---------- La tienda ya no crea pedidos por sí sola ------------------
-- (Los clientes ahora escriben por WhatsApp.) Cerramos esas funciones
-- para que nadie pueda usarlas desde fuera.
revoke all on function public.crear_pedido(jsonb)          from public, anon, authenticated;
revoke all on function public.liberar_reservas_vencidas()  from public, anon, authenticated;

-- ---------- Comprobación ---------------------------------------------
select 'visitante puede registrar ventas' as prueba,
       has_function_privilege('anon', 'public.registrar_venta(jsonb)', 'execute')::text as resultado, 'false' as esperado
union all
select 'visitante puede crear pedidos',
       has_function_privilege('anon', 'public.crear_pedido(jsonb)', 'execute')::text, 'false'
union all
select 'RLS activo en ventas', relrowsecurity::text, 'true' from pg_class where oid = 'public.ventas'::regclass;
