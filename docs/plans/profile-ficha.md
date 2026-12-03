# Plan: ficha ampliada del usuario

Fuente de verdad del trabajo. Una fase por sesión; marcar al terminar.

## Decidido

- La ficha existe para cualquier rol. Habilidades y capacitaciones son opcionales. Crear proyectos
  no exige testimonio por ahora.
- Visible solo para su dueño, admin y quien tenga un permiso `profiles.*` (excepción: lo que publica el pin).
  `profiles.verify`, `edit_any`, `authorize_pin` y `audit_read` incluyen leer la ficha. De los demás se ve el
  nombre, no el correo.
- Dos verificaciones: testimonio y habilidades espirituales. El dueño puede editar; al cambiar queda
  "pendiente de nueva validación" (avisar antes de guardar). Ve el estado, nunca lo modifica.
- Nadie se valida a sí mismo, tampoco un creador. El validador ve la ficha completa, respaldos incluidos.
- Hasta 5 respaldos, cada uno con teléfono o correo; cambiarlos no quita verificaciones.
- Testimonio en un solo idioma, como se escriba.
- Habilidades y capacitaciones salen solo del catálogo; capacitación sin año.
- Pin del usuario: opt-in; público solo si está validado y autorizado. Es de tipo persona o familia.
  Muestra nombre de pila, el testimonio como descripción, una foto opcional y las habilidades espirituales
  validadas. Sin categorías nuevas.
- Admin filtra usuarios por habilidad, capacitación, país y verificación.
- Multi-rol, sin permisos directos. Permisos efectivos = unión de los roles.
- Los roles se gestionan desde admin: crear roles y cambiar sus permisos. `validator` podrá recibir más
  permisos en el futuro.
- Cualquier cuenta con rol `admin` puede gestionar roles (sin cuenta propietaria).
- Solo `admin` crea, edita y asigna roles y sus permisos, y aprueba solicitudes de rol. No es un permiso
  asignable; `users.manage` en otro rol no permite tocar roles ni cuentas admin.
- Solicitud de ascenso: el usuario pide con un mensaje un rol marcado "solicitable" (de inicio `creator`);
  una pendiente a la vez.
- Tipo de ficha: "Participo como: persona / familia" (por defecto persona); da el tipo del pin, que no se
  edita en el pin. Iglesia y casa iglesia siguen por la solicitud de pin normal.
- El pin del usuario se ve (también sin sesión) solo si: opt-in, testimonio validado vigente, autorizado con
  `profiles.authorize_pin` y cuenta no bloqueada. Editar el testimonio lo oculta hasta revalidar.
- Nadie autoriza su propio pin, tampoco admin. Quitar la validación del testimonio es la forma de ocultarlo.
- Auditoría de fichas y sus pins: `profiles.audit_read`; el resto sigue con `users.manage`.

## Ambientes

- Dos proyectos Supabase en la nube (plan gratis): `dev` y producción. Sin Supabase local.
- La máquina local apunta solo a `dev` (`.env` y CLI enlazada). Producción: secretos del environment
  `production` de GitHub; migraciones solo con el workflow manual desde `main`.
- Migraciones en `dev`: desde local o con el workflow (target `development`, environment `development`).
- Migraciones solo hacia adelante, con backfill: ningún ambiente se resetea. Cambios incompatibles en dos pasos
  (agregar; quitar lo viejo en una fase posterior). Cada migración trae sus grants.
- Antes de migrar producción: respaldo con `supabase db dump` (el plan gratis no respalda).

## Al crecer la aplicación

Cada función nueva trae en su migración sus permisos (`seccion.accion`, con nombre y descripción es/en), sus
reglas con `has_permission` y su pestaña ligada al permiso. Desde admin se asignan a los roles que se quiera,
sin tocar código.


## Roles

| Rol | Permisos de inicio | Reglas |
| --- | --- | --- |
| `subscriber` | `projects.view_detail`, `projects.save`, `messages.send`, `pins.request` | base de todos; editable; no se quita ni borra |
| `creator` | `projects.create`, `projects.update_own` | editable; solicitable |
| `validator` | `profiles.read_all`, `profiles.verify`, `profiles.authorize_pin` | editable |
| `admin` | todos (implícito) | no se edita ni borra; siempre queda al menos uno |
| nuevos | los que elija el admin | se borran solo sin usuarios asignados |

Los cuatro sembrados no se borran. `subscriber` y `admin` no son solicitables.

Permisos asignables: los actuales (`projects.*`, `pins.request`, `pins.write`, `pins.approve`, `messages.send`,
`messages.moderate`, `users.manage`) y los nuevos `profiles.read_all`, `profiles.verify`, `profiles.edit_any`,
`profiles.authorize_pin`, `profiles.audit_read`, `catalogs.manage`. El catálogo de permisos solo crece por migración; cada uno con nombre y descripción es/en.

## Modelo de datos (todo en la fase 1)

| Tabla | Campos principales | Escribe |
| --- | --- | --- |
| `permissions` | `key`, `name_es`, `name_en`, `description_es`, `description_en` | solo migraciones |
| `roles` | `id`, `name_es`, `name_en`, `system`, `requestable` | admin, RPC |
| `role_permissions`, `user_roles` (existentes) | FK a las anteriores, en vez de `check` | admin, RPC |
| `role_requests` | `user_id`, `role`, `message`, `status`, `reviewed_by/at` | dueño crea; revisa RPC |
| `profile_details` | `user_id`, `household`, `testimony` (≤2000), `testimony_updated_at`, `spiritual_skills_updated_at`, `home_country`, `home_description` (≤500), `show_on_map` | dueño, `profiles.edit_any` |
| `skill_areas` | `name_es`, `name_en`, `active`, `position` | `catalogs.manage` |
| `skills` | `category` (`manual`/`spiritual`), `area_id`, `name_es`, `name_en`, `active`, `position` | `catalogs.manage` |
| `trainings` | `name`, `active`, `position` | `catalogs.manage` |
| `user_skills`, `user_trainings` | usuario + id del catálogo | solo RPC |
| `profile_backers` | `kind` (`ministry`/`church`/`pastor`/`person`/`other`), `name`, `phone`, `email` | dueño, `profiles.edit_any` |
| `profile_senders` | uno por usuario: `kind`, `name`, `contact_name`, `phone`, `email` | dueño, `profiles.edit_any` |
| `profile_verifications` | `user_id`, `subject` (`testimony`/`spiritual_skills`), `verified_by/at`, `invalidated_at`, `content` (copia de lo validado) | solo RPC y triggers |
| `pins`, `pin_requests` (existentes) | nuevo `profile_user_id` (un pin por usuario) | flujo de solicitudes |

Reglas:

- `admin_set_user_role` pasa a recibir la lista de roles; conserva `subscriber`; nadie cambia los propios.
- Nada depende del nombre del rol salvo `admin`: `is_creator` y la lista de contactos de `ProjectEditor`
  pasan a preguntar por permiso (`projects.create`).
- El panel admin se muestra por permiso, pestaña por pestaña (hoy depende de `users.manage`).
- `set_user_skills(target, category, ids)` y `set_user_trainings(target, ids)`: aplican solo diferencias.
- Triggers: cambiar testimonio o habilidades espirituales pone `invalidated_at`.
- `verify_profile(target, subject, verified, seen_updated_at)`: rechaza al propio usuario y si el contenido
  cambió desde que se leyó.
- Catálogos: se desactivan, no se borran si están en uso.
- La categoría `manual` se muestra como «Profesiones y oficios», agrupada por área (`skill_areas`): obligatoria en
  `manual`, ausente en `spiritual`. El área solo agrupa, no se elige. Las habilidades de un área inactiva se
  conservan, no se agregan. `position` ordena dentro del área. Con más de 25 opciones la ficha ofrece buscador y
  áreas plegables.
- `profiles.edit_any` no edita fichas de cuentas admin (salvo un admin). Cuenta bloqueada no edita la suya.
- Solicitud de rol: mensaje obligatorio (≤500), no se pide uno que ya se tiene, se puede repetir tras un rechazo,
  no se cancela. Respaldo: nombre obligatorio. No se valida contenido vacío. Habilidad o capacitación inactiva
  se conserva, no se agrega. `roles.id` se genera del nombre.
- Pin del usuario: `submit_profile_pin` (una pendiente; un nuevo envío la reemplaza) y `review_profile_pin`.
  Cualquier cambio de punto, idiomas, país, región o ciudad pasa por ahí; mientras tanto sigue lo anterior.
  Aprobar crea o actualiza el mismo pin (conserva conversaciones), con el usuario como contacto. Título = nombre
  de pila (obligatorio); descripción = testimonio validado. Se puede aprobar sin testimonio validado
  (queda oculto).
- Foto del pin: opcional, va con la solicitud (bucket privado) y se publica en `pin-images/profile/` al
  autorizar. Cambiarla o quitarla es una solicitud nueva.
- Habilidades espirituales en el pin: solo mientras su validación está vigente (`pin_spiritual_skills()`).
- Desde un pin de ficha (mapa y Pines) se abre la ficha, solo para quien puede leerla y gestiona o autoriza pins.
- La descripción del origen está oculta en la interfaz (el campo sigue en la base).
- Nombre, tipo y testimonio revalidado actualizan el pin solos. Quitar el opt-in oculta al instante y volver a
  marcarlo no pide autorizar otra vez.
- La visibilidad se impone en la política de lectura de `pins`; los ocultos se listan con `admin_profile_pins()`.
  Pin oculto: sin conversaciones nuevas, las existentes siguen. `pins.write` solo puede borrar un pin de ficha
  (`admin_delete_profile_pin()` alcanza también los ocultos).
- El punto publicado (300-900 m) se recalcula solo si el nuevo punto queda a más de 900 m del publicado.
- La ubicación se guarda solo en `pin_requests` y `pins`. El filtro por país usa `home_country`, en español.
- Borrar la cuenta borra su ficha y su pin.
- Pedir un pin de ficha exige también `pins.request`. Si el usuario vacía su nombre, el pin conserva el anterior.
  `profile_pin_state()` informa si está autorizado y visible.
- Editar un pin (`20261213000000_pin_edit_requests.sql`): quien lo creó (`pins.created_by`, el primer contacto, no
  legible desde la API) propone cambios con `submit_pin_edit`; es una fila de `pin_requests` con `pin_id` (una
  pendiente por pin; una nueva la reemplaza). El pin no cambia hasta que `pins.approve` la revisa con
  `review_pin_edit` (corrige lugar, tipo e idiomas; una foto nueva se publica antes y la anterior se borra). Título,
  descripción, foto, lugar escrito, tipo e idiomas; el punto en el mapa no se mueve. No usa los 5 cupos de pines
  nuevos. Auditoría: `pin_edit_request.*` y el `pin.updated` del revisor. Se ve en Cuenta → Solicitudes → Mis pines
  y en la cola de Solicitudes (con diff).
- Borrar un rol borra sus solicitudes (quedan en auditoría). Un admin no revisa su propia solicitud de rol.
- Hasta la fase 2: no dar `users.manage` a otro rol (`admin-create-user` le dejaría crear un admin), y la pantalla
  Usuarios asigna un solo rol (sobre un validador le quita `validator`).
- Auditoría: triggers sobre todas las tablas nuevas.
- Semillas: profesiones y oficios por área (`20261212000000_skill_areas_seed.sql`); enseñar, predicar, bautizar,
  discipular; TLR Luke 10 School, PTS School, CFTN.

## Interfaz

- Componentes en `src/components/profile/`, una tarjeta por bloque, cada una recibe `userId` y guarda sola:
  tipo y testimonio, origen, habilidades, capacitación, respaldos, ubicación actual (mapa, idiomas, opt-in),
  estado de verificación. Los usan usuario, admin y el alta propia futura.
- Usuario: `#/cuenta/ficha`; solicitar ser creador desde su cuenta.
- Admin: `#/admin/roles` (lista, alta y permisos por casillas), `#/admin/usuarios/<id>`, `#/admin/catalogos`, `#/admin/validaciones`; solicitudes de rol y de pin en
  `#/admin/solicitudes`. Roles como casillas en Usuarios y en el alta.
- Cada quien ve solo las pestañas que sus permisos permiten.
- Panel admin: menú lateral con iconos y grupos (botón en móvil; plegable a solo iconos, se recuerda) e `#/admin/inicio`
  (pendientes y actividad). Catálogos: lista agrupada junto a la tabla, `#/admin/catalogos/<catálogo>`.
- Alta por admin: al crear ofrece "Completar ficha".
- Textos es/en; países con `countries.ts`.

## Fases

- [x] **0. Preparación.** Tag `v0-baseline`, proyecto `dev` creado, enlazado y con las migraciones actuales aplicadas.
- [x] **1. Base de datos.** Todo el modelo. Script SQL que prueba el acceso por rol (anónimo, dueño, otro,
      validador, admin) en `dev`, dentro de una transacción que se deshace
      (`supabase/scripts/test_profile_access.sql`). Listo: ensayo con rollback en verde, `db push` a `dev` y
      script en verde.
- [x] **2. Roles.** Editor de roles, pestañas por permiso, multi-rol en Usuarios y alta (`admin-create-user`,
      requiere desplegarla; asignar roles solo admin), solicitud de rol. Quitar `admin_set_user_role(uuid, text)`
      en una migración.
- [x] **3. Ficha.** Servicios y tarjetas (sin ubicación); usuario y admin. Verificación solo lectura y aviso al editar.
- [x] **4. Catálogos.** Alta, edición, orden, desactivar.
- [x] **5. Verificación.** Botones, pendientes y chip.
- [x] **6. Pin del usuario.** Tarjeta de ubicación, aprobación y mapa. Las listas y contadores actuales de
      solicitudes deben separar las de ficha (`profile_user_id`).
- [ ] **7. Filtros en Usuarios.**
- [ ] **Aparte.** Alta propia (registro público y SMTP).

Cada fase termina con `npx tsc -b`, `npm run lint`, `npm test` en verde, textos es/en y auditoría con etiqueta.

## Para gastar menos

- Sesión nueva por fase: "Lee `docs/plans/profile-ficha.md` y haz la fase N".
- Cambios de alcance antes de la fase 1.
- Juntar los ajustes visuales y pedirlos de una vez al cerrar cada fase.
