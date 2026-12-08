# Correo y notificaciones

Estado: acordado

Disponible hoy: la base de envío y el correo de prueba. El resto está por construir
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
- Avisos acordados (por construir): solicitud de pin aprobada o rechazada, mensaje recibido, cambios en una
  postulación y cambio de contraseña (este no se puede desactivar).
- Solicitud de cuenta (por construir): formulario público, código de 6 dígitos al correo para confirmar que es
  suyo, aprobación de un administrador e invitación para elegir contraseña.

## Fuera de alcance

Notificaciones dentro de la app o push, resúmenes diarios, correos masivos.

## Historial

- 2026-12-07: acuerdo inicial; base de envío y correo de prueba.
