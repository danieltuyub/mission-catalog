# Correo y notificaciones

Estado: acordado

Disponible hoy: la base de envío, el correo de prueba y los avisos de la cuenta. El resto está por construir
(`docs/plans/email-notifications.md`).

## Para qué

Avisar por correo de lo que pasa con la cuenta de cada persona, y permitir pedir una cuenta.

## Quién puede qué

- Quien tiene `notifications.manage` (los administradores, o un rol al que se le dé) entra a Administración →
  Correos y envía un correo de prueba a su propia dirección.
- Cada persona elige qué avisos opcionales recibe y puede darse de baja desde el propio correo (por construir).

## Reglas

- Los correos se encolan y se envían cada minuto. Un fallo se reintenta hasta 5 veces, esperando cada vez más.
  Una acción en el sitio nunca falla porque falle el correo.
- El correo de prueba se envía al momento, no se reintenta y muestra lo que responda el servidor de correo.
- Cada correo sale en el idioma de la persona (español si no ha elegido).
- En desarrollo se puede limitar a qué direcciones se envía.
- Solicitud de pin (nuevo, cambio o de ficha) aprobada o rechazada: se avisa a quien la pidió, salvo que la
  resuelva esa misma persona.
- Postulación: se avisa al postulante cuando pasa a revisión, se aprueba o se rechaza. El correo no incluye la
  nota de la decisión.
- Mensaje recibido: se espera 5 minutos y no se envía si ya se leyó; como máximo uno por conversación y hora.
  No incluye el texto del mensaje, solo un enlace.
- Cambio de contraseña: se avisa siempre, no se puede desactivar. Poner la primera contraseña no cuenta.
- Solicitud de cuenta (por construir): formulario público, código de 6 dígitos al correo para confirmar que es
  suyo, aprobación de un administrador e invitación para elegir contraseña.

## Fuera de alcance

Notificaciones dentro de la app o push, resúmenes diarios, correos masivos.

## Historial

- 2026-12-07: acuerdo inicial; base de envío y correo de prueba.
- 2026-12-08: avisos de solicitudes de pin, postulaciones, mensajes y contraseña.
