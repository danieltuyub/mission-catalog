# Skills de proyecto y postulaciones

Estado: acordado. Disponibles los skills del proyecto, el interruptor de recepción, postular y revisar, tanto quien
creó el proyecto (Mi Espacio) como los administradores (Panel).

## Para qué

Cada proyecto dice qué oficios y skills espirituales busca; quien quiera participar envía una solicitud y quien
administra el proyecto la revisa y se pone en contacto.

## Quién puede qué

| Quién | Puede |
| --- | --- |
| Visitante | Ver el proyecto como hoy; no ve los skills requeridos |
| Con sesión | Ver los skills requeridos |
| `projects.apply` (de entrada, `subscriber`) | Postular (con la ficha validada), retirar y ver sus solicitudes |
| Quien puede editar el proyecto (creador con `projects.update_own`, o `projects.update_any` global o de la zona) | Definir skills y recepción; ver, contactar, aprobar y denegar |
| `users.manage` | Ver además los eventos en Auditoría |

Nadie postula a un proyecto propio ni revisa su propia solicitud.

## Reglas

### Skills del proyecto

- Salen de los catálogos actuales: oficios (por área) y skills espirituales.
- Se eligen en el formulario del proyecto, sección «A quién buscamos»; con sesión se ven en la página del proyecto.
- Un skill que algún proyecto pide no se puede borrar del catálogo; se desactiva.
- Son orientativos: no tenerlos nunca impide postular.
- Se muestran como tarjetas (icono por tipo, nombre y área); a quien puede postular, cada una dice si lo tiene.
- Un skill desactivado se conserva donde ya está, pero no se puede agregar.

### Recepción

- Solo proyectos `open` con «Recibe postulaciones» activado (apagado por defecto).
- Un proyecto sin creador también puede recibirlas; las revisan administradores.
- Pausar, cerrar o apagar la recepción no cierra las pendientes ni las que están en revisión: se siguen pudiendo aprobar o denegar.

### Solicitud

- Para postular (también para volver a hacerlo) hacen falta vigentes las dos validaciones: testimonio y habilidades
  espirituales. Sin ellas se ve lo que pide el proyecto y, en «Participar», cuál falta y el enlace a la ficha.
- Sin habilidades espirituales marcadas no hay qué validar: son necesarias para postular. Cambiar contenido validado
  bloquea hasta revalidar. Nadie valida su propia ficha.
- Las solicitudes ya enviadas no cambian si se pierde una validación: se revisan y se retiran igual.
- Mensaje de presentación obligatorio (máximo 1000 caracteres).
- Teléfono y email opcionales; empiezan con los de la última solicitud de la persona y se pueden cambiar o borrar.
  Cada solicitud guarda los suyos: cambiarlos no toca las ya enviadas. El email de la cuenta no se precarga.
- Hay que aceptar que quienes administran el proyecto verán la ficha completa.
- La página del proyecto muestra los skills requeridos y, a quien puede postular mientras se reciben solicitudes,
  cuáles tiene, con enlace a su ficha.
- Se postula y se retira desde «Participar» en la página del proyecto; las enviadas están en Mi Espacio →
  Postulaciones, donde también se retiran.
- Quien creó el proyecto revisa lo recibido en Mi Espacio → Postulaciones → Recibidas: primero las pendientes. Cada
  solicitud muestra el mensaje, la coincidencia «N de M» con los skills pedidos, el contacto, la decisión, el historial
  y la ficha en solo lectura.
- Quien tiene `projects.update_any` revisa en Panel → Revisión → Postulaciones: pendientes (primero lo que más espera)
  e historial, cada uno con su total, agrupadas por proyecto; el filtro por proyecto (con totales) aparece cuando hay más
  de uno. El menú y el inicio cuentan las pendientes, y el
  inicio lista las más antiguas.
- El indicador de novedad aparece en la pestaña de Mi Espacio y se apaga al abrirla.

### Estados

`pendiente` → `en revisión` → `aprobada` | `denegada` | `retirada`

- Quien revisa puede marcar una pendiente como «en revisión» (a mano, desde la solicitud, en Mi Espacio o en el
  Panel); también puede aprobar o denegar sin marcarla. No se vuelve a pendiente.
- «En revisión» da el mismo acceso y permite lo mismo que pendiente (ficha, contacto, mensajes, retirar). Quien
  postuló ve el estado, sin indicador de novedad.
- En las listas sigue entre las pendientes; los contadores del menú y del inicio solo cuentan las `pendiente`.
- Una sola solicitud activa (pendiente, en revisión o aprobada) por persona y proyecto.
- Se puede retirar una pendiente, en revisión o aprobada.
- Tras denegada o retirada se puede volver a postular.
- Una decisión se puede revertir (aprobada ↔ denegada); una retirada no se revisa. No se puede aprobar una denegada
  de quien ya volvió a postular.
- Una cuenta bloqueada no postula, no retira y no revisa.
- Denegar exige un motivo, visible para quien postuló. Aprobar admite una nota opcional.
- Quien postuló ve estado y motivo en Mi Espacio, con indicador de novedad. Sin correo.

### Privacidad

| Estado | Quien revisa ve |
| --- | --- |
| Pendiente, en revisión, aprobada | Ficha completa (testimonio, skills, capacitaciones, respaldos, validaciones, residencia declarada), teléfono y email de la solicitud |
| Denegada, retirada | Nombre, mensaje, fechas e historial |

- La ficha dentro de una solicitud no lleva el aviso de solo lectura.
- La ficha dentro de una solicitud no lleva tarjeta de ubicación, tampoco para administradores: el país de origen
  ya se ve en «Tipo y testimonio»; el pin y su foto no se muestran.
- Revertir una denegada a aprobada devuelve el acceso a la ficha.
- El email de la cuenta no se muestra.

### Contacto

- Mensajería interna ligada al proyecto, más el teléfono y email que se hayan dejado.
- La solicitud muestra el último mensaje y cuántos hay sin leer; la conversación se abre en el [panel de mensajes](messages-dock.md).
  Cada quien ve solo sus propias conversaciones.
- Quien revisa puede iniciar la conversación mientras la solicitud esté pendiente, en revisión o aprobada; después solo
  responder.

### Auditoría

- Cada solicitud muestra a quien revisa su historial: quién, cuándo, de qué estado a cuál y la nota.
- Los eventos y los cambios de skills y de recepción quedan además en Auditoría.

### Contacto del proyecto

- Teléfono y mail solo se ven con las dos validaciones vigentes; quien puede editar el proyecto los ve siempre.
- Al resto (también visitantes) los campos le aparecen como «Oculto», con la indicación de validar el perfil o de
  iniciar sesión. La base de datos no entrega los valores.

## Fuera de alcance

- Cupos por proyecto o por skill.
- Avisos por correo.
- Buscar o filtrar proyectos por skill.
- Lista pública de participantes.

## Historial

- 2026-12-03: acuerdos iniciales.
- 2026-12-03: construidos los skills del proyecto y «Recibe postulaciones» (fase 1).
- 2026-12-03: reglas de postulación, privacidad, contacto y auditoría en la base de datos (fase 2).
- 2026-12-03: postular, retirar y ver las enviadas (fase 3).
- 2026-12-03: revisar las recibidas desde Mi Espacio, con ficha y contacto (fase 4).
- 2026-12-03: revisión desde el Panel, con contadores (fase 5).
- 2026-12-03: el contacto se precarga desde la última solicitud.
- 2026-12-03: en el Panel, estado y filtro por proyecto en una sola barra.
- 2026-12-03: conversación visible en la solicitud, en un panel lateral.
- 2026-12-03: la ficha de una solicitud ya no avisa que es de solo lectura.
- 2026-12-03: estado «en revisión».
- 2026-12-03: la ficha de una solicitud ya no repite la ubicación.
- 2026-12-03: la conversación de una solicitud se abre en el panel de mensajes anclado.
- 2026-12-05: postular exige las dos validaciones vigentes.
- 2026-12-05: los skills pedidos se muestran como tarjetas.
- 2026-12-05: teléfono y mail del proyecto solo con las dos validaciones.
