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

## Fuera de alcance

- Radio distinto por pin o ajuste global.

## Historial

- 2026-12-05: el punto publicado pasa de 300-900 m a 1-2,4 km (círculo de 2,5 km); los pines existentes se
  movieron una vez.
- 2026-12-05: ocultar pines (`pins.hide`).
