# Correo y notificaciones

Estado: fases 0 a 2 hechas; en pausa desde 2026-12-10.

## Solicitud de cuenta (decidido 2026-12-07)

Hoy solo un administrador crea cuentas (`admin-create-user`, contraseña temporal). Pasa a:

1. Formulario público: nombre, correo y motivo.
2. Código de 6 dígitos al correo, escrito en la misma pantalla.
3. Con el código confirmado, la solicitud aparece en administración.
4. Al aprobar se envía invitación y la persona elige su contraseña.

- El código vence en 15 minutos, admite 5 intentos y se guarda como hash. Reenvío cada 60 s, con tope por
  correo y por IP. Se envía al momento, sin esperar al cron.
- La pantalla responde igual exista o no la cuenta. Solicitudes sin confirmar: se borran a las 24 h.
- Contra bots: campo trampa; captcha (Turnstile) solo si llega spam.
- Sin el OTP de Supabase Auth: crearía el usuario antes de aprobarlo.
- «Allow new users to sign up» desactivado en cada proyecto de Supabase. SMTP: propio.

## Dónde se configura SMTP

No va en `.env` de la app: todo `VITE_*` acaba en el navegador. Hay dos emisores, cada proyecto (dev, prod)
con sus valores:

| Correos | Los envía | Se configura en |
| --- | --- | --- |
| Invitación, recuperar contraseña, confirmar correo | Supabase Auth | Dashboard → Authentication → Emails → SMTP |
| Notificaciones de la app | Edge Function `send-emails` | `supabase secrets set --env-file <archivo fuera del repo>` |

Secretos de la función: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `APP_URL`,
`MAIL_ONLY_TO` (en dev: lista de destinatarios permitidos; lo demás queda como `omitido`).

Cambiar de test a producción = otros valores en el proyecto de producción. Sin tocar código.

- Las Edge Functions no pueden conectar a los puertos 25 ni 587
  ([límites](https://supabase.com/docs/guides/functions/limits)): el proveedor debe ofrecer 465 (TLS) u otro
  puerto. Comprobarlo desde la función desplegada antes de elegirlo.
- Sin SMTP propio, Supabase Auth permite 2 correos por hora; con SMTP propio arranca en 30 por hora,
  ajustable en Authentication → Rate Limits ([documentación](https://supabase.com/docs/guides/auth/auth-smtp)).
- Producción: dominio propio con SPF, DKIM y DMARC.
- Dependencia nueva, solo en la función: `npm:nodemailer`.

## Arquitectura

```
evento (trigger) → notify() → email_outbox → pg_cron + pg_net (cada minuto) → send-emails → SMTP
```

La base de datos decide qué y a quién; la función solo arma y envía. Una acción de la app nunca falla porque
falle el correo.

| Tabla | Contenido |
| --- | --- |
| `notification_types` | clave, categoría, `enabled` (global), `mandatory` (no se puede desactivar) |
| `notification_templates` | clave + idioma (es/en): asunto, texto, texto del botón |
| `notification_preferences` | usuario + clave: desactivada (sin fila = activada) |
| `email_settings` | por usuario: baja de todos los opcionales, token de baja |
| `email_outbox` | destinatario, clave, datos, estado, intentos, error, `dedupe_key`, `send_after` |

- `notify(usuario, clave, datos, dedupe, retraso)`: único punto de entrada; aplica `enabled`, preferencias y
  baja. Solo la llaman funciones y triggers.
- Envío: toma filas con `for update skip locked`, reintenta con espera creciente (máx. 5). Idioma de
  `profiles.language` (por defecto `es`). El correo del destinatario se lee al enviar.
- Evento nuevo = fila en `notification_types` + plantillas es/en + una llamada a `notify` + etiqueta.

## Eventos iniciales

| Clave | Cuándo | A quién | ¿Desactivable? |
| --- | --- | --- | --- |
| `pin_request.approved` / `.rejected` | solicitud de pin nuevo, de cambio o de ficha resuelta | quien la pidió | sí |
| `message.received` | mensaje nuevo o respuesta | destinatario | sí |
| `application.in_review` / `.approved` / `.rejected` | cambia la postulación | postulante | sí |
| `security.password_changed` | cambia `auth.users.encrypted_password` | la cuenta | no |
| `account_request.received` / `.rejected` | solicitud de cuenta | quien la pidió | no |

- Mensajes: se espera 5 minutos y no se envía si ya se leyó; como máximo uno por conversación y hora. El
  correo no incluye el texto del mensaje, solo un enlace.
- Contraseña: probar que iniciar sesión no reescribe el hash (daría avisos falsos). Si ocurre, usar el aviso
  nativo de Supabase (su plantilla no sería editable desde la app).

## Baja desde el correo

- Todo correo opcional lleva en el pie «Dejar de recibir estos correos» y «Elegir qué recibir», y las
  cabeceras `List-Unsubscribe` y `List-Unsubscribe-Post` (baja con un clic).
- Función `email-unsubscribe` (sin sesión, con token): `POST` da de baja; abrir el enlace solo muestra una
  página de confirmación, porque los antivirus de correo visitan los enlaces.
- La baja afecta a un tipo o a todos los opcionales. Se puede revertir desde la cuenta.
- Los obligatorios (seguridad y cuenta) no llevan baja y lo dicen en el pie.

## Pantallas

- **Administración → Correos** (permiso nuevo `notifications.manage`):
  - activar o desactivar cada tipo;
  - editar plantillas es/en, con variables permitidas por tipo (`{{name}}`, `{{pin_title}}`…), vista previa y
    «restaurar original»;
  - «Enviar prueba» a tu propio correo, mostrando el error de SMTP si falla;
  - registro de envíos con estado, error y reintento.
- **Cuenta → Notificaciones:** una casilla por tipo opcional y «No recibir correos opcionales».
- Plantillas en texto plano (sin HTML libre); diseño y pie fijos en la función, así no se puede quitar la
  baja. Variables escapadas.
- Cambios de tipos y plantillas quedan en auditoría.
- Las plantillas de Supabase Auth se editan en su Dashboard (fuente versionada en `supabase/templates/`).

## Pruebas

- Local: `supabase start` incluye un buzón de prueba (requiere Docker).
- Dev: SMTP de test + `MAIL_ONLY_TO`.
- Pruebas SQL de `notify` (preferencias, baja, duplicados, quién lee qué) y de la función (plantillas,
  escapado, reintentos) con el transporte simulado.

## Despliegue

| Cambia | Qué hacer |
| --- | --- |
| Tablas, triggers, `notify`, evento nuevo | migración (workflow «Database migrations») |
| Código de una Edge Function | desplegarla (`supabase functions deploy <nombre>`) |
| Plantillas o tipos activos | nada: se editan en administración |
| Datos de SMTP | actualizar secretos y Dashboard; sin redesplegar |

Una vez por proyecto: secretos, SMTP en el Dashboard y, en Vault, la URL de `send-emails` y la clave
compartida con la que el cron la llama. En la fase 1, el despliegue de funciones se automatiza en GitHub Actions.

## Fases

Cada una se puede desplegar sola, con su commit, pruebas y `docs/product/notifications.md`.

- [x] 0. Configurar el SMTP propio en dev y comprobar el puerto desde una función.
- [x] 1. Base: tablas, `notify`, `send-emails`, cron, «Enviar prueba» y despliegue automático de funciones.
- [x] 2. Eventos: pines, postulaciones, mensajes, contraseña.
- [ ] 3. Preferencias en la cuenta y baja desde el correo.
- [ ] 4. Administración: tipos, plantillas, registro.
- [ ] 5. Solicitud de cuenta e invitación por correo.

La fase 3 va antes de abrir envíos en producción.

## Fuera de alcance

Notificaciones dentro de la app o push, resúmenes diarios, correos masivos.
