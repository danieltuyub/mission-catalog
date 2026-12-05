# Pines

Estado: disponible

## Para qué

Mostrar en el mapa dónde hay personas, familias e iglesias sin revelar el lugar exacto.

## Reglas

### Privacidad de la ubicación

- El lugar exacto es privado. Se publica un punto a 1 - 2,4 km en dirección al azar, elegido una sola vez; al
  seleccionar el pin el mapa dibuja un círculo de 2,5 km que siempre contiene el lugar real.
- Un pin de ficha que se mueve conserva el punto publicado mientras el nuevo lugar siga dentro del círculo.
- No es configurable: volver a sortear un punto permitiría acotar el lugar real comparando posiciones.

### Ocultar

- Quien tiene `pins.hide` (administradores y administradores de zona, en su zona) oculta un pin dando un motivo, y lo
  vuelve a mostrar, desde Administración → Pines.
- Es independiente de «mostrar en el mapa» de la persona: el pin se ve solo si ambos lo permiten.
- Un pin oculto sale del mapa y no abre conversaciones nuevas; las existentes siguen.
- Quien administra pines lo sigue viendo en la lista (atenuado, con el motivo; filtro Todos / Visibles / Ocultos) y
  puede editarlo o borrarlo. La persona ve «Oculto por administración» y no puede revertirlo.
- Queda en Auditoría. La foto publicada conserva su dirección.

### Disponibilidad (estado del pin)

| Estado | Color | Mensajes nuevos |
| --- | --- | --- |
| Disponible (por defecto) | verde | sí |
| En pausa | ámbar | sí, con aviso |
| No disponible | gris | no (las conversaciones existentes siguen) |

- Vale para todos los tipos de pin. Cualquiera lo ve: punto en la esquina del marcador, leyenda en el mapa, chip en la
  tarjeta del pin y en la lista del Panel (con filtro).
- Lo cambia quien responde por el pin (desde su tarjeta en el mapa) y quien tiene `pins.write` (también desde el Panel).
- Cada cambio queda en Auditoría.

## Fuera de alcance

- Radio distinto por pin o ajuste global.

## Detalle e historial en administración

«Admin → Pines → Ver detalle» abre el pin con dos pestañas:

- **Datos**: lo que tiene hoy (texto, foto, tipo, lugar, idiomas, contacto, visibilidad, disponibilidad, ubicación publicada, ubicación exacta si se puede conocer y fecha de creación).
- **Historial**: quién, cuándo y qué cambió, de lo más reciente a lo más antiguo: creación, ediciones, contacto, disponibilidad, ocultar y mostrar, y las solicitudes sobre ese pin (en un pin de ficha, las de esa persona).

Quién lo ve: quien puede gestionar pines (`pins.write`) donde está el pin; además, quien ya lee esa parte de la auditoría (`users.manage` para pines normales, `profiles.audit_read` para los de ficha). La ubicación exacta solo aparece para quien puede conocerla; para el resto se lee «Oculta».

La creación queda registrada desde que existe este historial. La solicitud con la que se pidió un pin normal no queda enlazada con el pin que resultó. Un pin eliminado ya no tiene detalle: su rastro sigue en «Auditoría».

## Historial

- 2026-12-05: el punto publicado pasa de 300-900 m a 1-2,4 km (círculo de 2,5 km); los pines existentes se
  movieron una vez.
- 2026-12-05: ocultar pines (`pins.hide`).
- 2026-12-05: disponibilidad de los pines.
- 2026-12-05: detalle del pin en administración, con su historial de cambios.
