# Plan: administradores por zonas geográficas

Fuente de verdad del trabajo. Una fase por sesión; marcar al terminar. Estado al 2026-12-02: **diseño propuesto,
nada implementado**.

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
| `catalogs.manage`, `users.manage`, auditoría (`users.manage`, `profiles.audit_read`) | solo global |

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

## Por decidir

No se resolvieron en la propuesta.

- Qué país manda en las fichas: el de origen (`home_country`) o el del pin de ficha.
- Cambio de país (una propuesta de cambio a un pin, o el revisor al corregir el lugar): ¿necesita permiso en la zona
  de origen, en la de destino o en ambas?
- `messages.moderate`: no se clasificó como global ni por zona.
- Efecto de desactivar una zona sobre sus asignaciones (nunca debe convertir un rol limitado en global).

## Fases sugeridas

- [ ] **1. Países.** Tabla `countries`, `country_code` y relleno desde los nombres; revisar los que no casen.
- [ ] **2. Zonas y alcance.** Tablas, `permissions.scopable`, `has_permission_in`, auditoría y pruebas SQL.
- [ ] **3. Aplicación.** Políticas y funciones por área: pins y solicitudes, fichas, proyectos.
- [ ] **4. Interfaz.** Admin → Zonas, selector en Usuarios, pestañas y contadores.

Migraciones solo hacia adelante. Cada fase termina con `npx tsc -b`, `npm run lint`, `npm test` en verde, textos
es/en y auditoría con etiqueta.
