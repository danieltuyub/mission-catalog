# Plan: administradores por zonas geográficas

Fuente de verdad del trabajo. Una fase por sesión; marcar al terminar. Estado al 2026-12-02: **fases 1 a 4 implementadas**.

## Objetivo

Nombrar administradores por áreas geográficas flexibles (países, continentes o grupos de países), que el admin
pueda configurar y cambiar según evolucione el uso del sitio.

## Diseño propuesto

**Rol con alcance**, no un rol por región. Un rol sigue siendo un conjunto de permisos; lo nuevo es *dónde* vale.

### Datos

| Tabla / columna | Contenido |
| --- | --- |
| `countries` (nueva, sembrada) | `code` (ISO 3166-1 alpha-2), nombre es/en, `continent` |
| `country_code` (columna nueva) | donde hoy hay país como texto; se rellena por nombre y el texto se mantiene |
| `zones` (nueva) | `name_es`, `name_en`, `active` |
| `zone_countries` (nueva) | `zone_id`, `country_code` |
| `user_role_zones` (nueva) | `user_id`, `role`, `zone_id` |
| `permissions.scopable` (columna nueva) | si el permiso puede limitarse a zonas |

- Una zona es solo un conjunto de países. Un continente es una zona sembrada más. Las zonas pueden solaparse
  (el alcance es la unión).
- `user_role_zones`: sin fila, el rol es global, como hoy. Con filas, el rol solo vale en esas zonas.

### Alcances

| Permiso | Alcance |
| --- | --- |
| `pins.approve`, `pins.write` | por zona |
| `profiles.read_all`, `profiles.verify`, `profiles.edit_any`, `profiles.authorize_pin` | por zona |
| `projects.update_any`, `projects.delete_any` | por zona |
| `catalogs.manage`, `users.manage`, `messages.moderate`, auditoría (`users.manage`, `profiles.audit_read`) | solo global |

### Restricciones

- Un permiso no `scopable` solo se da globalmente: un admin de zona no puede escalar.
- Solo un admin global asigna zonas.
- La regla se aplica en la base de datos, no en la interfaz: `has_permission_in(permiso, país)`, en las políticas
  de lectura y en las funciones de revisión. La cola, los contadores y las pestañas deben quedar filtrados.
- Menor privilegio. El alcance es un dato configurable, nunca una lista escrita en código.
- Zonas y asignaciones quedan en auditoría.
- Un caso de prueba por rol en `supabase/scripts/test_profile_access.sql`.

### Casos límite

- Lo que no tiene país («Sin país») lo ve y lo revisa solo un admin global.
- Cambiar los países de una zona cambia el alcance al instante, también sobre lo pendiente.
- Dos admins de la misma zona ven la misma cola. Asignar o reclamar solicitudes: mejora posterior.

### Descartado

- Un rol por región: los roles se multiplican.
- Columna fija de continente en el contenido: no es flexible.
- Jerarquía de zonas con herencia: demasiado para unos 200 países.

### Interfaz

- Admin → **Zonas**: alta y edición, selección múltiple de países y atajo «añadir continente».
- Usuarios: al dar un rol, selector de zona (p. ej. «Validador · Europa»).

## Estado del código (punto de partida)

Comprobar antes de usar; puede haber cambiado.

- País como texto en español: `pins.country`, `pin_requests.country`, `profile_details.home_country`,
  `projects.country`. Los códigos ISO solo existen en `src/services/countries.ts` (nombres con `Intl.DisplayNames`);
  la base de datos no puede traducir nombre a código sin la tabla `countries`.
- Permisos: `permissions`, `roles`, `role_permissions`, `user_roles` (`20261203000000_roles_as_data.sql`).
  `has_permission(p)` (última versión en `20261129000000_user_ban.sql`; revisar redefiniciones posteriores) y
  `my_permissions()` son globales.
- Pestañas del panel por permiso: `src/services/adminTabs.ts`. En el cliente, `can()` (`src/services/permissions.ts`).
- Puntos a revisar al limitar por zona: políticas de `pins`, `pin_contacts`, `pin_requests` y buckets de imágenes;
  `review_pin_edit` (`20261213000000_pin_edit_requests.sql`), `review_profile_pin`, `admin_pin_locations`,
  `admin_profile_pins`, `admin_delete_profile_pin`; `has_profile_access`, `can_read_profile`, `can_edit_profile`,
  `verify_profile`; `can_edit_project`, `can_edit_project_path`. La aprobación de un pin nuevo (`approveRequest`,
  `src/services/pinRequests.ts`) escribe desde el cliente y depende de las políticas.
- La edición de pines con aprobación ya está implementada: su revisión también debe respetar la zona.

## Decidido (2026-12-02)

- En las fichas manda el país del pin de ficha; sin pin, `home_country`; sin ambos, solo un admin global.
- Cambiar el país de un pin (propuesta o corrección del revisor) exige permiso en la zona de origen y en la de
  destino.
- `messages.moderate` es solo global.
- Desactivar una zona conserva sus asignaciones, que no conceden nada mientras tanto; reactivarla las restaura.
  Nunca pasan a globales.
- Un rol con algún permiso solo global no se puede limitar a zonas (ni recibir uno mientras esté limitado).
- Rol genérico `zone_admin` («Administrador de zona») con los permisos por zona; editable desde la app. El rol
  `admin` nunca se limita.
- `roles.requires_zone`: un rol así (de entrada, `zone_admin`) no concede nada sin zonas.
- Zonas base: seis continentes (sin Antártida) y Latinoamérica (México, Centroamérica, Caribe hispano y
  Sudamérica).
- Crear, editar y borrar zonas, y asignarlas: solo el rol `admin`.
- Una solicitud que cambia de país aparece en las colas de ambas zonas y cualquiera la puede rechazar; aprobarla
  exige las dos.
- Cambiar el país de un proyecto, o el de origen de una ficha sin pin, exige origen y destino (el dueño con lo suyo,
  no).
- La primera solicitud de pin de ficha la autoriza la zona del país pedido. Quien revisa una solicitud de pin de
  ficha lee esa ficha mientras está pendiente.
- Directorio del panel con permisos solo de zona: quienes tienen ficha en la zona, enviaron solicitudes que ve, o
  son contacto de un pin o creadores de un proyecto de la zona.

## Fases sugeridas

- [x] **1. Países.** Tabla `countries`, `country_code` y relleno desde los nombres; revisar los que no casen.
  `20261215000000_countries.sql`; los que no casan: `supabase/scripts/unmatched_countries.sql`. En
  `profile_details` la columna es `home_country_code`.
- [x] **2. Zonas y alcance.** Tablas, `permissions.scopable`, `has_permission_in`, auditoría y pruebas SQL.
  `20261216000000_zones.sql`. Funciones para la fase 4: `admin_save_zone`, `admin_delete_zone`,
  `admin_set_role_zones`, `admin_set_role_requires_zone`. Hasta la fase 3, un rol con zonas no concede nada en la
  app (`has_permission` y `my_permissions` solo cuentan lo global).
- [x] **3. Aplicación.** Políticas y funciones por área: pins y solicitudes, fichas, proyectos.
  `20261217000000_zone_enforcement.sql`. Una ficha con pin sin país es «Sin país».
- [x] **4. Interfaz.** Admin → Zonas, selector en Usuarios, pestañas y contadores.
  `20261218000000_zone_interface.sql` (`my_permissions().zones`, `in_my_review_reach`, `profiles_i_verify`). Se
  aplica antes de desplegar la app.

Migraciones solo hacia adelante. Cada fase termina con `npx tsc -b`, `npm run lint`, `npm test` en verde, textos
es/en y auditoría con etiqueta.
