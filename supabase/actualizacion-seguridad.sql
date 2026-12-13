-- =====================================================================
--  Gissell Store — Actualización de seguridad (diciembre 2026)
--  Supabase > SQL Editor > New query > pega todo > Run.
--  Se puede ejecutar más de una vez sin problema. No borra datos.
-- =====================================================================

-- 1) Pedidos: rechaza pedidos vacíos, limita pedidos pendientes por
--    celular (3) y pedidos por minuto, para que nadie acapare el stock.
create or replace function public.crear_pedido(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  horas_reserva constant int := 48;   -- <- horas que se guarda una prenda separada
  it jsonb; prod public.productos%rowtype;
  disp int; cant int; v_talla text;
  v_total numeric := 0; v_items jsonb := '[]'::jsonb;
  v_codigo text; v_expira timestamptz; v_tel text;
begin
  perform public.liberar_reservas_vencidas();

  if length(trim(coalesce(p->>'cliente_nombre',''))) < 2 then
    raise exception 'Escribe tu nombre';
  end if;
  v_tel := regexp_replace(coalesce(p->>'cliente_telefono',''), '\D', '', 'g');
  if length(v_tel) < 6 or length(v_tel) > 15 then
    raise exception 'Escribe un número de celular válido';
  end if;
  if coalesce(jsonb_typeof(p->'items'), '') <> 'array'
     or coalesce(jsonb_array_length(p->'items'), 0) = 0 then
    raise exception 'El carrito está vacío';
  end if;
  if jsonb_array_length(p->'items') > 15 then
    raise exception 'Demasiados productos en un solo pedido';
  end if;

  -- Freno contra quien quiera "separar" todo el stock con pedidos falsos
  if (select count(*) from public.pedidos
       where estado = 'pendiente'
         and regexp_replace(cliente_telefono, '\D', '', 'g') = v_tel) >= 3 then
    raise exception 'Ya tienes 3 pedidos pendientes. Escríbenos por WhatsApp para confirmarlos antes de hacer otro.';
  end if;
  if (select count(*) from public.pedidos
       where created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Estamos recibiendo muchos pedidos. Intenta de nuevo en unos minutos.';
  end if;

  for it in select * from jsonb_array_elements(p->'items') loop
    if jsonb_typeof(it) <> 'object' then raise exception 'Pedido inválido'; end if;
    cant    := (it->>'cantidad')::int;
    v_talla := it->>'talla';
    if cant is null or cant < 1 or cant > 10 then
      raise exception 'Cantidad inválida';
    end if;

    select * into prod from public.productos
     where id = (it->>'producto_id')::uuid and visible
     for update;
    if not found then
      raise exception 'Un producto de tu carrito ya no está disponible';
    end if;

    disp := coalesce((prod.tallas->>v_talla)::int, 0);
    if disp < cant then
      raise exception 'Stock insuficiente: % (talla %). Disponibles: %', prod.nombre, v_talla, disp;
    end if;

    update public.productos
       set tallas = jsonb_set(tallas, array[v_talla], to_jsonb(disp - cant))
     where id = prod.id;

    v_total := v_total + prod.precio * cant;
    v_items := v_items || jsonb_build_object(
      'producto_id', prod.id, 'nombre', prod.nombre, 'talla', v_talla,
      'cantidad', cant, 'precio', prod.precio, 'imagen', coalesce(prod.imagenes[1], '')
    );
  end loop;

  v_codigo := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
  v_expira := now() + make_interval(hours => horas_reserva);

  insert into public.pedidos
    (codigo, cliente_nombre, cliente_telefono, tipo, entrega, direccion,
     metodo_pago, nota, items, total, expira_en)
  values
    (v_codigo,
     left(trim(p->>'cliente_nombre'), 120),
     left(trim(p->>'cliente_telefono'), 30),
     case when p->>'tipo' = 'compra' then 'compra' else 'reserva' end,
     case when p->>'entrega' = 'delivery' then 'delivery' else 'recojo' end,
     left(coalesce(p->>'direccion',''), 300),
     left(coalesce(p->>'metodo_pago',''), 60),
     left(coalesce(p->>'nota',''), 500),
     v_items, v_total, v_expira);

  return jsonb_build_object('codigo', v_codigo, 'total', v_total,
                            'items', v_items, 'expira_en', v_expira);
end $$;

grant execute on function public.crear_pedido(jsonb) to anon, authenticated;

-- 2) Fotos: máximo 5 MB y solo imágenes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,                                   -- 5 MB por foto
      allowed_mime_types = array['image/webp','image/jpeg','image/png'];

-- 3) La función interna de stock no debe poder llamarse desde la web.
revoke all on function public._devolver_stock(jsonb) from public, anon, authenticated;

-- 4) Comprobación (todo debe salir como dice "esperado").
select 'visitante puede llamar _devolver_stock' as prueba,
       has_function_privilege('anon', 'public._devolver_stock(jsonb)', 'execute')::text as resultado, 'false' as esperado
union all
select 'visitante puede llamar cambiar_estado_pedido (se bloquea por dentro)',
       has_function_privilege('anon', 'public.cambiar_estado_pedido(uuid,text)', 'execute')::text, 'true o false'
union all
select 'RLS activo en productos', relrowsecurity::text, 'true' from pg_class where oid = 'public.productos'::regclass
union all
select 'RLS activo en pedidos',   relrowsecurity::text, 'true' from pg_class where oid = 'public.pedidos'::regclass
union all
select 'RLS activo en admins',    relrowsecurity::text, 'true' from pg_class where oid = 'public.admins'::regclass
union all
select 'administradoras', string_agg(email, ', '), 'solo el correo de tu mamá' from public.admins;
