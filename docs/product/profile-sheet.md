# Ficha de usuario

Estado: disponible. Recoge solo lo acordado desde que existe este documento; el resto está en
`docs/plans/profile-ficha.md`.

## Para qué

Que quien lee una ficha sepa quién es la persona, quién la envía y a quién preguntar.

## Quién puede qué

| Quién | Puede |
| --- | --- |
| Dueño de la ficha, `profiles.edit_any` | Indicar, cambiar o quitar quién envía |
| Quien puede leer la ficha (incluido quien revisa una postulación activa) | Verlo |

## Reglas

### Quién envía

- Iglesia, ministerio o pastor que respalda y envía a la persona. Es de la ficha, no de cada proyecto.
- Opcional y uno solo. Va en su propia tarjeta, aparte de Referencias, arriba de la segunda columna, con la
  explicación de que respalda el ministerio de la ficha y puede ser contactado si es necesario.
- El estado de validación cierra la segunda columna.
- Tipo, nombre, persona de contacto (opcional) y teléfono o correo.
- No se valida y no quita validaciones. Sus cambios quedan en Auditoría.
- No se muestra en el mapa.

### Lectura

- El aviso de solo lectura aparece solo en la ficha abierta desde Usuarios por quien no puede editarla.
- En una ficha ajena, la ubicación se describe en tercera persona; la casilla del mapa solo aparece a quien puede
  cambiarla.

## Fuera de alcance

- Un remitente distinto por proyecto.
- Validar quién envía.

## Historial

- 2026-12-03: quién envía, aviso de solo lectura y ubicación en fichas ajenas.
- 2026-12-03: quién envía pasa a la segunda columna, con su explicación; el estado de validación al final.
