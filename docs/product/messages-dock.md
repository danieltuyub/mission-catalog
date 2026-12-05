# Panel de mensajes anclado

Estado: disponible

## Para qué

Leer y responder sin salir de la página en la que se está, y volver de ahí a Mensajes.

## Quién puede qué

| Quién | Puede |
| --- | --- |
| Con sesión | Ver sus conversaciones y abrirlas; enviar sigue las reglas de mensajería de siempre |

## Reglas

- Desde `md`, una barra «Mensajes» pegada abajo a la derecha, con los no leídos. Aparece si hay alguna conversación.
- Al abrirla muestra la lista; una conversación a la vez, con volver, «Abrir en Mensajes» y minimizar (o Escape).
- No se abre sola al llegar un mensaje. Abrir una conversación la marca leída.
- La solicitud de proyecto y las solicitudes de rol abren su conversación en este panel.
- El primer mensaje desde un proyecto o un pin se sigue escribiendo en su ventana; al enviarlo, la conversación se
  abre en el panel. En móvil solo si se pide con «Ver mensajes».
- Lo escrito sin enviar se conserva al minimizar y al cambiar de página; se borra al cerrar sesión.
- En el mapa, el mapa llega al borde inferior y la barra flota sobre él; la atribución y la tarjeta del pin quedan por encima de la barra.
- No aparece en la sección Mensajes. La barra tampoco en los formularios de proyecto.
- En móvil no hay barra: el panel solo se abre desde una página, a pantalla completa.

## Fuera de alcance

- Varias conversaciones abiertas a la vez.
- Ir directo a la conversación ya empezada desde el botón del proyecto o del pin.

## Historial

- 2026-12-03: panel anclado; reemplaza los paneles laterales (fase 1).
- 2026-12-03: se abre tras el primer mensaje desde un proyecto o un pin (fase 2).
- 2026-12-04: en el mapa la barra también va pegada abajo, en un margen propio bajo el mapa.
- 2026-12-04: la barra flota sobre la página, sin reservar espacio al final; el mapa conserva su margen inferior para no tapar la atribución.
- 2026-12-05: el mapa llega al borde inferior, sin margen bajo la barra.
