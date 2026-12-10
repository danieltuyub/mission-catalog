-- Email notifications, the events: pin requests, applications, messages and password changes. Each one is a
-- trigger, so it holds however the row was changed. Needs 20270106 (email outbox).

insert into public.notification_types (key, category, mandatory) values
  ('pin_request.approved', 'activity', false),
  ('pin_request.rejected', 'activity', false),
  ('application.in_review', 'activity', false),
  ('application.approved', 'activity', false),
  ('application.rejected', 'activity', false),
  ('message.received', 'activity', false),
  ('security.password_changed', 'security', true);

insert into public.notification_templates (key, locale, subject, body, button) values
  ('pin_request.approved', 'es', 'Tu solicitud de pin fue aprobada', E'Hola {{name}}:\n\nAprobamos tu solicitud sobre el pin «{{title}}».', 'Ver mis solicitudes'),
  ('pin_request.approved', 'en', 'Your pin request was approved', E'Hi {{name}},\n\nWe approved your request about the pin "{{title}}".', 'View my requests'),
  ('pin_request.rejected', 'es', 'Tu solicitud de pin fue rechazada', E'Hola {{name}}:\n\nNo aprobamos tu solicitud sobre el pin «{{title}}».', 'Ver mis solicitudes'),
  ('pin_request.rejected', 'en', 'Your pin request was rejected', E'Hi {{name}},\n\nWe did not approve your request about the pin "{{title}}".', 'View my requests'),
  ('application.in_review', 'es', 'Tu postulación está en revisión', E'Hola {{name}}:\n\nYa están revisando tu postulación al proyecto «{{project}}».', 'Ver mis postulaciones'),
  ('application.in_review', 'en', 'Your application is being reviewed', E'Hi {{name}},\n\nYour application to the project "{{project}}" is being reviewed.', 'View my applications'),
  ('application.approved', 'es', 'Tu postulación fue aprobada', E'Hola {{name}}:\n\nAprobaron tu postulación al proyecto «{{project}}».', 'Ver mis postulaciones'),
  ('application.approved', 'en', 'Your application was approved', E'Hi {{name}},\n\nYour application to the project "{{project}}" was approved.', 'View my applications'),
  ('application.rejected', 'es', 'Respuesta a tu postulación', E'Hola {{name}}:\n\nTu postulación al proyecto «{{project}}» no fue aprobada.', 'Ver mis postulaciones'),
  ('application.rejected', 'en', 'An answer to your application', E'Hi {{name}},\n\nYour application to the project "{{project}}" was not approved.', 'View my applications'),
  ('message.received', 'es', 'Tienes un mensaje nuevo', E'Hola {{name}}:\n\nTe escribieron y todavía no has leído el mensaje.', 'Leer el mensaje'),
  ('message.received', 'en', 'You have a new message', E'Hi {{name}},\n\nSomeone wrote to you and you have not read the message yet.', 'Read the message'),
  ('security.password_changed', 'es', 'Tu contraseña cambió', E'Hola {{name}}:\n\nLa contraseña de tu cuenta acaba de cambiar.\n\nSi no fuiste tú, recupera tu cuenta desde la pantalla de inicio de sesión y avísanos.', 'Ir a mi cuenta'),
  ('security.password_changed', 'en', 'Your password changed', E'Hi {{name}},\n\nThe password of your account was just changed.\n\nIf it was not you, recover your account from the sign-in screen and let us know.', 'Go to my account');

-- ---------------------------------------------------------------------------
-- Events
-- ---------------------------------------------------------------------------
-- `notify` for triggers: what the person did never fails because the email could not be queued.
create function public.notify_event(
  p_user uuid, p_key text, p_data jsonb, p_dedupe text default null, p_delay interval default '0'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify(p_user, p_key, p_data, p_dedupe, p_delay);
exception when others then
  raise warning 'notify % failed: %', p_key, sqlerrm;
end;
$$;

-- Nobody is told about what they resolved themselves.
create function public.email_pin_request_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.requested_by is distinct from (select auth.uid()) then
    perform public.notify_event(
      new.requested_by, 'pin_request.' || new.status,
      jsonb_build_object('title', new.title, 'path', '#/cuenta/solicitudes')
    );
  end if;
  return null;
end;
$$;
create trigger pin_requests_email
  after update of status on public.pin_requests
  for each row when (old.status = 'pending' and new.status in ('approved', 'rejected'))
  execute function public.email_pin_request_review();

create function public.email_application_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_event(
    new.user_id, 'application.' || new.status,
    jsonb_build_object(
      'project', (select p.name from public.projects p where p.id = new.project_id),
      'path', '#/cuenta/postulaciones/enviadas'
    )
  );
  return null;
end;
$$;
create trigger project_applications_email
  after update of status on public.project_applications
  for each row when (old.status is distinct from new.status and new.status in ('in_review', 'approved', 'rejected'))
  execute function public.email_application_status();

-- Five minutes to read it first; then at most one an hour per conversation. The text never travels.
create function public.email_new_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  wait interval;
begin
  select greatest(interval '5 minutes', max(o.sent_at) + interval '1 hour' - now()) into wait
  from public.email_outbox o
  where o.user_id = new.recipient_id and o.key = 'message.received'
    and o.data ->> 'conversation' = new.conversation_id::text;
  perform public.notify_event(
    new.recipient_id, 'message.received',
    jsonb_build_object('conversation', new.conversation_id, 'path', '#/cuenta/mensajes/' || new.conversation_id),
    'message:' || new.conversation_id || ':' || new.recipient_id,
    wait
  );
  return null;
end;
$$;
create trigger messages_email
  after insert on public.messages
  for each row execute function public.email_new_message();

-- A first password (an invitation) is not a change.
create function public.email_password_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_event(new.id, 'security.password_changed', '{"path": "#/cuenta/perfil"}');
  return null;
end;
$$;
create trigger users_password_email
  after update of encrypted_password on auth.users
  for each row when (coalesce(old.encrypted_password, '') <> '' and old.encrypted_password is distinct from new.encrypted_password)
  execute function public.email_password_changed();

revoke all on function public.notify_event(uuid, text, jsonb, text, interval),
  public.email_pin_request_review(), public.email_application_status(), public.email_new_message(),
  public.email_password_changed() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- As before, and an email about messages already read is not sent.
-- ---------------------------------------------------------------------------
create or replace function public.claim_emails(p_limit int default 20, p_only bigint default null)
returns table (
  id bigint, email text, name text, locale text, subject text, body text, button text, data jsonb, attempts int
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  taken bigint[];
begin
  select array_agg(d.id) into taken from (
    select o.id from public.email_outbox o
    where (p_only is null or o.id = p_only)
      and (
        (o.status = 'queued' and o.send_after <= now())
        or (o.status = 'sending' and o.locked_at < now() - interval '5 minutes')
      )
    order by o.send_after
    limit p_limit
    for update skip locked
  ) d;

  -- Turned off while it waited.
  update public.email_outbox o set status = 'skipped'
  where o.id = any (taken) and not public.wants_email(o.user_id, o.key);

  -- Read while it waited.
  update public.email_outbox o set status = 'skipped'
  where o.id = any (taken) and o.key = 'message.received' and not exists (
    select 1 from public.messages m
    where m.conversation_id = (o.data ->> 'conversation')::uuid and m.recipient_id = o.user_id and m.read_at is null
  );

  update public.email_outbox o set status = 'sending', locked_at = now(), attempts = o.attempts + 1
  where o.id = any (taken) and o.status <> 'skipped';

  return query
  select o.id, u.email::text, coalesce(p.first_name, ''), t.locale, t.subject, t.body, t.button, o.data, o.attempts
  from public.email_outbox o
  join auth.users u on u.id = o.user_id
  left join public.profiles p on p.user_id = o.user_id
  join public.notification_templates t on t.key = o.key and t.locale = coalesce(p.language, 'es')
  where o.id = any (taken) and o.status = 'sending';
end;
$$;
