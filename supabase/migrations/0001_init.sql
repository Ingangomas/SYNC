-- =========================================================
-- Cronograma de Obra — esquema inicial (Supabase / Postgres)
-- =========================================================
-- Ejecutar en: Supabase Dashboard > SQL Editor > New query
-- (o via `supabase db push` si usas el CLI con este repo)

create extension if not exists pgcrypto; -- gen_random_uuid()

-- ---------------------------------------------------------
-- 1) Usuarios permitidos (0 multi-tenant: solo un allow-list)
-- ---------------------------------------------------------
create table if not exists allowed_users (
  email text primary key,
  nombre text,
  created_at timestamptz not null default now()
);

comment on table allowed_users is 'Correos de Google autorizados a entrar y editar. Sin roles: todos los que están aquí pueden editar todo.';

-- Agrega aquí a las 2-3 personas que van a usar el sistema:
-- insert into allowed_users (email, nombre) values ('ingangomas@gmail.com', 'Ing. Angomas');

-- ---------------------------------------------------------
-- 2) Proyectos
-- ---------------------------------------------------------
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  descripcion text,
  fecha_inicio date,
  fecha_fin_objetivo date,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------
-- 3) Tareas (Zona / Grupo / Partida) — jerarquía via parent_id
-- ---------------------------------------------------------
create table if not exists tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  parent_id uuid references tasks(id) on delete cascade,
  tipo text not null check (tipo in ('zona', 'grupo', 'partida')),
  nombre text not null,
  fecha_inicio date,
  fecha_fin date,
  progreso int not null default 0 check (progreso between 0 and 100),
  orden int not null default 0,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint chk_partida_fechas check (
    tipo <> 'partida' or (fecha_inicio is not null and fecha_fin is not null)
  )
);

create index if not exists idx_tasks_project on tasks(project_id);
create index if not exists idx_tasks_parent on tasks(parent_id);

comment on column tasks.fecha_inicio is 'Para tipo=partida es editable a mano. Para zona/grupo se ignora en la vista v_tasks (se recalcula por rollup de sus hijas).';
comment on column tasks.progreso is 'Para tipo=partida es editable a mano (0-100). Para zona/grupo se recalcula (promedio de hijas) en v_tasks.';

-- ---------------------------------------------------------
-- 4) Vista con rollup (fechas/avance de Zona y Grupo calculados
--    automáticamente a partir de sus partidas hijas) + Estado
-- ---------------------------------------------------------
create or replace view v_tasks as
with recursive descendants as (
  select id as ancestor_id, id as descendant_id from tasks
  union all
  select d.ancestor_id, t.id
  from descendants d
  join tasks t on t.parent_id = d.descendant_id
),
task_rollup as (
  select d.ancestor_id as id,
         min(t.fecha_inicio) as fecha_inicio,
         max(t.fecha_fin) as fecha_fin,
         round(avg(t.progreso))::int as progreso
  from descendants d
  join tasks t on t.id = d.descendant_id and t.tipo = 'partida'
  group by d.ancestor_id
)
select
  tk.id,
  tk.project_id,
  tk.parent_id,
  tk.tipo,
  tk.nombre,
  tk.orden,
  case when tk.tipo = 'partida' then tk.fecha_inicio else r.fecha_inicio end as fecha_inicio,
  case when tk.tipo = 'partida' then tk.fecha_fin else r.fecha_fin end as fecha_fin,
  case when tk.tipo = 'partida' then tk.progreso else coalesce(r.progreso, 0) end as progreso,
  case
    when (case when tk.tipo = 'partida' then tk.progreso else coalesce(r.progreso, 0) end) >= 100 then 'Completado'
    when (case when tk.tipo = 'partida' then tk.fecha_fin else r.fecha_fin end) < current_date then 'Retrasado'
    when (case when tk.tipo = 'partida' then tk.fecha_inicio else r.fecha_inicio end) <= current_date then 'En Curso'
    else 'Pendiente'
  end as estado,
  tk.updated_by,
  tk.updated_at
from tasks tk
left join task_rollup r on r.id = tk.id;

comment on view v_tasks is 'Vista de lectura para la app: zona/grupo traen fecha_inicio/fecha_fin/progreso calculados de sus partidas hijas (MIN/MAX/AVG), y todos traen Estado calculado contra la fecha de hoy.';

-- ---------------------------------------------------------
-- 5) Auditoría: quién cambió qué y cuándo
-- ---------------------------------------------------------
create table if not exists audit_log (
  id bigint generated always as identity primary key,
  task_id uuid references tasks(id) on delete set null,
  project_id uuid references projects(id) on delete cascade,
  accion text not null check (accion in ('crear', 'actualizar', 'eliminar')),
  campo text,
  valor_anterior text,
  valor_nuevo text,
  usuario_email text,
  usuario_id uuid,
  fecha timestamptz not null default now()
);

create index if not exists idx_audit_task on audit_log(task_id);
create index if not exists idx_audit_project on audit_log(project_id);

create or replace function fn_tasks_audit() returns trigger as $$
declare
  v_email text := coalesce(auth.jwt() ->> 'email', 'sistema');
  v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.updated_by := v_uid;
    new.updated_at := now();
    insert into audit_log (task_id, project_id, accion, campo, valor_nuevo, usuario_email, usuario_id)
    values (new.id, new.project_id, 'crear', 'nombre', new.nombre, v_email, v_uid);
    return new;
  elsif tg_op = 'UPDATE' then
    new.updated_by := v_uid;
    new.updated_at := now();
    if old.nombre is distinct from new.nombre then
      insert into audit_log (task_id, project_id, accion, campo, valor_anterior, valor_nuevo, usuario_email, usuario_id)
      values (new.id, new.project_id, 'actualizar', 'nombre', old.nombre, new.nombre, v_email, v_uid);
    end if;
    if old.fecha_inicio is distinct from new.fecha_inicio then
      insert into audit_log (task_id, project_id, accion, campo, valor_anterior, valor_nuevo, usuario_email, usuario_id)
      values (new.id, new.project_id, 'actualizar', 'fecha_inicio', old.fecha_inicio::text, new.fecha_inicio::text, v_email, v_uid);
    end if;
    if old.fecha_fin is distinct from new.fecha_fin then
      insert into audit_log (task_id, project_id, accion, campo, valor_anterior, valor_nuevo, usuario_email, usuario_id)
      values (new.id, new.project_id, 'actualizar', 'fecha_fin', old.fecha_fin::text, new.fecha_fin::text, v_email, v_uid);
    end if;
    if old.progreso is distinct from new.progreso then
      insert into audit_log (task_id, project_id, accion, campo, valor_anterior, valor_nuevo, usuario_email, usuario_id)
      values (new.id, new.project_id, 'actualizar', 'progreso', old.progreso::text, new.progreso::text, v_email, v_uid);
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    insert into audit_log (task_id, project_id, accion, campo, valor_anterior, usuario_email, usuario_id)
    values (old.id, old.project_id, 'eliminar', 'nombre', old.nombre, v_email, v_uid);
    return old;
  end if;
  return null;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_tasks_audit on tasks;
create trigger trg_tasks_audit
  before insert or update or delete on tasks
  for each row execute function fn_tasks_audit();

-- ---------------------------------------------------------
-- 6) RLS: solo correos en allowed_users pueden leer/escribir
-- ---------------------------------------------------------
create or replace function is_allowed() returns boolean as $$
  select exists (
    select 1 from allowed_users
    where email = auth.jwt() ->> 'email'
  );
$$ language sql stable security definer;

alter table projects enable row level security;
alter table tasks enable row level security;
alter table audit_log enable row level security;
alter table allowed_users enable row level security;

drop policy if exists p_projects_all on projects;
create policy p_projects_all on projects for all
  using (is_allowed()) with check (is_allowed());

drop policy if exists p_tasks_all on tasks;
create policy p_tasks_all on tasks for all
  using (is_allowed()) with check (is_allowed());

drop policy if exists p_audit_select on audit_log;
create policy p_audit_select on audit_log for select
  using (is_allowed());

drop policy if exists p_audit_insert on audit_log;
create policy p_audit_insert on audit_log for insert
  with check (true);
-- audit_log solo se escribe via el trigger (security definer). No hay UI para insertar
-- manualmente, pero se deja el insert permitido a nivel de RLS para que el trigger
-- nunca falle por una política restrictiva.

drop policy if exists p_allowed_select on allowed_users;
create policy p_allowed_select on allowed_users for select
  using (is_allowed());
