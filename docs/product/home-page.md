# Página de inicio

Estado: disponible

## Para qué

Presentar el sitio a quien llega: misión, por qué existe, mapa, un video, algunos proyectos y sitios hermanos.

## Quién puede qué

- Cualquiera, con o sin sesión, ve la página.
- Quien tiene `home.manage` (los administradores, o un rol al que se le dé) elige el video, los proyectos y los sitios hermanos en Administración → Página de inicio. Para delegarla basta un rol (Administración → Roles) con ese permiso.

## Reglas

- `#/inicio` es la ruta por defecto; a ella llevan el logo y «Inicio», primera opción del menú y del pie, y la abren desde arriba (también si ya se está en ella). El mapa sigue en `#/mapa`.
- Orden: misión, mapa, por qué, video, proyectos, cierre «¿Dónde estás tú?», sitios hermanos, en franjas a todo el ancho. El mapa ocupa ~70% del alto de la pantalla; el video va centrado sobre franja oscura.
- Tras la misión, un mapamundi de puntos muy tenue con unos pines, desvanecido bajo el texto. Es decorativo (no son datos reales).
- Una ruta punteada une las franjas, sobre un cambio de color o llegando a la tarjeta del título del mapa, y termina en el pin del cierre «¿Dónde estás tú?», con una frase de apoyo y el botón «Búscate en el mapa», sobre ondas tenues que salen del pin. Son tramos rectos que cruzan el borde entre franjas y terminan en un punto. Se dibujan al entrar en pantalla; con «reducir movimiento» se ve ya dibujada.
- Los sitios hermanos quedan fuera de la ruta, en una franja verde muy suave a dos columnas: a la izquierda «También caminamos con» y una frase de apoyo; a la derecha, una tarjeta por sitio, apiladas (en móvil, el título arriba). Cada tarjeta lleva iniciales, textura tenue y botón «Visitar sitio».
- El navbar flota (queda fijo al hacer scroll) en todo el sitio. Un borde claro tenue lo separa de las franjas oscuras.
- Scroll sobre el mapa de la portada: la rueda o dos dedos en trackpad desplazan la página; el mapa se mueve arrastrando y se acerca con sus botones o doble clic. En táctil, un dedo desplaza la página y dos mueven el mapa. El mapa de `#/mapa` no cambia.
- «Por qué existe este sitio» son tres tarjetas con icono, unidas por una línea punteada: La necesidad, La respuesta y Lo que creemos (en móvil, una bajo otra).
- Textos de misión y «por qué»: borradores fijos en las traducciones (es/en), no editables desde administración.
- Títulos en tres niveles: la misión (principal), un mismo tamaño para las secciones de la ruta, y uno menor para sitios hermanos.
- El título del mapa va en una tarjeta blanca centrada, montada sobre el borde superior del mapa, donde llega la ruta; no tiene franja de color propia. Para abrir el mapa completo hay un botón de icono sobre su esquina superior derecha.
- Mapa: muestra los pines publicados; no pide ubicación ni permite crear o editar. Tocar un pin lo abre en `#/mapa`.
- Cada video tiene título y descripción opcional (hasta 300 caracteres) en español, y opcionalmente en inglés; lo que falte en inglés se muestra en español. En la portada van a un lado del video (arriba en móvil).
- Botón junto al video, elegido por video: ninguno (por defecto), proyectos, mapa, contacto o un proyecto concreto. Si ese proyecto se borra, queda sin botón.
- Videos: solo enlaces de YouTube (no se suben archivos). Se pueden guardar varios y mostrar uno o ninguno. El reproductor (`youtube-nocookie.com`) se carga al pulsar.
- Al elegir proyectos se filtran por estado (abiertos por defecto, pausados, cerrados o todos). Los elegidos muestran su estado; si alguno no está abierto, se avisa y se pueden quitar juntos. No salen solos de la portada.
- Proyectos: hasta 6, elegidos y ordenados a mano. Sin selección, la sección no aparece. Hasta 3 se ven en cuadrícula; desde 4, en carrusel manual (flechas a los lados, indicadores de posición, deslizar o teclado; en móvil sin flechas), sin avance automático.
- Sitios hermanos: nombre, dirección (solo `https://`) y descripción es/en (hasta 200 caracteres; si falta un idioma se usa el otro). Se ordenan, ocultan o borran; sin ninguno visible la sección no aparece. Las iniciales salen del nombre.
- La franja de proyectos lleva un subtítulo y la trama de puntos con pines tenues, como la del video.

## Pie de página

Uno solo, con variantes:

- Inicio: a todo el ancho; con invitación a contactar para visitantes.
- Mapa: sin pie; el mapa ocupa la pantalla.
- Resto: tarjeta con enlaces y datos, sin invitación; redondeada arriba y pegada al borde inferior.
- Con sesión iniciada no hay enlaces ni invitación a contacto.

## Fuera de alcance

Subir archivos de video, editar textos desde administración, programar videos por fecha.

## Historial

- 2026-12-04: primera versión.
- 2026-12-04: franjas a todo el ancho, mapa bajo la misión y navbar flotante.
- 2026-12-04: carrusel manual de proyectos desde 4.
- 2026-12-04: ruta punteada y cierre «¿Dónde estás tú?».
- 2026-12-04: flechas laterales e indicadores en el carrusel, ruta recta y video con descripción en dos columnas.
- 2026-12-04: video más grande (dos tercios de la fila) y pie de página por variantes.
- 2026-12-04: el cierre pasa antes de los sitios hermanos (con botón al mapa) y estos salen de la ruta; encabezado del mapa con fondo propio.
- 2026-12-04: el mapa queda sin pie y la misión con más aire.
- 2026-12-04: el pie en tarjeta se pega al borde inferior.
- 2026-12-04: sitios hermanos con título, textura y botón con texto.
- 2026-12-04: ondas y frase de apoyo en el cierre.
- 2026-12-04: título del mapa centrado y botón de ampliar sobre el mapa.
- 2026-12-04: títulos de sección homologados.
- 2026-12-04: «Inicio» en el menú y el pie; el logo vuelve arriba.
- 2026-12-05: título y descripción del video en español e inglés.
- 2026-12-05: sitios hermanos administrables desde la portada.
- 2026-12-05: subtítulo y fondo en la franja de proyectos.
- 2026-12-05: el botón junto al video se elige por video.
- 2026-12-05: filtro y estado de los proyectos al elegirlos.
- 2026-12-05: mapamundi de puntos tras la misión.
- 2026-12-05: borde claro en el navbar.
- 2026-12-05: el título del mapa pasa a una tarjeta sobre el mapa, sin franja verde.
- 2026-12-05: «Por qué existe este sitio» en tres tarjetas.
- 2026-12-05: sitios hermanos a dos columnas sobre franja verde suave.
