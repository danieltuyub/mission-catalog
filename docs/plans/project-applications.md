# Plan: skills de proyecto y postulaciones

Fuente de verdad técnica. Reglas de producto: `docs/product/project-applications.md` (no se repiten aquí).
Una fase por sesión; marcar al terminar. Estado al 2026-12-03: **fases 0 a 5 hechas**; migraciones aplicadas en `development`.

## Para gastar menos

- Sesión nueva por fase: «Lee `docs/plans/project-applications.md` y haz la fase N».
- Leer solo los archivos de la fase. Grafo antes que búsquedas.
- Comprobación completa, solo al cerrar fase:

```bash
npm run -s check > /tmp/check.log 2>&1 && echo OK || tail -40 /tmp/check.log
```

- Mientras se trabaja, solo lo tocado:

```bash
npx vitest run --reporter=dot --silent <archivos>
```

- Ensayo SQL de migraciones pendientes (termina en `rollback`, contra `development`; en sesión de agente la CLI
  exige `-- --yes`: pedir permiso antes):

```bash
npm run -s db:rehearse > /tmp/db.log 2>&1 && echo OK || tail -20 /tmp/db.log
```

## Modelo

| Objeto | Contenido |
| --- | --- |
| `projects.accepts_applications` | `boolean not null default false` |
| `project_skills` | `project_id` (cascade), `skill_id` (restrict); PK ambos. La categoría sale de `skills` |
| `project_applications` | `id`, `project_id` (cascade), `user_id` (cascade), `applicant_name`, `status` (`pending`, `approved`, `rejected`, `withdrawn`), `message`, `decision_note`, `reviewed_by`, `reviewed_at`, `decision_seen_at`, `created_at`, `updated_at`. Único `(project_id, user_id)` con estado `pending` o `approved` |
| `project_application_contacts` | `application_id`, `phone` (≤40), `email` (≤200). Tabla aparte: la RLS no oculta columnas |
| `project_application_events` | `application_id`, `actor_id`, `actor_name`, `from_status`, `to_status`, `note`, `created_at`. Solo se agrega, por trigger |
| `permissions` | `projects.apply`, no limitable a zonas, sembrado en `subscriber` |

## Acceso

- Escrituras solo por función `security definer`: `set_project_skills`, `apply_to_project`,
  `withdraw_application`, `review_application(id, approve, note, expected_status)`, `mark_applications_seen`.
- `review_application`: `can_edit_project`, no la propia, `expected_status` contra revisiones simultáneas, motivo al
  denegar, y al revertir una denegada, que no haya otra activa.
- `set_project_skills`: `can_edit_project`, o el creador con `projects.create` en los 5 minutos del alta (mismo
  criterio que «undo own empty new project»). Skills inactivos: como `set_user_skills`.
- Lectura: `project_skills` con sesión; solicitudes, la propia o `can_edit_project`; contactos, la propia o
  `can_edit_project` con estado activo; eventos, `can_edit_project`.
- `reviews_application_of(target)` (solicitud activa de `target` en un proyecto que puedo editar) se suma a
  `can_read_profile`. Alcanza a todas sus políticas; `can_edit_profile`, `has_profile_access` y pins no cambian.
- `messages: send`: rama nueva para mensajes con `project_id` sin pin: solicitud activa entre quien revisa y quien
  postuló, o respuesta a un mensaje recibido en ese proyecto (función `security definer`; no mirar
  `conversations`: el trigger la crea antes de evaluar la política). Hoy un administrador de zona sin rol creador no
  podría escribirle a un suscriptor.
- Columna calculada `in_my_application_reach` (como `in_my_review_reach`) para cola y contadores.
- Auditoría: `project_application.created / approved / rejected / withdrawn`, `project.skills_changed`;
  `accepts_applications` ya entra por `projects_audit`.

## Interfaz

| Dónde | Qué |
| --- | --- |
| `ProjectForm` (alta, edición y modal del panel) | Sección «A quién buscamos»: interruptor, oficios por área y espirituales |
| `ProjectDetailPage` | Sección tras los detalles: requeridos con «Lo tienes» / «No lo tienes», aviso de que no es requisito, formulario o estado de mi solicitud, retirar |
| Mi Espacio → **Postulaciones** (`#/cuenta/postulaciones`) | «Enviadas» (`projects.apply`) y «Recibidas» (creador) |
| Panel → Revisión → **Postulaciones** (`#/admin/postulaciones`, `projects.update_any`) | Pendientes e historial, filtro por proyecto, agrupadas por proyecto, contador en menú e inicio |
| Detalle de solicitud (mismo componente en panel y Mi Espacio) | Mensaje, coincidencia «N de M», contacto (mensaje interno, `tel:`, `mailto:`), ficha en solo lectura (`ProfileCards`), aprobar / denegar, historial |

Sección propia en el panel, no pestaña de «Solicitudes»: esa agrupa pins y roles, y esta se organiza por proyecto.

Reutilizar: `AreaSkills`, `MessageComposer`, `Pagination`, `Select`, `pages/admin/ui.tsx` y `styles.ts`,
`BackLink`, `ProfileCards`.

## Fases

- [x] **0. Herramientas.** Scripts `check` (`tsc -b`, `oxlint --quiet`, `vitest run --reporter=dot --silent`) y
  `db:rehearse` (arma el ensayo del README con las migraciones pendientes; se le pasan o las detecta). Regla de
  `docs/product/` en `CLAUDE.md`. Listo: ambos en verde sobre el código actual.
- [x] **1. Skills del proyecto.** `20261222000000_project_skills.sql`. Servicio, sección en `ProjectForm`, guardado
  en `projectAdmin.ts` (alta y edición), lista en el detalle. Comprobar que borrar en Catálogos un skill usado por un
  proyecto sigue dando «en uso». Pruebas SQL y de componentes.
- [x] **2. Solicitudes en base de datos.** `20261223000000_project_applications.sql`: tablas, permiso, funciones,
  políticas, perfil, mensajes, auditoría. Pruebas SQL en `supabase/scripts/test_profile_access.sql`: visitante,
  quien postula, otro suscriptor, creador, creador ajeno, administrador de zona dentro y fuera, bloqueado; pérdida de
  acceso a ficha y contacto al denegar o retirar; reversión; envío de mensajes; pins siguen cerrados.
- [x] **3. Postular.** Sección en el detalle y «Enviadas» con indicador de novedad.
- [x] **4. Revisar.** `can_read_profile_by_role` distingue al que solo revisa postulaciones (`profile_pin_state` se lo
  niega). «Recibidas», detalle de solicitud, ficha y contacto. En `LocationCard`, para quien solo revisa
  postulaciones, mostrar la residencia declarada y ocultar el bloque del pin. Comprobar que ninguna otra tarjeta
  falla con ese acceso.
- [x] **5. Panel.** Pestaña en `adminTabs.ts`, ruta, sección, contadores (`AdminPage`, `HomeSection`,
  `attention.ts`), etiquetas en `AuditSection`.
- [ ] **6. Cierre.** Recorrido por rol en `development`, estado `disponible` en `docs/product/`, despliegue:
  respaldo (`supabase db dump`), migraciones en producción y después la app.
  - Hecho (2026-12-03): pruebas SQL de acceso en `development`, en verde.
  - Falta: recorrido por rol, estado `disponible` y producción. A `main` le faltan las migraciones `20261203`–`20261223`
    y los cambios de `admin-create-user` (redesplegar a mano); el deploy se aprueba después de migrar.

Cada fase termina con `check` en verde, textos es/en y `docs/product/` al día. Migraciones solo hacia adelante.

## Riesgos

- `can_read_profile` es compartida: un error ahí abre fichas. Las pruebas SQL negativas son obligatorias.
- Quien tiene `projects.update_any` pasa a leer la ficha de quienes postulan en su alcance.
- Cambiar el país de un proyecto mueve sus solicitudes (y el acceso a fichas) a otra zona.
- Borrar un proyecto borra sus solicitudes; el rastro queda solo en Auditoría.
- Las migraciones van antes que el despliegue de la app.
