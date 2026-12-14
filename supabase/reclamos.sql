-- =====================================================================
--  Gissell Store — Libro de Reclamaciones Virtual
--  Supabase > SQL Editor > New query > pega todo > Run.
--  Se puede ejecutar más de una vez. No borra datos.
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

-- ---------- Comprobación ---------------------------------------------
select 'RLS activo en reclamos' as prueba, relrowsecurity::text as resultado, 'true' as esperado
  from pg_class where oid = 'public.reclamos'::regclass
union all
select 'visitante puede enviar reclamos',
       has_function_privilege('anon', 'public.registrar_reclamo(jsonb)', 'execute')::text, 'true';
