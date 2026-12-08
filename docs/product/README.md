# Producto

Acuerdos de funcionamiento: cómo se comporta la aplicación y por qué. El detalle técnico va en `docs/plans/`.

## Reglas

- Un archivo por funcionalidad. Todo lo que se agregue o modifique se anota aquí en el mismo cambio.
- Estado de cada acuerdo: `acordado` (sin construir) o `disponible`.
- Un acuerdo que cambia se reescribe, y el cambio se anota en «Historial» con su fecha.

## Funcionalidades

| Documento | Estado |
| --- | --- |
| [Panel de mensajes anclado](messages-dock.md) | disponible |
| [Ficha de usuario](profile-sheet.md) | disponible |
| [Skills de proyecto y postulaciones](project-applications.md) | acordado |
| [Menú de usuario](user-menu.md) | disponible |
| [Página de inicio](home-page.md) | disponible |
| [Pines](pins.md) | disponible |
| [Correo y notificaciones](notifications.md) | acordado |

## Plantilla

```markdown
# <Funcionalidad>

Estado: acordado | disponible

## Para qué
## Quién puede qué
## Reglas
## Fuera de alcance
## Historial
```
