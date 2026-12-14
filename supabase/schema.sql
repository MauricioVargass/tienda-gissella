-- =====================================================================
--  Gissell Store — Base de datos para Supabase
--  Cómo usar: Supabase > SQL Editor > New query > pega todo > Run.
--  Luego, al final de este archivo, cambia el correo del administrador.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tablas ----------------------------------------------------

create table if not exists public.productos (
  id              uuid primary key default gen_random_uuid(),
  nombre          text not null,
  descripcion     text not null default '',
  categoria       text not null default 'Mujer',
  precio          numeric(10,2) not null check (precio >= 0),
  precio_anterior numeric(10,2),
  imagenes        text[] not null default '{}',
  tallas          jsonb  not null default '{}'::jsonb,   -- {"S": 2, "M": 0, "L": 5}
  destacado       boolean not null default false,
  visible         boolean not null default true,
  created_at      timestamptz not null default now()
);

create table if not exists public.pedidos (
  id               uuid primary key default gen_random_uuid(),
  codigo           text not null unique,
  cliente_nombre   text not null,
  cliente_telefono text not null,
  tipo             text not null check (tipo in ('reserva','compra')),
  entrega          text not null check (entrega in ('recojo','delivery')),
  direccion        text not null default '',
  metodo_pago      text not null default '',
  nota             text not null default '',
  items            jsonb not null,
  total            numeric(10,2) not null,
  estado           text not null default 'pendiente'
                   check (estado in ('pendiente','pagado','entregado','cancelado','vencido')),
  expira_en        timestamptz,
  created_at       timestamptz not null default now()
);

-- Correos con permiso de administrador (la dueña de la tienda)
create table if not exists public.admins (
  email text primary key
);

-- ---------- ¿Es administrador? ---------------------------------------

create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------- Seguridad (RLS) ------------------------------------------

alter table public.productos enable row level security;
alter table public.pedidos   enable row level security;
alter table public.admins    enable row level security;

drop policy if exists "ver productos" on public.productos;
create policy "ver productos" on public.productos
  for select using (visible or public.es_admin());

drop policy if exists "admin productos" on public.productos;
create policy "admin productos" on public.productos
  for all using (public.es_admin()) with check (public.es_admin());

drop policy if exists "admin pedidos" on public.pedidos;
create policy "admin pedidos" on public.pedidos
  for all using (public.es_admin()) with check (public.es_admin());
-- (Los clientes NO leen pedidos; los crean solo con la función crear_pedido.)

-- ---------- Devolver stock de un pedido ------------------------------

create or replace function public._devolver_stock(p_items jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    update public.productos
       set tallas = jsonb_set(
             tallas,
             array[it->>'talla'],
             to_jsonb(coalesce((tallas->>(it->>'talla'))::int, 0) + (it->>'cantidad')::int)
           )
     where id = (it->>'producto_id')::uuid;
  end loop;
end $$;

-- ---------- Liberar separaciones vencidas ----------------------------

create or replace function public.liberar_reservas_vencidas()
returns int
language plpgsql security definer set search_path = public
as $$
declare p record; n int := 0;
begin
  for p in
    select * from public.pedidos
     where estado = 'pendiente' and expira_en is not null and expira_en < now()
     for update skip locked
  loop
    perform public._devolver_stock(p.items);
    update public.pedidos set estado = 'vencido' where id = p.id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- Crear pedido (lo usa la tienda pública) ------------------
-- Verifica stock, lo descuenta (la prenda queda "separada") y usa los
-- precios de la base de datos (no confía en lo que envía el navegador).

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

-- ---------- Cambiar estado (lo usa el panel de administración) -------

create or replace function public.cambiar_estado_pedido(p_id uuid, p_estado text)
returns void
language plpgsql security definer set search_path = public
as $$
declare ped public.pedidos%rowtype;
begin
  if not public.es_admin() then raise exception 'No autorizado'; end if;
  if p_estado not in ('pendiente','pagado','entregado','cancelado') then
    raise exception 'Estado inválido';
  end if;

  select * into ped from public.pedidos where id = p_id for update;
  if not found then raise exception 'Pedido no encontrado'; end if;

  if ped.estado in ('cancelado','vencido') then
    raise exception 'Este pedido ya fue anulado y su stock devuelto';
  end if;

  if p_estado = 'cancelado' then
    perform public._devolver_stock(ped.items);
  end if;

  update public.pedidos
     set estado = p_estado,
         -- una vez pagado ya no vence
         expira_en = case when p_estado = 'pendiente' then expira_en else null end
   where id = p_id;
end $$;

-- ---------- Permisos de ejecución ------------------------------------

revoke all on function public._devolver_stock(jsonb) from public, anon, authenticated;
grant execute on function public.crear_pedido(jsonb)               to anon, authenticated;
grant execute on function public.liberar_reservas_vencidas()       to anon, authenticated;
grant execute on function public.cambiar_estado_pedido(uuid, text) to authenticated;
grant execute on function public.es_admin()                        to anon, authenticated;

-- ---------- Almacenamiento de fotos ----------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 5242880, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update
  set public = true,
      file_size_limit = 5242880,                                   -- 5 MB por foto
      allowed_mime_types = array['image/webp','image/jpeg','image/png'];

drop policy if exists "fotos publicas" on storage.objects;
create policy "fotos publicas" on storage.objects
  for select using (bucket_id = 'productos');

drop policy if exists "admin sube fotos" on storage.objects;
create policy "admin sube fotos" on storage.objects
  for insert with check (bucket_id = 'productos' and public.es_admin());

drop policy if exists "admin edita fotos" on storage.objects;
create policy "admin edita fotos" on storage.objects
  for update using (bucket_id = 'productos' and public.es_admin());

drop policy if exists "admin borra fotos" on storage.objects;
create policy "admin borra fotos" on storage.objects
  for delete using (bucket_id = 'productos' and public.es_admin());

-- ---------- ADMINISTRADORA -------------------------------------------
-- Cambia este correo por el de tu mamá (el mismo con el que crearás su
-- usuario en Authentication > Users).
insert into public.admins (email) values ('gissellaalvarez0411@gmail.com')
on conflict do nothing;

-- =====================================================================
--  VENTAS (la tienda pide por WhatsApp; la dueña registra la venta)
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

-- =====================================================================
--  LIBRO DE RECLAMACIONES VIRTUAL
-- =====================================================================

create sequence if not exists public.reclamos_numero_seq;

create table if not exists public.reclamos (
  id                 uuid primary key default gen_random_uuid(),
  numero             bigint not null unique default nextval('public.reclamos_numero_seq'),
  codigo             text not null unique,            -- ej. 000001-2026
  -- consumidor
  nombre             text not null,
  tipo_documento     text not null,
  numero_documento   text not null,
  domicilio          text not null,
  telefono           text not null default '',
  email              text not null default '',
  menor_de_edad      boolean not null default false,
  apoderado          text not null default '',        -- padre/madre si es menor
  -- bien contratado
  bien_tipo          text not null check (bien_tipo in ('producto','servicio')),
  bien_descripcion   text not null,
  monto              numeric(10,2),
  -- reclamo
  tipo               text not null check (tipo in ('reclamo','queja')),
  detalle            text not null,
  pedido             text not null default '',
  -- respuesta de la tienda
  estado             text not null default 'pendiente' check (estado in ('pendiente','respondido')),
  respuesta          text not null default '',
  fecha_respuesta    timestamptz,
  created_at         timestamptz not null default now()
);

alter table public.reclamos enable row level security;

drop policy if exists "admin reclamos" on public.reclamos;
create policy "admin reclamos" on public.reclamos
  for all using (public.es_admin()) with check (public.es_admin());

-- ---------- Registrar un reclamo (lo usa la página pública) ----------
create or replace function public.registrar_reclamo(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_num bigint; v_codigo text; v_fecha timestamptz := now();
  txt text;
begin
  -- validaciones
  foreach txt in array array['nombre','tipo_documento','numero_documento','domicilio','bien_descripcion','detalle'] loop
    if length(trim(coalesce(p->>txt, ''))) < 2 then
      raise exception 'Completa el campo: %', replace(txt, '_', ' ');
    end if;
  end loop;
  if length(trim(coalesce(p->>'email','')) || trim(coalesce(p->>'telefono',''))) < 5 then
    raise exception 'Deja un correo o un teléfono para responderte';
  end if;
  if coalesce(p->>'tipo','') not in ('reclamo','queja') then raise exception 'Elige si es reclamo o queja'; end if;
  if coalesce(p->>'bien_tipo','') not in ('producto','servicio') then raise exception 'Elige producto o servicio'; end if;
  if (p->>'menor_de_edad')::boolean is true and length(trim(coalesce(p->>'apoderado',''))) < 2 then
    raise exception 'Si eres menor de edad, escribe el nombre de tu padre, madre o apoderado';
  end if;

  -- freno contra spam: máximo 30 reclamos por hora en total
  if (select count(*) from public.reclamos where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Hay demasiados envíos en este momento. Intenta de nuevo en unos minutos.';
  end if;

  v_num := nextval('public.reclamos_numero_seq');
  v_codigo := lpad(v_num::text, 6, '0') || '-' || to_char(v_fecha at time zone 'America/Lima', 'YYYY');

  insert into public.reclamos (numero, codigo, nombre, tipo_documento, numero_documento, domicilio,
      telefono, email, menor_de_edad, apoderado, bien_tipo, bien_descripcion, monto,
      tipo, detalle, pedido, created_at)
  values (v_num, v_codigo,
      left(trim(p->>'nombre'), 150), left(trim(p->>'tipo_documento'), 20), left(trim(p->>'numero_documento'), 20),
      left(trim(p->>'domicilio'), 300), left(trim(coalesce(p->>'telefono','')), 30), left(trim(coalesce(p->>'email','')), 150),
      coalesce((p->>'menor_de_edad')::boolean, false), left(trim(coalesce(p->>'apoderado','')), 150),
      p->>'bien_tipo', left(trim(p->>'bien_descripcion'), 500),
      case when coalesce(p->>'monto','') ~ '^\d+(\.\d+)?$' then (p->>'monto')::numeric end,
      p->>'tipo', left(trim(p->>'detalle'), 3000), left(trim(coalesce(p->>'pedido','')), 2000), v_fecha);

  return jsonb_build_object('codigo', v_codigo, 'fecha', v_fecha);
end $$;

revoke all on function public.registrar_reclamo(jsonb) from public;
grant execute on function public.registrar_reclamo(jsonb) to anon, authenticated;

