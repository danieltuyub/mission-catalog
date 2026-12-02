# Pendientes

## Fotos huérfanas al borrar un proyecto

Detectado el 2026-11-29 durante la fase 2 de `docs/plans/profile-ficha.md`. Existía antes en la base de datos; los
roles editables permiten ahora llegar a ese caso. Visto leyendo el código, sin reproducir en `dev`.

- **Caso:** rol con `projects.delete_any` y sin `projects.update_any`.
- **Efecto:** el proyecto y sus filas de `project_images` se borran; los archivos quedan en el bucket
  `project-images`, sin aviso.
- **Causa:** la política "project images: delete" (`supabase/migrations/20261118000000_roles_permissions.sql`) usa
  `can_edit_project_path`, que exige `projects.update_any`, o `projects.update_own` sobre un proyecto que ya no
  existe al borrar los archivos. `deleteProjectWithImages` (`src/services/projectAdmin.ts`) borra primero el
  proyecto e ignora el error de los archivos.
- **Falta decidir:** cómo corregirlo. Si es en la base de datos, va en una migración nueva (solo hacia adelante).
- **Revisar de paso (sin confirmar):** no encontré política de lectura en `storage.objects` para `project-images`;
  comprobar que el borrado de archivos funciona incluso para admin.

## Fotos de pins de ficha al borrar una cuenta

Detectado el 2026-11-30. Visto leyendo el código, sin reproducir en `dev`.

- **Caso:** se borra la cuenta de alguien con pin de ficha y foto (hoy solo desde Supabase: la app no borra cuentas).
- **Efecto:** el pin y la solicitud se borran; la foto queda en `pin-images/profile/` (pública para quien tenga la
  URL) y en `pin-request-images`.
- **Relacionado:** ocultar el pin tampoco retira la foto publicada; la URL sigue sirviendo.
- **Falta decidir:** cómo limpiarlas.

