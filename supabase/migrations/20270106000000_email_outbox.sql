-- Email notifications, the base: types, templates, what each person turned off, and a queue that the
-- `send-emails` Edge Function empties. Events enter only through `notify`. Needs 20261130 (profile language).

insert into public.permissions (key, name_es, name_en, description_es, description_en, scopable) values
  ('notifications.manage', 'Gestionar correos', 'Manage emails', 'Configurar las notificaciones por correo y enviar pruebas.', 'Set up email notifications and send tests.', false);

-- ---------------------------------------------------------------------------
-- Tables: nothing here is read or written by the app directly.
-- ---------------------------------------------------------------------------
create table public.notification_types (
  key text primary key,
  category text not null check (category in ('account', 'activity', 'security')),
  enabled boolean not null default true,
  -- Sent whatever the person turned off.
  mandatory boolean not null default false
);

create table public.notification_templates (
  key text not null references public.notification_types (key) on delete cascade,
  locale text not null check (locale in ('es', 'en')),
  subject text not null check (char_length(btrim(subject)) between 1 and 200),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  button text not null default '' check (char_length(button) <= 60),
  primary key (key, locale)
);

-- A row means "do not send me this one".
create table public.notification_preferences (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null references public.notification_types (key) on delete cascade,
  primary key (user_id, key)
);

create table public.email_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  unsubscribed_all boolean not null default false,
  unsubscribe_token uuid not null unique default gen_random_uuid()
);

create table public.email_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null references public.notification_types (key),
  data jsonb not null default '{}',
  status text not null default 'queued' check (status in ('queued', 'sending', 'sent', 'skipped', 'failed')),
  attempts int not null default 0,
  error text not null default '',
  dedupe_key text,
  send_after timestamptz not null default now(),
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index email_outbox_due_idx on public.email_outbox (send_after) where status in ('queued', 'sending');
-- One waiting email per thing told.
create unique index email_outbox_dedupe_idx on public.email_outbox (dedupe_key) where status = 'queued';

alter table public.notification_types enable row level security;
alter table public.notification_templates enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.email_settings enable row level security;
alter table public.email_outbox enable row level security;
revoke all on public.notification_types, public.notification_templates, public.notification_preferences,
  public.email_settings, public.email_outbox from anon, authenticated;

insert into public.notification_types (key, category, mandatory) values ('system.test', 'account', true);
insert into public.notification_templates (key, locale, subject, body, button) values
  ('system.test', 'es', 'Correo de prueba', E'Hola {{name}}:\n\nSi lees esto, el envío de correos funciona.', 'Abrir el sitio'),
  ('system.test', 'en', 'Test email', E'Hi {{name}},\n\nIf you can read this, sending email works.', 'Open the site');

-- ---------------------------------------------------------------------------
-- Queueing
-- ---------------------------------------------------------------------------
-- Whether this person gets this type: switched on, and not turned off by them unless it is mandatory.
create function public.wants_email(p_user uuid, p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.notification_types t
    where t.key = p_key and t.enabled and (
      t.mandatory or (
        not exists (select 1 from public.notification_preferences p where p.user_id = p_user and p.key = p_key)
        and not exists (select 1 from public.email_settings s where s.user_id = p_user and s.unsubscribed_all)
      )
    )
  );
$$;

-- The only way in, for triggers and functions. Returns the queued email, or null when there is none to send.
create function public.notify(
  p_user uuid, p_key text, p_data jsonb default '{}', p_dedupe text default null, p_delay interval default '0'
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  queued bigint;
begin
  if p_user is null or not public.wants_email(p_user, p_key) then
    return null;
  end if;
  insert into public.email_settings (user_id) values (p_user) on conflict do nothing;
  insert into public.email_outbox (user_id, key, data, dedupe_key, send_after)
  values (p_user, p_key, coalesce(p_data, '{}'), p_dedupe, now() + p_delay)
  on conflict (dedupe_key) where status = 'queued' do nothing
  returning id into queued;
  return queued;
end;
$$;

-- "Send me a test": queued for the caller; the function sends it right away.
create function public.queue_test_email()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_permission('notifications.manage') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return public.notify((select auth.uid()), 'system.test', '{"path": "#/inicio"}');
end;
$$;

-- ---------------------------------------------------------------------------
-- Sending (the Edge Function, with the service role)
-- ---------------------------------------------------------------------------
-- Takes due emails, so that two runs never send the same one. One abandoned mid-way comes back after 5 minutes.
create function public.claim_emails(p_limit int default 20, p_only bigint default null)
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

-- What happened. A failure is retried later, waiting longer each time, five times at most.
create function public.finish_email(p_id bigint, p_status text, p_error text default '', p_retry boolean default true)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.email_outbox o
  set status = case when p_status = 'failed' and p_retry and o.attempts < 5 then 'queued' else p_status end,
      error = left(coalesce(p_error, ''), 500),
      send_after = case when p_status = 'failed' then now() + make_interval(mins => o.attempts * o.attempts) else o.send_after end,
      sent_at = case when p_status = 'sent' then now() end,
      locked_at = null,
      -- A retry no longer stands for "the waiting one": a newer one may already be queued.
      dedupe_key = case when p_status = 'failed' then null else o.dedupe_key end
  where o.id = p_id and o.status = 'sending';
$$;

revoke all on function public.wants_email(uuid, text) from public, anon, authenticated;
revoke all on function public.notify(uuid, text, jsonb, text, interval) from public, anon, authenticated;
revoke all on function public.claim_emails(int, bigint) from public, anon, authenticated;
revoke all on function public.finish_email(bigint, text, text, boolean) from public, anon, authenticated;
revoke all on function public.queue_test_email() from public, anon;
grant execute on function public.queue_test_email() to authenticated;
grant execute on function public.claim_emails(int, bigint) to service_role;
grant execute on function public.finish_email(bigint, text, text, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Every minute: call the function when something is due
-- ---------------------------------------------------------------------------
-- The address and the shared key live in Vault, set once per project (see README, "Email"). Until then
-- emails only wait in the queue.
create function public.dispatch_emails()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  address text;
  secret text;
begin
  if not exists (
    select 1 from public.email_outbox o
    where (o.status = 'queued' and o.send_after <= now())
      or (o.status = 'sending' and o.locked_at < now() - interval '5 minutes')
  ) then
    return;
  end if;
  select s.decrypted_secret into address from vault.decrypted_secrets s where s.name = 'send_emails_url';
  select s.decrypted_secret into secret from vault.decrypted_secrets s where s.name = 'send_emails_secret';
  if address is null or secret is null then
    return;
  end if;
  perform net.http_post(
    url := address,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb
  );
end;
$$;
revoke all on function public.dispatch_emails() from public, anon, authenticated;

-- Skipped where the extensions do not exist (a plain Postgres).
do $$
begin
  if (select count(*) from pg_available_extensions where name in ('pg_cron', 'pg_net')) = 2 then
    create extension if not exists pg_net;
    create extension if not exists pg_cron;
    perform cron.schedule('send-emails', '* * * * *', 'select public.dispatch_emails()');
  end if;
end;
$$;
