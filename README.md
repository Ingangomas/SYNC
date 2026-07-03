# Cronograma de Obra — Catalina #6 y futuros proyectos

App web para gestionar cronogramas de obra tipo Gantt (jerarquia Zona > Grupo > Partida),
con edicion en vivo entre varios usuarios, login con Google, y registro de quien cambio que y cuando.

Stack: Next.js 16 (App Router) + Supabase (Postgres + Auth + Realtime). La linea de tiempo se dibuja como una barra dentro de cada fila de la tabla (no una libreria de Gantt aparte), para que siempre quede pegada a sus datos igual que en el Excel original. Despliegue en Vercel.

## 1) Crear el proyecto en Supabase

1. Entra a https://supabase.com/dashboard y crea un proyecto nuevo (elige una region cercana, por ejemplo la mas cercana a Republica Dominicana).
2. Ve a **SQL Editor > New query** y ejecuta, en este orden, cada uno de estos archivos completos (uno por uno, con Run):
   - `supabase/migrations/0001_init.sql` — crea las tablas, la vista con rollup y la auditoria.
   - `supabase/migrations/0002_seed_catalina6.sql` — crea el proyecto "Catalina #6" con sus 190 partidas ya calendarizadas (a 0% de avance).
   - `supabase/migrations/0003_progreso_real.sql` — actualiza el % Avance de las 28 partidas que ya estaban marcadas con progreso real en el Excel (demoliciones ya arrancadas, etc.). Sin este paso todo aparece en 0%.
3. En la misma SQL Editor, agrega a las 2-3 personas que van a usar el sistema (reemplaza los correos):
   ```sql
   insert into allowed_users (email, nombre) values
     ('ingangomas@gmail.com', 'Ing. Angomas'),
     ('correo2@gmail.com', 'Nombre 2');
   ```
   Solo los correos que estan en esta tabla pueden entrar y editar.

## 2) Activar login con Google

1. En Google Cloud Console (https://console.cloud.google.com/), crea (o usa) un proyecto, ve a **APIs & Services > Credentials > Create Credentials > OAuth client ID**, tipo "Web application".
2. En "Authorized redirect URIs" agrega la URL de callback que te da Supabase (la encuentras en Supabase Dashboard > Authentication > Sign In / Providers > Google — normalmente es `https://TU-PROYECTO.supabase.co/auth/v1/callback`).
3. Copia el **Client ID** y **Client Secret** que te da Google.
4. En Supabase Dashboard > Authentication > Sign In / Providers > Google: actívalo y pega ahi el Client ID y Client Secret.

## 3) Configurar variables de entorno locales

```bash
cp .env.local.example .env.local
```

Llena `.env.local` con los valores de Supabase Dashboard > Project Settings > API:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## 4) Correr localmente

```bash
npm install
npm run dev
```

Abre http://localhost:3000 — deberia redirigirte a `/login`. Entra con un correo que hayas puesto en `allowed_users`.

## 5) Desplegar en Vercel

1. Sube este proyecto a un repositorio de GitHub.
2. En https://vercel.com, "Add New Project" e importa el repositorio.
3. En "Environment Variables" agrega las mismas dos variables de `.env.local`.
4. Deploy.
5. Una vez tengas la URL de produccion (ej. `https://cronograma-catalina.vercel.app`):
   - Ve a Supabase Dashboard > Authentication > URL Configuration y agrega esa URL en "Redirect URLs" (con `/auth/callback` al final, ej. `https://cronograma-catalina.vercel.app/auth/callback`).
   - Ve a Google Cloud Console y agrega esa misma URL de callback de Supabase si aun no esta (el mismo callback de Supabase sirve para local y produccion, no cambia).

## Como funciona por dentro

- **Jerarquia**: cada fila de `tasks` es Zona, Grupo o Partida (columna `tipo`), enlazadas por `parent_id`. Agregar una partida nueva es un insert; no hay que tocar Excel para nada.
- **Fechas y avance de Zona/Grupo son calculados**, nunca se editan a mano: la vista `v_tasks` calcula automaticamente el minimo/maximo de fechas y el promedio de avance de sus partidas hijas. Si arrastras una barra de Zona/Grupo en el Gantt, el cambio se ignora (la app recarga el valor real calculado).
- **Estado** (Pendiente / En Curso / Retrasado / Completado) tambien se calcula solo, comparando contra la fecha de hoy — no hay que actualizarlo a mano.
- **Auditoria**: cada cambio de fecha, avance o nombre en una partida queda registrado en `audit_log` (quien, que campo, valor anterior, valor nuevo, cuando). El popup de cada partida en el Gantt muestra la ultima modificacion.
- **Tiempo real**: si dos personas tienen el cronograma abierto a la vez, los cambios de una se reflejan en la pantalla de la otra automaticamente (Supabase Realtime), sin recargar la pagina.
- **Fines de semana**: el Gantt usa `ignore: ['weekend']` de Frappe Gantt, igual que en el Excel — sabados y domingos no cuentan como dias de avance.
- **Multiples proyectos**: la pantalla `/proyectos` lista todos los proyectos y permite crear uno nuevo; cada uno tiene su propio arbol de Zonas/Grupos/Partidas, totalmente vacio hasta que agregues zonas desde la UI (boton "+ Nueva zona").

## Limitaciones conocidas de esta primera version

- No hay roles (todo el que esta en `allowed_users` puede editar todo, no hay "solo lectura" para nadie).
- Agregar Zonas/Grupos/Partidas usa cuadros de dialogo simples (`prompt`) en vez de un formulario mas elaborado — funcional pero basico, se puede pulir despues.
- No hay vista de "historial" navegable en la UI todavia (los datos ya estan en `audit_log`, falta la pantalla para consultarlos).
