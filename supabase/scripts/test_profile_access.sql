-- Access rules of roles, profiles and profile pins, by kind of caller. Everything happens inside one
-- transaction that is rolled back: nothing stays. Run it against `development` only, with the
-- migrations applied (see README, "Database tests"). Any failure aborts with its label.
begin;

-- Coordinates travel as text between steps: keep every digit (some sessions default to 0).
set local extra_float_digits = 1;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
select set_config('test.root', current_user, true);

-- Test accounts: 1 owner, 2 other, 3 validator, 4 admin, 5 account manager (users.manage),
-- 6 historian (profiles.audit_read), 7 pin reviewer (pins.approve), 8 profile editor.
create function pg_temp.u(n int) returns uuid language sql immutable
as $$ select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- The next statements run as that user (null: signed out).
create function pg_temp.act_as(uid uuid) returns void language plpgsql as $$
begin
  perform set_config(
    'request.jwt.claims',
    case when uid is null then '' else json_build_object('sub', uid, 'role', 'authenticated')::text end,
    true
  );
  perform set_config('role', case when uid is null then 'anon' else 'authenticated' end, true);
end $$;

create function pg_temp.root() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', current_setting('test.root'), true);
end $$;

create function pg_temp.ok(passed boolean, label text) returns void language plpgsql as $$
begin
  if passed is not true then
    raise exception 'FAILED: %', label;
  end if;
end $$;

create function pg_temp.fails(statement text, expected text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if position(expected in sqlerrm) > 0 then
      return;
    end if;
    raise exception 'FAILED: expected "%", got "%" for: %', expected, sqlerrm, statement;
  end;
  raise exception 'FAILED: expected "%" but it succeeded: %', expected, statement;
end $$;

-- Rows a statement touched (row level security makes forbidden updates touch none).
create function pg_temp.touched(statement text) returns int language plpgsql as $$
declare
  n int;
begin
  execute statement;
  get diagnostics n = row_count;
  return n;
end $$;

create function pg_temp.skill(skill_name text) returns uuid language sql stable
as $$ select id from public.skills where name_en = skill_name $$;

create function pg_temp.held(uid uuid) returns text language sql stable
as $$ select string_agg(role, ',' order by role) from public.user_roles where user_id = uid $$;

-- Values captured by one step for a later one.
create function pg_temp.keep(k text, v text) returns text language sql
as $$ select set_config('test.' || k, v, true) $$;
create function pg_temp.kept(k text) returns text language sql stable
as $$ select current_setting('test.' || k) $$;

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated',
       'qa-access-' || n || '@example.invalid',
       case when n = 2 then '{}'::jsonb else jsonb_build_object('first_name', case n when 1 then 'Ana' else 'QA' || n end) end
from generate_series(1, 8) as n;

select pg_temp.ok(
  (select count(*) from public.user_roles where user_id::text like '00000000-0000-4000-8000-%' and role = 'subscriber') = 8
  and (select count(*) from public.profile_details where user_id::text like '00000000-0000-4000-8000-%') = 8,
  'new accounts get the subscriber role and an empty profile'
);

insert into public.user_roles (user_id, role) values (pg_temp.u(4), 'admin'), (pg_temp.u(3), 'validator');

-- ---------------------------------------------------------------------------
-- Role management
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(4));
select pg_temp.ok(public.admin_save_role(null, 'QA cuentas', 'QA accounts', false, array['users.manage']) = 'qa_accounts', 'admin creates a role');
select public.admin_save_role(null, 'QA historial', 'QA history', false, array['profiles.audit_read']);
select public.admin_save_role(null, 'QA pins', 'QA pins', false, array['pins.approve']);
select public.admin_save_role(null, 'QA editor', 'QA editor', false, array['profiles.edit_any']);
select public.admin_set_user_role(pg_temp.u(5), array['qa_accounts']);
select public.admin_set_user_role(pg_temp.u(6), array['qa_history']);
select public.admin_set_user_role(pg_temp.u(7), array['qa_pins']);
select public.admin_set_user_role(pg_temp.u(8), array['qa_editor']);
select pg_temp.root();
select pg_temp.ok(pg_temp.held(pg_temp.u(5)) = 'qa_accounts,subscriber', 'setting roles keeps subscriber');

select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_user_role(pg_temp.u(2), array['creator']);
select pg_temp.ok(public.is_creator(pg_temp.u(2)), 'an added role gives its permissions');
select public.admin_set_user_role(pg_temp.u(2), '{}'::text[]);
select pg_temp.ok(not public.is_creator(pg_temp.u(2)), 'a removed role takes its permissions');
select pg_temp.fails($q$ select public.admin_set_user_role(pg_temp.u(4), array['creator']) $q$, 'own_role');
select pg_temp.fails($q$ select public.admin_set_user_role(pg_temp.u(2), array['nope']) $q$, 'invalid_role');
select pg_temp.fails($q$ select public.admin_save_role('admin', 'a', 'a', false, '{}') $q$, 'admin_role_locked');
select pg_temp.fails($q$ select public.admin_save_role(null, 'x', 'x', false, array['nope.nope']) $q$, 'invalid_permission');
select pg_temp.fails($q$ select public.admin_delete_role('creator') $q$, 'system_role');
select pg_temp.fails($q$ select public.admin_delete_role('qa_accounts') $q$, 'role_in_use');
select public.admin_save_role(null, 'QA temporal', 'QA temporary', false, array['projects.save']);
select public.admin_delete_role('qa_temporary');
select pg_temp.ok(not exists (select 1 from public.roles where id = 'qa_temporary'), 'an unused role can be deleted');
select pg_temp.fails($q$ delete from public.user_roles where user_id = pg_temp.u(2) $q$, 'permission denied');

select pg_temp.act_as(pg_temp.u(5));
select pg_temp.fails($q$ select public.admin_set_user_role(pg_temp.u(2), array['creator']) $q$, 'forbidden');
select pg_temp.fails($q$ select public.admin_save_role(null, 'x', 'x', false, '{}') $q$, 'forbidden');
select pg_temp.ok((select count(*) from public.role_permissions) = 0, 'only admins read role permissions');
select pg_temp.ok(
  (select email is not null from public.admin_user_directory() d where d.user_id = pg_temp.u(1)),
  'users.manage sees emails in the directory'
);
select public.audit_user_created(pg_temp.u(2), array['subscriber']);

select pg_temp.act_as(pg_temp.u(7));
select pg_temp.ok(
  (select d.first_name = 'Ana' and d.email is null and not d.creates_projects
   from public.admin_user_directory() d where d.user_id = pg_temp.u(1)),
  'a panel permission sees names, not emails'
);
select pg_temp.fails($q$ select public.audit_user_created(pg_temp.u(2), array['subscriber']) $q$, 'forbidden');

select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ select * from public.admin_user_directory() $q$, 'forbidden');

select pg_temp.act_as(null);
select pg_temp.fails($q$ select * from public.admin_user_directory() $q$, 'permission denied');

-- ---------------------------------------------------------------------------
-- Signed out
-- ---------------------------------------------------------------------------
select pg_temp.act_as(null);
select pg_temp.fails($q$ select * from public.profile_details $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.profile_backers $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.skills $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.roles $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.permissions $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.role_requests $q$, 'permission denied');
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(1), 'testimony', true, null) $q$, 'permission denied');
select id, title, description, lat, lng, kind from public.pins limit 1;

-- ---------------------------------------------------------------------------
-- Owner
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set testimony = '  Mi testimonio  ', household = 'family', home_country = 'México' where user_id = pg_temp.u(1) $q$) = 1, 'owner edits own profile');
select pg_temp.ok((select testimony = 'Mi testimonio' and testimony_updated_at is not null from public.profile_details where user_id = pg_temp.u(1)), 'testimony is trimmed and dated');
select pg_temp.fails($q$ update public.profile_details set testimony_updated_at = now() $q$, 'permission denied');
insert into public.profile_backers (kind, name, phone) select 'person', 'Respaldo ' || n, '555' from generate_series(1, 5) as n;
select pg_temp.fails($q$ insert into public.profile_backers (kind, name, phone) values ('person', 'Sexto', '555') $q$, 'too_many_backers');
delete from public.profile_backers where name = 'Respaldo 5';
select pg_temp.fails($q$ insert into public.profile_backers (kind, name) values ('person', 'Sin contacto') $q$, 'check constraint');
insert into public.profile_backers (kind, name, email) values ('church', 'Iglesia', 'a@example.invalid');
insert into public.profile_senders (kind, name, phone) values ('church', 'Envía', '555');
select pg_temp.fails($q$ insert into public.profile_senders (kind, name, phone) values ('church', 'Otra', '555') $q$, 'duplicate key');
select public.set_user_skills(pg_temp.u(1), 'spiritual', array[pg_temp.skill('Teaching'), pg_temp.skill('Preaching')]);
select public.set_user_skills(pg_temp.u(1), 'manual', array[pg_temp.skill('Electrical work')]);
select public.set_user_trainings(pg_temp.u(1), array(select id from public.trainings where name = 'CFTN'));
select pg_temp.ok((select count(*) from public.user_skills where user_id = pg_temp.u(1)) = 3 and (select count(*) from public.user_trainings) = 1, 'owner saves skills and trainings');
select public.set_user_trainings(pg_temp.u(1), ids, jsonb_build_object(ids[1], 2020))
from (select array(select id from public.trainings where name = 'CFTN') as ids) as s;
select public.set_user_trainings(pg_temp.u(1), array(select id from public.trainings where name = 'CFTN'));
select pg_temp.ok((select year from public.user_trainings where user_id = pg_temp.u(1)) = 2020, 'the year is saved, and kept by a save without years');
select pg_temp.fails($q$ select public.set_user_trainings(pg_temp.u(1), ids, jsonb_build_object(ids[1], 2100)) from (select array(select id from public.trainings where name = 'CFTN') as ids) as s $q$, 'invalid_training_year');
select public.set_user_trainings(pg_temp.u(1), ids, jsonb_build_object(ids[1], 2020), jsonb_build_object(ids[1], ' Puebla '))
from (select array(select id from public.trainings where name = 'CFTN') as ids) as s;
select public.set_user_trainings(pg_temp.u(1), ids, jsonb_build_object(ids[1], 2020))
from (select array(select id from public.trainings where name = 'CFTN') as ids) as s;
select pg_temp.ok((select place from public.user_trainings where user_id = pg_temp.u(1)) = 'Puebla', 'the place is saved trimmed, and kept by a save without places');
select pg_temp.fails($q$ select public.set_user_trainings(pg_temp.u(1), ids, '{}', jsonb_build_object(ids[1], repeat('x', 101))) from (select array(select id from public.trainings where name = 'CFTN') as ids) as s $q$, 'user_trainings_place_check');
select pg_temp.fails($q$ select public.set_user_skills(pg_temp.u(1), 'manual', array[pg_temp.skill('Teaching')]) $q$, 'invalid_skill');
select pg_temp.fails($q$ insert into public.user_skills values (pg_temp.u(1), pg_temp.skill('Plumbing')) $q$, 'permission denied');
select pg_temp.fails($q$ select public.set_user_skills(pg_temp.u(2), 'manual', '{}') $q$, 'forbidden');
select pg_temp.fails($q$ insert into public.skills (category, name_es, name_en) values ('manual', 'x', 'x') $q$, 'row-level security');
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(1), 'testimony', true, null) $q$, 'forbidden');

-- ---------------------------------------------------------------------------
-- Another user
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.ok(
  not exists (select 1 from public.profile_details where user_id = pg_temp.u(1))
  and not exists (select 1 from public.profile_backers where user_id = pg_temp.u(1))
  and not exists (select 1 from public.user_skills where user_id = pg_temp.u(1))
  and not exists (select 1 from public.profiles where user_id = pg_temp.u(1)),
  'others see nothing of a profile'
);
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set testimony = 'x' where user_id = pg_temp.u(1) $q$) = 0, 'others edit nothing');
select pg_temp.fails($q$ insert into public.profile_backers (user_id, kind, name, phone) values (pg_temp.u(5), 'person', 'x', '1') $q$, 'row-level security');
select pg_temp.fails($q$ insert into public.profile_senders (user_id, kind, name, phone) values (pg_temp.u(5), 'person', 'x', '1') $q$, 'row-level security');
select pg_temp.fails($q$ select public.set_user_trainings(pg_temp.u(1), '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.set_user_trainings(pg_temp.u(1), '{}', '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.set_user_trainings(pg_temp.u(1), '{}', '{}', '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.profile_pin_state(pg_temp.u(1)) $q$, 'forbidden');

-- ---------------------------------------------------------------------------
-- Profile editor: everyone's but admins'
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(8));
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set home_description = 'editado' where user_id = pg_temp.u(1) $q$) = 1, 'editor edits a profile');
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set home_description = 'editado' where user_id = pg_temp.u(4) $q$) = 0, 'editor cannot edit an admin');
select pg_temp.ok(exists (select 1 from public.profile_details where user_id = pg_temp.u(4)), 'editor reads an admin profile');

-- ---------------------------------------------------------------------------
-- Verification
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.ok(
  (select count(*) from public.profile_backers where user_id = pg_temp.u(1)) = 5
  and exists (select 1 from public.profiles where user_id = pg_temp.u(1)),
  'validator reads the whole profile'
);
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set testimony = 'x' where user_id = pg_temp.u(1) $q$) = 0, 'validator cannot edit');
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(1), 'testimony', true, null) $q$, 'content_changed');
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(2), 'testimony', true, null) $q$, 'empty_content');
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(3), 'testimony', true, null) $q$, 'own_profile');
select public.verify_profile(pg_temp.u(1), s.subject, true, s.seen)
from public.profile_details d
cross join lateral (values ('testimony', d.testimony_updated_at), ('spiritual_skills', d.spiritual_skills_updated_at)) as s (subject, seen)
where d.user_id = pg_temp.u(1);

select pg_temp.act_as(pg_temp.u(1));
select pg_temp.ok((select count(*) from public.profile_verifications where invalidated_at is null) = 2, 'owner sees both verifications');
select pg_temp.ok(
  (select content = to_jsonb('Mi testimonio'::text) from public.profile_verifications where subject = 'testimony' and invalidated_at is null)
  and (select jsonb_array_length(content) = 2 and content @> '[{"name_en": "Teaching"}, {"name_en": "Preaching"}]'
       from public.profile_verifications where subject = 'spiritual_skills' and invalidated_at is null),
  'a verification keeps what was verified'
);
select pg_temp.fails($q$ select public.profile_verified_content(pg_temp.u(1), 'testimony') $q$, 'permission denied');
select pg_temp.fails($q$ update public.profile_verifications set invalidated_at = null $q$, 'permission denied');
update public.profile_details set testimony = 'Testimonio nuevo' where user_id = pg_temp.u(1);
select pg_temp.ok((select string_agg(subject, ',') from public.profile_verifications where invalidated_at is null) = 'spiritual_skills', 'editing the testimony invalidates only it');
select pg_temp.ok((select content = to_jsonb('Mi testimonio'::text) from public.profile_verifications where subject = 'testimony'), 'the copy stays after a change');
select public.set_user_skills(pg_temp.u(1), 'manual', '{}');
select pg_temp.ok((select count(*) from public.profile_verifications where invalidated_at is null) = 1, 'manual skills do not invalidate');
select pg_temp.keep('spiritual_seen', (select spiritual_skills_updated_at::text from public.profile_details where user_id = pg_temp.u(1)));
select public.set_user_skills(pg_temp.u(1), 'spiritual', array[pg_temp.skill('Preaching')]);
select pg_temp.ok(not exists (select 1 from public.profile_verifications where invalidated_at is null), 'spiritual skills invalidate');
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(1), 'spiritual_skills', true, pg_temp.kept('spiritual_seen')::timestamptz) $q$, 'content_changed');

-- ---------------------------------------------------------------------------
-- Catalogs
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(4));
update public.skills set active = false where name_en = 'Preaching';
select pg_temp.fails($q$ delete from public.skills where name_en = 'Preaching' $q$, 'foreign key');
select pg_temp.fails($q$ update public.skills set category = 'manual' where name_en = 'Teaching' $q$, 'category_is_fixed');
select pg_temp.fails($q$ insert into public.skills (category, name_es, name_en) values ('manual', 'Sin área', 'No area') $q$, 'skills_area_check');
select pg_temp.fails($q$ update public.skills set area_id = (select area_id from public.skills where name_en = 'Plumbing') where name_en = 'Teaching' $q$, 'skills_area_check');
select pg_temp.fails($q$ delete from public.skill_areas where name_en = 'Construction' $q$, 'foreign key');
update public.skill_areas set active = false where name_en = 'Construction';
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.fails($q$ select public.set_user_skills(pg_temp.u(1), 'manual', array[pg_temp.skill('Plumbing')]) $q$, 'invalid_skill');
select pg_temp.ok(pg_temp.touched($q$ update public.skill_areas set active = true $q$) = 0, 'only catalog managers change areas');
select pg_temp.act_as(pg_temp.u(4));
update public.skill_areas set active = true where name_en = 'Construction';
select pg_temp.act_as(pg_temp.u(1));
select public.set_user_skills(pg_temp.u(1), 'manual', array[pg_temp.skill('Plumbing')]);
select pg_temp.act_as(pg_temp.u(4));
update public.skill_areas set active = false where name_en = 'Construction';
select pg_temp.act_as(pg_temp.u(1));
select public.set_user_skills(pg_temp.u(1), 'manual', array[pg_temp.skill('Plumbing')]);
select pg_temp.ok(exists (select 1 from public.user_skills where user_id = pg_temp.u(1) and skill_id = pg_temp.skill('Plumbing')), 'a skill of an inactive area is kept');
select pg_temp.act_as(pg_temp.u(1));
select public.set_user_skills(pg_temp.u(1), 'spiritual', array[pg_temp.skill('Preaching'), pg_temp.skill('Teaching')]);
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ select public.set_user_skills(pg_temp.u(2), 'spiritual', array[pg_temp.skill('Preaching')]) $q$, 'invalid_skill');

-- ---------------------------------------------------------------------------
-- Role requests
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(1));
insert into public.role_requests (role, message) values ('creator', 'Quiero publicar');
select pg_temp.fails($q$ insert into public.role_requests (role, message) values ('creator', 'otra') $q$, 'duplicate key');
select pg_temp.fails($q$ insert into public.role_requests (role, message) values ('admin', 'x') $q$, 'row-level security');
select pg_temp.fails($q$ insert into public.role_requests (role, message) values ('validator', 'x') $q$, 'row-level security');
select pg_temp.fails($q$ insert into public.role_requests (role, message, status) values ('creator', 'x', 'approved') $q$, 'permission denied');
select pg_temp.keep('role_request', (select id::text from public.role_requests where user_id = pg_temp.u(1)));
select pg_temp.act_as(pg_temp.u(5));
select pg_temp.ok(not exists (select 1 from public.role_requests), 'account manager sees no role requests');
select pg_temp.fails($q$ select public.review_role_request(pg_temp.kept('role_request')::uuid, true) $q$, 'forbidden');
select pg_temp.act_as(pg_temp.u(4));
select public.review_role_request(pg_temp.kept('role_request')::uuid, true);
select pg_temp.fails($q$ select public.review_role_request(pg_temp.kept('role_request')::uuid, false) $q$, 'already_reviewed');
select pg_temp.ok(public.is_creator(pg_temp.u(1)), 'approval grants the role');
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.fails($q$ insert into public.role_requests (role, message) values ('creator', 'x') $q$, 'row-level security');

-- ---------------------------------------------------------------------------
-- Account manager and admin accounts
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(5));
select pg_temp.fails($q$ select public.admin_set_user_ban(pg_temp.u(4), now() + interval '1 day') $q$, 'forbidden');
select pg_temp.ok(pg_temp.touched($q$ update public.profiles set last_name = 'x' where user_id = pg_temp.u(4) $q$) = 0, 'manager cannot edit an admin');
select pg_temp.ok(pg_temp.touched($q$ update public.profiles set last_name = 'x' where user_id = pg_temp.u(2) $q$) = 1, 'manager edits a user');
select public.admin_set_user_ban(pg_temp.u(2), now() + interval '1 day');
select public.admin_set_user_ban(pg_temp.u(2), null);

-- ---------------------------------------------------------------------------
-- Profile pin: request
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ select public.submit_profile_pin(pg_temp.u(1), 19.4, -99.1, '', '', '', '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.submit_profile_pin(pg_temp.u(2), 19.4, -99.1, '', '', '', '{}') $q$, 'first_name_required');

select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('request', public.submit_profile_pin(pg_temp.u(1), 10, 10, 'México', '', '', array['es'])::text);
select pg_temp.ok(public.submit_profile_pin(pg_temp.u(1), 19.4, -99.1, 'México', 'CDMX', '', array['es'])::text = pg_temp.kept('request'), 'a new submission replaces the waiting one');
select pg_temp.ok((select count(*) = 1 and bool_and(title = 'Ana' and kind = 'family' and lat = 19.4) from public.pin_requests), 'owner sees the one request, filled by the server');
select pg_temp.fails($q$ insert into public.pin_requests (title, lat, lng, profile_user_id) values ('x', 1, 1, pg_temp.u(1)) $q$, 'row-level security');
select pg_temp.fails($q$ select public.review_profile_pin(pg_temp.kept('request')::uuid, true, now()) $q$, 'forbidden');

select pg_temp.act_as(pg_temp.u(7));
select pg_temp.ok(not exists (select 1 from public.pin_requests where profile_user_id is not null), 'pins.approve does not see profile requests');
select pg_temp.ok(pg_temp.touched($q$ update public.pin_requests set status = 'approved' where id = pg_temp.kept('request')::uuid $q$) = 0, 'pins.approve cannot review them');
select pg_temp.fails($q$ select public.review_profile_pin(pg_temp.kept('request')::uuid, true, now()) $q$, 'forbidden');

select pg_temp.act_as(pg_temp.u(3));
select pg_temp.keep('own_request', public.submit_profile_pin(pg_temp.u(3), 1, 1, '', '', '', '{}')::text);
select pg_temp.fails($q$ select public.review_profile_pin(pg_temp.kept('own_request')::uuid, true, (select created_at from public.pin_requests where id = pg_temp.kept('own_request')::uuid)) $q$, 'own_pin');
savepoint admin_own;
select pg_temp.act_as(pg_temp.u(4));
select pg_temp.keep('admin_request', public.submit_profile_pin(pg_temp.u(4), 1, 1, '', '', '', '{}')::text);
select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('admin_request')::uuid;
select pg_temp.ok((select status = 'approved' from public.pin_requests where id = pg_temp.kept('admin_request')::uuid), 'an admin approves their own pin');
rollback to savepoint admin_own;
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.fails($q$ select public.review_profile_pin(pg_temp.kept('request')::uuid, true, null) $q$, 'content_changed');
select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('request')::uuid;

select pg_temp.root();
select pg_temp.keep('pin', (select id::text from public.pins where profile_user_id = pg_temp.u(1)));

-- ---------------------------------------------------------------------------
-- Profile pin: visibility, content and messages
-- ---------------------------------------------------------------------------
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pins where id = pg_temp.kept('pin')::uuid), 'hidden without opt-in');
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.ok(public.profile_pin_state(pg_temp.u(1)) = '{"authorized": true, "visible": false, "hidden": false}', 'owner sees the state');
update public.profile_details set show_on_map = true where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pins where id = pg_temp.kept('pin')::uuid), 'hidden without a verified testimony');
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ insert into public.messages (pin_id, body) values (pg_temp.kept('pin')::uuid, 'hola') $q$, 'pin_unavailable');

select pg_temp.act_as(pg_temp.u(3));
select public.verify_profile(user_id, 'testimony', true, testimony_updated_at) from public.profile_details where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok((select title = 'Ana' and description = 'Testimonio nuevo' and kind = 'family' from public.pins where id = pg_temp.kept('pin')::uuid), 'everyone sees the verified pin');
select pg_temp.fails($q$ select exact_lat from public.pins $q$, 'permission denied');
select pg_temp.fails($q$ select profile_user_id from public.pins $q$, 'permission denied');
select pg_temp.act_as(pg_temp.u(2));
insert into public.messages (pin_id, body) values (pg_temp.kept('pin')::uuid, 'hola');

select pg_temp.act_as(pg_temp.u(4));
select pg_temp.fails($q$ update public.pins set title = 'x' where id = pg_temp.kept('pin')::uuid $q$, 'profile_pin_readonly');
select pg_temp.fails($q$ delete from public.pin_contacts where pin_id = pg_temp.kept('pin')::uuid $q$, 'profile_pin_readonly');
select pg_temp.fails($q$ update public.pin_contacts set user_id = pg_temp.u(2) where pin_id = pg_temp.kept('pin')::uuid $q$, 'profile_pin_readonly');
select pg_temp.fails($q$ insert into public.pins (title, lat, lng, profile_user_id) values ('x', 1, 1, pg_temp.u(2)) $q$, 'profile_pin_readonly');
insert into public.pins (title, lat, lng) values ('QA normal pin', 1, 1);
select pg_temp.ok(pg_temp.touched($q$ update public.pins set title = 'QA normal pin 2' where title = 'QA normal pin' $q$) = 1, 'normal pins are still editable');

select pg_temp.act_as(pg_temp.u(1));
update public.profiles set first_name = 'Ana María' where user_id = pg_temp.u(1);
update public.profile_details set household = 'person' where user_id = pg_temp.u(1);
select pg_temp.ok((select title = 'Ana María' and kind = 'person' from public.pins where id = pg_temp.kept('pin')::uuid), 'name and type follow the profile');
update public.profile_details set testimony = 'Tercera versión' where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pins where id = pg_temp.kept('pin')::uuid), 'editing the testimony hides the pin');
select pg_temp.act_as(pg_temp.u(2));
insert into public.messages (pin_id, body) values (pg_temp.kept('pin')::uuid, 'sigo aquí');
select pg_temp.act_as(pg_temp.u(6));
select pg_temp.fails($q$ insert into public.messages (pin_id, body) values (pg_temp.kept('pin')::uuid, 'nuevo') $q$, 'pin_unavailable');

select pg_temp.act_as(pg_temp.u(3));
select public.verify_profile(user_id, 'testimony', true, testimony_updated_at) from public.profile_details where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok((select description = 'Tercera versión' from public.pins where id = pg_temp.kept('pin')::uuid), 'revalidating shows the new text');
select pg_temp.act_as(pg_temp.u(1));
update public.profile_details set show_on_map = false where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pins where id = pg_temp.kept('pin')::uuid), 'opting out hides it');
select pg_temp.act_as(pg_temp.u(1));
update public.profile_details set show_on_map = true where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok(exists (select 1 from public.pins where id = pg_temp.kept('pin')::uuid), 'opting in again needs no new authorization');
select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_user_ban(pg_temp.u(1), now() + interval '1 day');
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pins where id = pg_temp.kept('pin')::uuid), 'a blocked account is hidden');
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set home_description = 'x' where user_id = pg_temp.u(1) $q$) = 0, 'a blocked account edits nothing');
select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_user_ban(pg_temp.u(1), null);
select pg_temp.ok((select count(*) = 1 and bool_and(visible) from public.admin_profile_pins() where user_id = pg_temp.u(1)), 'admin lists profile pins');
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ select * from public.admin_profile_pins() $q$, 'forbidden');

-- ---------------------------------------------------------------------------
-- Profile pin: moving
-- ---------------------------------------------------------------------------
select pg_temp.root();
select pg_temp.keep('lat', lat::text), pg_temp.keep('lng', lng::text) from public.pins where id = pg_temp.kept('pin')::uuid;
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('request', public.submit_profile_pin(pg_temp.u(1), pg_temp.kept('lat')::float8 + 0.0008, pg_temp.kept('lng')::float8, 'México', '', '', array['es'])::text);
select pg_temp.act_as(pg_temp.u(3));
select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('request')::uuid;
select pg_temp.root();
select pg_temp.ok(
  (select lat = pg_temp.kept('lat')::float8 and lng = pg_temp.kept('lng')::float8 and exact_lat = pg_temp.kept('lat')::float8 + 0.0008
   from public.pins where id = pg_temp.kept('pin')::uuid),
  'a short move keeps the published point'
);
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('request', public.submit_profile_pin(pg_temp.u(1), pg_temp.kept('lat')::float8 + 0.05, pg_temp.kept('lng')::float8, 'México', '', '', array['es'])::text);
select pg_temp.act_as(pg_temp.u(3));
select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('request')::uuid;
select pg_temp.root();
select pg_temp.ok(
  (select lat <> pg_temp.kept('lat')::float8
     and sqrt(power((lat - exact_lat) * 111320.0, 2) + power((lng - exact_lng) * 111320.0 * cos(radians(exact_lat)), 2)) <= 2401
   from public.pins where id = pg_temp.kept('pin')::uuid),
  'a long move publishes a new point around the new place'
);
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('request', public.submit_profile_pin(pg_temp.u(1), 0, 0, '', '', '', '{}')::text);
select pg_temp.act_as(pg_temp.u(3));
select public.review_profile_pin(id, false, created_at) from public.pin_requests where id = pg_temp.kept('request')::uuid;
select pg_temp.root();
select pg_temp.ok(
  (select exact_lat <> 0 from public.pins where id = pg_temp.kept('pin')::uuid)
  and (select status = 'rejected' from public.pin_requests where id = pg_temp.kept('request')::uuid),
  'a rejected move changes nothing'
);
select pg_temp.act_as(pg_temp.u(4));
update public.profile_details set show_on_map = false where user_id = pg_temp.u(1);
select pg_temp.ok(pg_temp.touched($q$ delete from public.pins where id = pg_temp.kept('pin')::uuid $q$) = 0, 'a hidden pin is not reached by a plain delete');
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ select public.admin_delete_profile_pin(pg_temp.kept('pin')::uuid) $q$, 'forbidden');
select pg_temp.act_as(pg_temp.u(4));
select public.admin_delete_profile_pin(pg_temp.kept('pin')::uuid);
select pg_temp.ok(not exists (select 1 from public.admin_profile_pins() where user_id = pg_temp.u(1)), 'pins.write deletes a profile pin');

-- ---------------------------------------------------------------------------
-- Profile pin: photo and spiritual skills
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(1));
update public.profile_details set show_on_map = true where user_id = pg_temp.u(1);
select pg_temp.fails($q$ select public.submit_profile_pin(pg_temp.u(1), 1, 1, '', '', '', '{}', pg_temp.u(2)::text || '/a.webp') $q$, 'invalid_photo');
select pg_temp.keep('request', public.submit_profile_pin(pg_temp.u(1), 19.4, -99.1, 'México', '', '', array['es'], pg_temp.u(1)::text || '/a.webp')::text);
select pg_temp.act_as(pg_temp.u(7));
select pg_temp.fails($q$ insert into public.pin_requests (title, lat, lng, image_path) values ('x', 1, 1, pg_temp.u(1)::text || '/a.webp') $q$, 'violates');
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.fails($q$ select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('request')::uuid $q$, 'photo_required');
select pg_temp.fails($q$ select public.review_profile_pin(id, true, created_at, 'other.webp') from public.pin_requests where id = pg_temp.kept('request')::uuid $q$, 'photo_required');
select pg_temp.ok(public.review_profile_pin(id, true, created_at, 'profile/a.webp') is null, 'a first photo replaces none')
from public.pin_requests where id = pg_temp.kept('request')::uuid;
select pg_temp.root();
select pg_temp.keep('pin', (select id::text from public.pins where profile_user_id = pg_temp.u(1)));
select pg_temp.ok((select image_path = 'profile/a.webp' from public.pins where id = pg_temp.kept('pin')::uuid), 'the pin gets the published photo');
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('request', public.submit_profile_pin(pg_temp.u(1), 19.4, -99.1, 'México', '', '', array['es'])::text);
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.ok(public.review_profile_pin(id, true, created_at) = 'profile/a.webp', 'removing the photo returns the old file')
from public.pin_requests where id = pg_temp.kept('request')::uuid;

select pg_temp.act_as(pg_temp.u(1));
select public.set_user_skills(pg_temp.u(1), 'spiritual', '{}');
select public.set_user_skills(pg_temp.u(1), 'spiritual', array[pg_temp.skill('Teaching')]);
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pin_spiritual_skills(pg_temp.kept('pin')::uuid)), 'unverified skills stay private');
select pg_temp.act_as(pg_temp.u(3));
select public.verify_profile(user_id, 'spiritual_skills', true, spiritual_skills_updated_at) from public.profile_details where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok((select string_agg(name_en, ',') = 'Teaching' from public.pin_spiritual_skills(pg_temp.kept('pin')::uuid)), 'verified skills show on the pin');
select pg_temp.act_as(pg_temp.u(1));
update public.profile_details set show_on_map = false where user_id = pg_temp.u(1);
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pin_spiritual_skills(pg_temp.kept('pin')::uuid)), 'a hidden pin tells no skills');
select pg_temp.act_as(pg_temp.u(4));
select public.admin_delete_profile_pin(pg_temp.kept('pin')::uuid);

-- ---------------------------------------------------------------------------
-- Editing a pin: the owner proposes, a reviewer decides
-- ---------------------------------------------------------------------------
select pg_temp.root();
insert into public.pins (title, description, lat, lng, country, kind) values ('QA owned pin', 'Original', 10, 10, 'México', 'person');
select pg_temp.keep('owned', (select id::text from public.pins where title = 'QA owned pin'));
insert into public.pin_contacts (pin_id, user_id) values (pg_temp.kept('owned')::uuid, pg_temp.u(1));
select pg_temp.ok((select created_by = pg_temp.u(1) from public.pins where id = pg_temp.kept('owned')::uuid), 'the first contact becomes the owner');

select pg_temp.act_as(pg_temp.u(1));
select pg_temp.ok((select count(*) = 1 and bool_and(lat = 10 and lng = 10) from public.my_pins()), 'the owner lists their pin with its exact place');
select pg_temp.fails($q$ select created_by from public.pins $q$, 'permission denied');
select pg_temp.fails($q$ select public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin', 'Original', 'México', '', '', 'person', '{}') $q$, 'no_changes');
select pg_temp.fails($q$ select public.submit_pin_edit(pg_temp.kept('owned')::uuid, ' ', 'x', 'México', '', '', 'person', '{}') $q$, 'title_required');
select pg_temp.fails($q$ select public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'x', 'x', 'México', '', '', 'person', '{}', pg_temp.u(2)::text || '/a.webp') $q$, 'invalid_photo');
select pg_temp.ok(pg_temp.touched($q$ update public.pins set title = 'directo' where id = pg_temp.kept('owned')::uuid $q$) = 0, 'the owner cannot edit the pin directly');
select pg_temp.keep('edit', public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin v2', 'Nuevo', 'México', 'Jalisco', '', 'family', array['es'])::text);
select pg_temp.ok((select title = 'QA owned pin' and description = 'Original' from public.pins where id = pg_temp.kept('owned')::uuid), 'the pin does not change until it is reviewed');
select pg_temp.keep('replaced', public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin v3', 'Nuevo', 'México', 'Jalisco', '', 'family', array['es'])::text);
select pg_temp.ok(
  pg_temp.kept('replaced') = pg_temp.kept('edit')
  and (select count(*) = 1 and bool_and(pending ->> 'title' = 'QA owned pin v3') from public.my_pins()),
  'a new proposal replaces the one waiting'
);
select pg_temp.keep('seen', (select created_at::text from public.pin_requests where id = pg_temp.kept('edit')::uuid));
select pg_temp.ok(public.pending_pin_requests(pg_temp.u(1)) = 0, 'proposals do not use the slots for new pins');

select pg_temp.act_as(pg_temp.u(2));
select pg_temp.fails($q$ select public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'Robo', 'x', 'México', '', '', 'person', '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.review_pin_edit(pg_temp.kept('edit')::uuid, true, pg_temp.kept('seen')::timestamptz) $q$, 'forbidden');
select pg_temp.ok(not exists (select 1 from public.my_pins()) and not exists (select 1 from public.pin_requests where pin_id is not null), 'others see neither the pin nor the proposal');
select pg_temp.fails($q$ insert into public.pin_requests (title, lat, lng, pin_id) values ('x', 1, 1, pg_temp.kept('owned')::uuid) $q$, 'row-level security');

select pg_temp.act_as(pg_temp.u(7));
select pg_temp.ok(exists (select 1 from public.pin_requests where pin_id = pg_temp.kept('owned')::uuid), 'a reviewer sees the proposal');
select pg_temp.ok(pg_temp.touched($q$ update public.pin_requests set status = 'approved' where id = pg_temp.kept('edit')::uuid $q$) = 0, 'a proposal is reviewed through its function only');
select pg_temp.fails($q$ select public.review_pin_edit(pg_temp.kept('edit')::uuid, true, '2000-01-01'::timestamptz) $q$, 'content_changed');
select public.review_pin_edit(pg_temp.kept('edit')::uuid, true, pg_temp.kept('seen')::timestamptz);
select pg_temp.ok(
  (select title = 'QA owned pin v3' and description = 'Nuevo' and kind = 'family' and region = 'Jalisco' and languages = array['es'] from public.pins where id = pg_temp.kept('owned')::uuid),
  'approving applies the proposal'
);
select pg_temp.fails($q$ select public.review_pin_edit(pg_temp.kept('edit')::uuid, false, pg_temp.kept('seen')::timestamptz) $q$, 'already_reviewed');

-- A rejection leaves the pin as it is; the reviewer may correct the place and type when approving.
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('edit', public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin v4', 'Otro', 'México', 'Jalisco', '', 'family', array['es'])::text);
select pg_temp.keep('seen', (select created_at::text from public.pin_requests where id = pg_temp.kept('edit')::uuid));
select pg_temp.act_as(pg_temp.u(7));
select public.review_pin_edit(pg_temp.kept('edit')::uuid, false, pg_temp.kept('seen')::timestamptz);
select pg_temp.ok((select title = 'QA owned pin v3' from public.pins where id = pg_temp.kept('owned')::uuid), 'a rejection leaves the pin as it is');
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('edit', public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin v5', 'Nuevo', 'México', 'Jalisco', '', 'family', array['es'])::text);
select pg_temp.keep('seen', (select created_at::text from public.pin_requests where id = pg_temp.kept('edit')::uuid));
select pg_temp.act_as(pg_temp.u(7));
select public.review_pin_edit(request_id => pg_temp.kept('edit')::uuid, approve => true, seen_at => pg_temp.kept('seen')::timestamptz, p_city => 'Guadalajara', p_kind => 'house_church');
select pg_temp.ok((select city = 'Guadalajara' and kind = 'house_church' from public.pins where id = pg_temp.kept('owned')::uuid), 'the reviewer corrects the place and type');

-- Photos: a new one needs its public copy; the one it replaces is reported for deletion.
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('edit', public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin v5', 'Nuevo', 'México', 'Jalisco', 'Guadalajara', 'house_church', array['es'], pg_temp.u(1)::text || '/a.webp')::text);
select pg_temp.keep('seen', (select created_at::text from public.pin_requests where id = pg_temp.kept('edit')::uuid));
select pg_temp.act_as(pg_temp.u(7));
select pg_temp.fails($q$ select public.review_pin_edit(pg_temp.kept('edit')::uuid, true, pg_temp.kept('seen')::timestamptz) $q$, 'photo_required');
select pg_temp.fails($q$ select public.review_pin_edit(request_id => pg_temp.kept('edit')::uuid, approve => true, seen_at => pg_temp.kept('seen')::timestamptz, p_photo => 'profile/x.webp') $q$, 'photo_required');
select pg_temp.keep('old_photo', coalesce(public.review_pin_edit(request_id => pg_temp.kept('edit')::uuid, approve => true, seen_at => pg_temp.kept('seen')::timestamptz, p_photo => 'public.webp'), 'none'));
select pg_temp.ok(pg_temp.kept('old_photo') = 'none' and (select image_path = 'public.webp' from public.pins where id = pg_temp.kept('owned')::uuid), 'a new photo replaces none');
select pg_temp.act_as(pg_temp.u(1));
select pg_temp.keep('edit', public.submit_pin_edit(pg_temp.kept('owned')::uuid, 'QA owned pin v5', 'Nuevo', 'México', 'Jalisco', 'Guadalajara', 'house_church', array['es'], null, true)::text);
select pg_temp.keep('seen', (select created_at::text from public.pin_requests where id = pg_temp.kept('edit')::uuid));
select pg_temp.act_as(pg_temp.u(7));
select pg_temp.keep('old_photo', coalesce(public.review_pin_edit(pg_temp.kept('edit')::uuid, true, pg_temp.kept('seen')::timestamptz), 'none'));
select pg_temp.ok(pg_temp.kept('old_photo') = 'public.webp' and (select image_path is null from public.pins where id = pg_temp.kept('owned')::uuid), 'removing the photo reports the file to delete');

select pg_temp.root();
select pg_temp.ok((select exact_lat = 10 and exact_lng = 10 from public.pins where id = pg_temp.kept('owned')::uuid), 'a proposal never moves the pin');

-- ---------------------------------------------------------------------------
-- Audit
-- ---------------------------------------------------------------------------
select pg_temp.act_as(pg_temp.u(5));
select pg_temp.ok(
  exists (select 1 from public.audit_log where entity_type = 'user')
  and not exists (select 1 from public.audit_log where entity_type in ('profile', 'profile_pin', 'profile_pin_request')),
  'users.manage reads no profile history'
);
select pg_temp.act_as(pg_temp.u(6));
select pg_temp.ok(
  exists (select 1 from public.audit_log where entity_type = 'profile')
  and not exists (select 1 from public.audit_log where entity_type not in ('profile', 'profile_pin', 'profile_pin_request')),
  'profiles.audit_read reads only profile history'
);
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.ok(not exists (select 1 from public.audit_log), 'a validator reads no audit');
select pg_temp.root();
select pg_temp.ok(
  not exists (
    select 1
    from unnest(array[
      'profile.updated', 'profile.skills_changed', 'profile.trainings_changed', 'profile.backer_added',
      'profile.backer_removed', 'profile.verified', 'profile.verification_removed',
      'profile_pin_request.created', 'profile_pin_request.updated', 'profile_pin_request.approved',
      'profile_pin_request.rejected', 'profile_pin.updated', 'profile_pin.deleted', 'role.created', 'role.deleted',
      'role.permission_added', 'role_request.created', 'role_request.approved', 'user.role_changed', 'skill.updated',
      'skill_area.updated', 'pin_edit_request.created', 'pin_edit_request.updated', 'pin_edit_request.approved',
      'pin_edit_request.rejected'
    ]) as expected (action)
    where not exists (select 1 from public.audit_log a where a.action = expected.action)
  ),
  'every kind of change is recorded'
);
select pg_temp.ok(
  not exists (select 1 from public.audit_log where entity_type = 'pin' and entity_id = pg_temp.kept('pin')),
  'profile pins are not recorded as ordinary pins'
);
select pg_temp.ok(
  exists (select 1 from public.audit_log where entity_type = 'pin' and entity_id = pg_temp.kept('owned') and action = 'pin.updated')
  and not exists (select 1 from public.audit_log where entity_type = 'pin' and (after ->> 'created_by') is not null),
  'an applied proposal is recorded, and an owner being set is not'
);

-- ---------------------------------------------------------------------------
-- Countries: the code follows the text
-- ---------------------------------------------------------------------------
select pg_temp.root();
select pg_temp.ok(
  public.country_code_for(' mexico ') = 'MX' and public.country_code_for('United States') = 'US'
  and public.country_code_for('Narnia') is null and public.country_code_for('') is null,
  'a country is matched whatever its accents or case'
);
select pg_temp.act_as(pg_temp.u(1));
update public.profile_details set home_country = 'Perú' where user_id = pg_temp.u(1);
select pg_temp.ok((select home_country_code from public.profile_details where user_id = pg_temp.u(1)) = 'PE', 'saving a country sets its code');
select pg_temp.fails($q$ update public.profile_details set home_country_code = 'MX' where user_id = pg_temp.u(1) $q$, 'permission denied');
select pg_temp.fails($q$ update public.countries set name_es = 'x' $q$, 'permission denied');
select pg_temp.act_as(null);
select pg_temp.ok((select count(*) from public.countries) > 240, 'anyone reads the countries');
select pg_temp.root();
insert into public.projects (name, country, country_code) values ('Países', 'Narnia', 'MX');
select pg_temp.ok((select country_code from public.projects where name = 'Países') is null, 'a code cannot be forged');

-- ---------------------------------------------------------------------------
-- Zones: a role held with them is worth only inside
-- ---------------------------------------------------------------------------
select pg_temp.root();
create function pg_temp.zone(name text) returns uuid language sql stable security definer
as $$ select id from public.zones where name_en = name $$;
select pg_temp.ok(
  (select count(*) from public.zones) >= 7
  and (select count(*) from public.zone_countries where zone_id = pg_temp.zone('Latin America') and country_code in ('MX', 'GT', 'CU', 'BR', 'AR')) = 5
  and not exists (select 1 from public.zone_countries where zone_id = pg_temp.zone('Latin America') and country_code in ('US', 'HT', 'ES')),
  'the base zones are there'
);

-- A zone administrator.
select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_role_zones(pg_temp.u(2), 'zone_admin', array[pg_temp.zone('Europe')]);
select pg_temp.fails($q$ select public.admin_set_role_zones(pg_temp.u(4), 'zone_admin', '{}') $q$, 'own_role');
select pg_temp.fails($q$ select public.admin_set_role_zones(pg_temp.u(2), 'admin', array[pg_temp.zone('Europe')]) $q$, 'invalid_role');
select pg_temp.fails($q$ select public.admin_set_role_zones(pg_temp.u(2), 'creator', array[pg_temp.zone('Europe')]) $q$, 'role_not_scopable');
select pg_temp.fails($q$ select public.admin_save_role('zone_admin', 'a', 'a', false, array['pins.approve', 'users.manage']) $q$, 'role_zoned');
select pg_temp.fails($q$ select public.admin_set_role_requires_zone('creator', true) $q$, 'role_not_scopable');
select pg_temp.fails($q$ select public.admin_delete_zone(pg_temp.zone('Europe')) $q$, 'zone_in_use');
select pg_temp.fails($q$ select public.admin_save_zone(null, 'x', 'x', true, array['XX']) $q$, 'invalid_country');
select pg_temp.fails($q$ delete from public.user_role_zones $q$, 'permission denied');

select pg_temp.act_as(pg_temp.u(2));
select pg_temp.ok(
  public.has_permission_in('pins.approve', 'ES') and not public.has_permission_in('pins.approve', 'MX')
  and not public.has_permission_in('pins.approve', null) and not public.has_permission('pins.approve')
  and not public.has_permission_in('users.manage', 'ES'),
  'a zone admin is one only inside the zone'
);
select pg_temp.ok(not (public.my_permissions() -> 'permissions') ? 'pins.approve', 'a zoned permission is not offered everywhere');
select pg_temp.ok((select count(*) from public.user_role_zones) = 1, 'one reads their own zones');
select pg_temp.fails($q$ select public.admin_set_role_zones(pg_temp.u(5), 'zone_admin', '{}') $q$, 'forbidden');

select pg_temp.act_as(pg_temp.u(5));
select pg_temp.ok((select count(*) from public.user_role_zones) = 0, 'users.manage reads no zones of others');
select pg_temp.fails($q$ select public.admin_save_zone(null, 'x', 'x', true, '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.admin_delete_zone(pg_temp.zone('Asia')) $q$, 'forbidden');
select pg_temp.fails($q$ select public.admin_set_role_requires_zone('validator', true) $q$, 'forbidden');

-- Changing or switching off a zone changes the reach at once.
select pg_temp.act_as(pg_temp.u(4));
select public.admin_save_zone(pg_temp.zone('Europe'), 'Europa', 'Europe', true, array['FR']);
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.ok(public.has_permission_in('pins.approve', 'FR') and not public.has_permission_in('pins.approve', 'ES'), 'the countries of a zone are its reach');
select pg_temp.act_as(pg_temp.u(4));
select public.admin_save_zone(pg_temp.zone('Europe'), 'Europa', 'Europe', false, array['FR']);
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.ok(
  not public.has_permission_in('pins.approve', 'FR') and not public.has_permission('pins.approve'),
  'an inactive zone grants nothing, and never everything'
);

-- Without zones the zone role is worth nothing, and the requirement cannot be lifted over that.
select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_role_zones(pg_temp.u(2), 'zone_admin', '{}');
select pg_temp.fails($q$ select public.admin_set_role_requires_zone('zone_admin', false) $q$, 'role_has_unzoned_holders');
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.ok(
  not public.has_permission('pins.approve') and not public.has_permission_in('pins.approve', 'FR'),
  'a role that requires zones grants nothing without them'
);

-- A validator of a zone; without zones, everywhere as before.
select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_role_zones(pg_temp.u(2), 'validator', array[pg_temp.zone('Latin America')]);
select pg_temp.act_as(pg_temp.u(2));
select pg_temp.ok(
  public.has_permission_in('profiles.verify', 'PE') and not public.has_permission_in('profiles.verify', 'FR')
  and not public.has_permission('profiles.verify'),
  'a validator of a zone verifies only there'
);
select pg_temp.act_as(pg_temp.u(3));
select pg_temp.ok(
  public.has_permission('profiles.verify') and public.has_permission_in('profiles.verify', null),
  'a role held without zones stays global'
);

-- Taking the role away takes its zones.
select pg_temp.act_as(pg_temp.u(4));
select public.admin_set_user_role(pg_temp.u(2), '{}'::text[]);
select pg_temp.root();
select pg_temp.ok(not exists (select 1 from public.user_role_zones where user_id = pg_temp.u(2)), 'a removed role loses its zones');
select pg_temp.act_as(pg_temp.u(4));
select public.admin_delete_zone(public.admin_save_zone(null, 'QA zona', 'QA zone', true, array['PT']));
select pg_temp.root();
select pg_temp.ok(
  not exists (
    select 1 from unnest(array['zone.created', 'zone.updated', 'zone.countries_changed', 'zone.deleted', 'user.role_zones_changed']) as e (action)
    where not exists (select 1 from public.audit_log a where a.action = e.action)
  ),
  'zones and their assignments are recorded'
);

-- ---------------------------------------------------------------------------
-- Zones at work: 9 zone admin of Mexico, 10 of Spain, 11 and 12 people
-- ---------------------------------------------------------------------------
select pg_temp.root();
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated',
       'qa-access-' || n || '@example.invalid', jsonb_build_object('first_name', 'QA' || n)
from generate_series(9, 12) as n;
update public.profile_details set home_country = 'México', testimony = 'Mi historia' where user_id = pg_temp.u(11);
update public.profile_details set home_country = 'España' where user_id = pg_temp.u(12);

select pg_temp.act_as(pg_temp.u(4));
select pg_temp.keep('mx', public.admin_save_zone(null, 'QA México', 'QA Mexico', true, array['MX'])::text);
select pg_temp.keep('es', public.admin_save_zone(null, 'QA España', 'QA Spain', true, array['ES'])::text);
select public.admin_set_role_zones(pg_temp.u(9), 'zone_admin', array[pg_temp.kept('mx')::uuid]);
select public.admin_set_role_zones(pg_temp.u(10), 'zone_admin', array[pg_temp.kept('es')::uuid]);

select pg_temp.root();
insert into public.pins (title, lat, lng, country) values ('QA MX', 19.4, -99.1, 'México'), ('QA ES', 40.4, -3.7, 'España'), ('QA sin país', 0, 0, '');
insert into public.projects (name, country) values ('QA proyecto MX', 'México'), ('QA proyecto ES', 'España');
create function pg_temp.pin(name text) returns uuid language sql stable security definer
as $$ select id from public.pins where title = name $$;

-- Pins.
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(pg_temp.touched($q$ update public.pins set description = 'x' where title = 'QA MX' $q$) = 1, 'a zone admin edits the pins of the zone');
select pg_temp.ok(pg_temp.touched($q$ update public.pins set description = 'x' where title in ('QA ES', 'QA sin país') $q$) = 0, 'and no others, nor those without a country');
select pg_temp.fails($q$ update public.pins set country = 'España' where title = 'QA MX' $q$, 'row-level security');
select pg_temp.fails($q$ insert into public.pins (title, lat, lng, country) values ('QA no', 40, -3, 'España') $q$, 'row-level security');
select pg_temp.ok(
  exists (select 1 from public.admin_pin_locations() l where l.pin_id = pg_temp.pin('QA MX'))
  and not exists (select 1 from public.admin_pin_locations() l where l.pin_id in (pg_temp.pin('QA ES'), pg_temp.pin('QA sin país'))),
  'exact places only of the zone'
);
select pg_temp.fails($q$ insert into public.pin_contacts (pin_id, user_id) values (pg_temp.pin('QA ES'), pg_temp.u(11)) $q$, 'row-level security');

-- A change that moves a pin between zones: both see it, neither alone approves it.
select pg_temp.root();
with r as (
  insert into public.pin_requests (requested_by, pin_id, title, lat, lng, country)
  values (pg_temp.u(11), pg_temp.pin('QA MX'), 'QA MX', 19.4, -99.1, 'España')
  returning id, created_at
)
select pg_temp.keep('move', id::text), pg_temp.keep('move_at', created_at::text) from r;
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(exists (select 1 from public.pin_requests where id = pg_temp.kept('move')::uuid), 'the origin sees a move');
select pg_temp.fails($q$ select public.review_pin_edit(pg_temp.kept('move')::uuid, true, pg_temp.kept('move_at')::timestamptz) $q$, 'outside_zone');
select pg_temp.act_as(pg_temp.u(10));
select pg_temp.ok(exists (select 1 from public.pin_requests where id = pg_temp.kept('move')::uuid), 'the destination sees a move');
select pg_temp.fails($q$ select public.review_pin_edit(pg_temp.kept('move')::uuid, true, pg_temp.kept('move_at')::timestamptz) $q$, 'outside_zone');
select public.review_pin_edit(pg_temp.kept('move')::uuid, false, pg_temp.kept('move_at')::timestamptz);

-- A new pin request: only its country's zone.
select pg_temp.root();
with r as (
  insert into public.pin_requests (requested_by, title, lat, lng, country) values (pg_temp.u(11), 'QA nueva', 19, -99, 'México') returning id
)
select pg_temp.keep('new', id::text) from r;
select pg_temp.act_as(pg_temp.u(10));
select pg_temp.ok(not exists (select 1 from public.pin_requests where id = pg_temp.kept('new')::uuid), 'another zone sees no request');
select pg_temp.ok(pg_temp.touched($q$ update public.pin_requests set status = 'rejected' where id = pg_temp.kept('new')::uuid $q$) = 0, 'nor reviews it');
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(pg_temp.touched($q$ update public.pin_requests set status = 'rejected' where id = pg_temp.kept('new')::uuid $q$) = 1, 'its zone reviews it');

-- Profiles: the home country decides while there is no pin.
select pg_temp.ok(
  exists (select 1 from public.profile_details where user_id = pg_temp.u(11))
  and not exists (select 1 from public.profile_details where user_id = pg_temp.u(12)),
  'a zone admin reads the sheets of the zone'
);
select pg_temp.fails($q$ update public.profile_details set home_country = 'España' where user_id = pg_temp.u(11) $q$, 'outside_zone');
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set home_description = 'x' where user_id = pg_temp.u(11) $q$) = 1, 'and edits them');
select public.verify_profile(pg_temp.u(11), 'testimony', true, (select testimony_updated_at from public.profile_details where user_id = pg_temp.u(11)));
select pg_temp.fails($q$ select public.verify_profile(pg_temp.u(12), 'testimony', true, null) $q$, 'forbidden');
select pg_temp.ok(
  exists (select 1 from public.admin_user_directory() d where d.user_id = pg_temp.u(11) and d.email is null)
  and not exists (select 1 from public.admin_user_directory() d where d.user_id = pg_temp.u(12)),
  'the directory holds who has to do with the zone'
);

-- A first profile pin is authorized where it will be; meanwhile its reviewer reads the sheet.
select pg_temp.act_as(pg_temp.u(11));
select pg_temp.keep('first', public.submit_profile_pin(pg_temp.u(11), 40.4, -3.7, 'España', 'Madrid', '', array['es'])::text);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(not exists (select 1 from public.pin_requests where id = pg_temp.kept('first')::uuid), 'the home zone does not see a first pin elsewhere');
select pg_temp.act_as(pg_temp.u(10));
select pg_temp.ok(exists (select 1 from public.profile_details where user_id = pg_temp.u(11)), 'the reviewer reads the sheet while it waits');
select pg_temp.ok(pg_temp.touched($q$ update public.profile_details set home_description = 'y' where user_id = pg_temp.u(11) $q$) = 0, 'without editing it');
select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('first')::uuid;
select pg_temp.ok(exists (select 1 from public.profile_details where user_id = pg_temp.u(11)), 'the pin now decides the zone');
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(not exists (select 1 from public.profile_details where user_id = pg_temp.u(11)), 'and the home zone no longer reads it');

-- Whom a waiting request is for is named, though their sheet is elsewhere.
select pg_temp.root();
with r as (
  insert into public.pin_requests (requested_by, profile_user_id, title, lat, lng, country)
  values (pg_temp.u(4), pg_temp.u(12), 'QA para otro', 19, -99, 'México')
  returning id
)
select pg_temp.keep('for_other', id::text) from r;
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(exists (select 1 from public.admin_user_directory() d where d.user_id = pg_temp.u(12)), 'the directory names whom a request is for');
select pg_temp.root();
delete from public.pin_requests where id = pg_temp.kept('for_other')::uuid;

-- Why a profile is theirs to verify: here, the pin just authorized in Spain.
select pg_temp.act_as(pg_temp.u(10));
select pg_temp.ok(
  (select r.by_pin and r.country_code = 'ES' from public.profile_zone_reasons(array[pg_temp.u(11)]) r),
  'the zone verifier is told the pin decides'
);
select pg_temp.ok(
  (select not r.by_pin and r.country_code = 'ES' from public.profile_zone_reasons(array[pg_temp.u(12)]) r),
  'and without a pin, the home country'
);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(not exists (select 1 from public.profile_zone_reasons(array[pg_temp.u(11), pg_temp.u(12)])), 'nothing about other zones');

-- Moving a profile pin takes both.
select pg_temp.act_as(pg_temp.u(11));
select pg_temp.keep('second', public.submit_profile_pin(pg_temp.u(11), 19.4, -99.1, 'México', 'CDMX', '', array['es'])::text);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(
  exists (select 1 from public.profile_details where user_id = pg_temp.u(11))
  and exists (select 1 from public.admin_profile_pins() p where p.user_id = pg_temp.u(11)),
  'the destination of a move reads the sheet and the pin while it waits'
);
select pg_temp.fails($q$ select public.review_profile_pin(id, true, created_at) from public.pin_requests where id = pg_temp.kept('second')::uuid $q$, 'outside_zone');
select public.review_profile_pin(id, false, created_at) from public.pin_requests where id = pg_temp.kept('second')::uuid;
select pg_temp.ok(not exists (select 1 from public.profile_details where user_id = pg_temp.u(11)), 'reviewed, the access ends');
select pg_temp.root();
select pg_temp.keep('their_pin', id::text) from public.pins where profile_user_id = pg_temp.u(11);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.fails($q$ select public.admin_delete_profile_pin(pg_temp.kept('their_pin')::uuid) $q$, 'forbidden');

-- Projects.
select pg_temp.ok(pg_temp.touched($q$ update public.projects set status = status where name = 'QA proyecto MX' $q$) = 1, 'a zone admin edits the projects of the zone');
select pg_temp.ok(pg_temp.touched($q$ update public.projects set status = status where name = 'QA proyecto ES' $q$) = 0, 'and no others');
select pg_temp.fails($q$ update public.projects set country = 'España' where name = 'QA proyecto MX' $q$, 'row-level security');
select pg_temp.ok(pg_temp.touched($q$ delete from public.projects where name = 'QA proyecto ES' $q$) = 0, 'nor deletes them');
select pg_temp.ok(pg_temp.touched($q$ delete from public.projects where name = 'QA proyecto MX' $q$) = 1, 'and deletes those of the zone');

-- What the app reads to offer zones.
select pg_temp.ok(
  public.my_permissions() -> 'zones' -> 'pins.write' = '["MX"]'::jsonb
  and not public.my_permissions() -> 'permissions' ? 'pins.write',
  'zoned permissions come apart, with their countries'
);
select pg_temp.ok(cardinality(array(select public.profiles_i_verify(array[pg_temp.u(11), pg_temp.u(12)]))) = 0, 'nobody of another zone to verify');
select pg_temp.act_as(pg_temp.u(10));
select pg_temp.ok(cardinality(array(select public.profiles_i_verify(array[pg_temp.u(11), pg_temp.u(12)]))) = 2, 'the profiles of the zone to verify');
select pg_temp.root();
with r as (
  insert into public.pin_requests (requested_by, title, lat, lng, country) values (pg_temp.u(11), 'QA en cola', 19, -99, 'México') returning id
)
select pg_temp.keep('queued', id::text) from r;
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(
  (select public.in_my_review_reach(q) from public.pin_requests q where q.id = pg_temp.kept('queued')::uuid),
  'a request of the zone waits in its queue'
);
select pg_temp.act_as(pg_temp.u(11));
select pg_temp.ok(
  (select not public.in_my_review_reach(q) from public.pin_requests q where q.id = pg_temp.kept('queued')::uuid),
  'ones own request is read, not queued'
);
select pg_temp.act_as(null);
select pg_temp.ok(
  (select count(country_code) from public.pins) > 0 and (select count(country_code) from public.projects) > 0,
  'the country code is public'
);
select pg_temp.fails($q$ select public.profiles_i_verify('{}') $q$, 'permission denied');

-- A zone switched off.
select pg_temp.act_as(pg_temp.u(4));
select public.admin_save_zone(pg_temp.kept('mx')::uuid, 'QA México', 'QA Mexico', false, array['MX']);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(pg_temp.touched($q$ update public.pins set description = 'z' where title = 'QA MX' $q$) = 0, 'a zone switched off opens nothing');
select pg_temp.fails($q$ select * from public.admin_pin_locations() $q$, 'forbidden');
select pg_temp.ok(public.my_permissions() -> 'zones' = '{}'::jsonb, 'nor is announced');
select pg_temp.root();

-- ---------------------------------------------------------------------------
-- Project skills
-- ---------------------------------------------------------------------------
-- Accounts: 4 admin, 9 zone admin of Mexico, 11 and 12 plain subscribers.
-- Earlier sections leave catalog entries switched off.
update public.skill_areas set active = true where name_en = 'Construction';
update public.skills set active = true where name_en in ('Carpentry', 'Plumbing', 'Teaching');
insert into public.user_roles (user_id, role) values (pg_temp.u(12), 'creator') on conflict do nothing;
insert into public.projects (name, country, created_by) values ('QA skills MX', 'México', pg_temp.u(12)), ('QA skills ES', 'España', null);
update public.projects set created_at = now() - interval '1 hour' where name like 'QA skills %';
select pg_temp.keep('skills_mx', id::text) from public.projects where name = 'QA skills MX';
select pg_temp.keep('skills_es', id::text) from public.projects where name = 'QA skills ES';
select pg_temp.ok((select not accepts_applications from public.projects where name = 'QA skills MX'), 'applications start off');
select public.admin_save_zone(pg_temp.kept('mx')::uuid, 'QA México', 'QA Mexico', true, array['MX']) from (select pg_temp.act_as(pg_temp.u(4))) as a;

select pg_temp.act_as(pg_temp.u(12));
select public.set_project_skills(pg_temp.kept('skills_mx')::uuid, array[pg_temp.skill('Carpentry'), pg_temp.skill('Teaching')]);
select pg_temp.ok((select count(*) from public.project_skills where project_id = pg_temp.kept('skills_mx')::uuid) = 2, 'the creator sets both kinds of skill');
select pg_temp.fails($q$ select public.set_project_skills(pg_temp.kept('skills_es')::uuid, '{}') $q$, 'forbidden');
select pg_temp.fails($q$ select public.set_project_skills(pg_temp.kept('skills_mx')::uuid, array[gen_random_uuid()]) $q$, 'invalid_skill');
select pg_temp.fails($q$ insert into public.project_skills values (pg_temp.kept('skills_mx')::uuid, pg_temp.skill('Preaching')) $q$, 'permission denied');

select pg_temp.act_as(pg_temp.u(11));
select pg_temp.ok((select count(*) from public.project_skills where project_id = pg_temp.kept('skills_mx')::uuid) = 2, 'any member reads them');
select pg_temp.fails($q$ select public.set_project_skills(pg_temp.kept('skills_mx')::uuid, '{}') $q$, 'forbidden');
select pg_temp.act_as(null);
select pg_temp.fails($q$ select * from public.project_skills $q$, 'permission denied');

select pg_temp.act_as(pg_temp.u(9));
select public.set_project_skills(pg_temp.kept('skills_mx')::uuid, array[pg_temp.skill('Carpentry')]);
select pg_temp.fails($q$ select public.set_project_skills(pg_temp.kept('skills_es')::uuid, '{}') $q$, 'forbidden');

-- An inactive skill stays, but is not added; one in use is not deleted.
select pg_temp.root();
update public.skills set active = false where name_en in ('Carpentry', 'Plumbing');
select pg_temp.act_as(pg_temp.u(12));
select public.set_project_skills(pg_temp.kept('skills_mx')::uuid, array[pg_temp.skill('Carpentry')]);
select pg_temp.fails($q$ select public.set_project_skills(pg_temp.kept('skills_mx')::uuid, array[pg_temp.skill('Plumbing')]) $q$, 'invalid_skill');
select pg_temp.root();
select pg_temp.fails($q$ delete from public.skills where name_en = 'Carpentry' $q$, 'foreign key');
select pg_temp.ok(
  (select count(*) from public.audit_log where action = 'project.skills_changed' and entity_id = pg_temp.kept('skills_mx')) = 2,
  'each change of skills is recorded once'
);

-- ---------------------------------------------------------------------------
-- Project applications: 13 owner, 14 and 15 apply, 4 admin, 9 zone admin of Mexico, 10 of Spain
-- ---------------------------------------------------------------------------
select pg_temp.root();
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', pg_temp.u(n), 'authenticated', 'authenticated',
       'qa-access-' || n || '@example.invalid', jsonb_build_object('first_name', 'QA' || n)
from generate_series(13, 15) as n;
insert into public.user_roles (user_id, role) values (pg_temp.u(13), 'creator');
-- Outside Mexico: its zone admin has no other way into these sheets.
update public.profile_details set home_country = 'España', testimony = 'Mi historia' where user_id in (pg_temp.u(14), pg_temp.u(15));
insert into public.profile_backers (user_id, kind, name, phone) values (pg_temp.u(14), 'person', 'QA respaldo', '555');
insert into public.projects (name, country, created_by) values ('QA postular', 'México', pg_temp.u(13));
-- Applying takes both verifications.
insert into public.profile_verifications (user_id, subject)
select pg_temp.u(n), s from unnest(array[4, 13, 14, 15]) as n, unnest(array['testimony', 'spiritual_skills']) as s
on conflict (user_id, subject) where invalidated_at is null do nothing;
select pg_temp.keep('apply_to', id::text) from public.projects where name = 'QA postular';

create function pg_temp.apply(consent boolean default true, message text default 'Quiero ayudar') returns uuid language sql
as $$ select public.apply_to_project(pg_temp.kept('apply_to')::uuid, message, '555 1', 'qa@example.invalid', consent) $$;
create function pg_temp.review(k text, approve boolean, note text, expected text) returns void language sql
as $$ select public.review_application(pg_temp.kept(k)::uuid, approve, note, expected) $$;
create function pg_temp.start(k text) returns void language sql
as $$ select public.start_application_review(pg_temp.kept(k)::uuid) $$;
create function pg_temp.sheet(uid uuid) returns boolean language sql
as $$ select exists (select 1 from public.profile_details where user_id = uid) $$;
create function pg_temp.write_to(uid uuid) returns void language sql
as $$ insert into public.messages (project_id, recipient_id, body) values (pg_temp.kept('apply_to')::uuid, uid, 'QA hola') $$;

select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'not_accepting');
select pg_temp.root();
update public.projects set accepts_applications = true where name = 'QA postular';
select pg_temp.act_as(null);
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.project_applications $q$, 'permission denied');
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'own_project');
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.root();
update public.profile_verifications set invalidated_at = clock_timestamp() where user_id = pg_temp.u(14) and subject = 'testimony';
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'not_verified');
select pg_temp.fails($q$ select public.has_full_verification(pg_temp.u(15)) $q$, 'permission denied');
select pg_temp.root();
insert into public.profile_verifications (user_id, subject) values (pg_temp.u(14), 'testimony');
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select pg_temp.apply(false) $q$, 'consent_required');
select pg_temp.fails($q$ select pg_temp.apply(true, '  ') $q$, 'invalid_message');
select pg_temp.keep('first_application', pg_temp.apply()::text);
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'already_applied');
select pg_temp.fails($q$ insert into public.project_applications (project_id, user_id, message) values (pg_temp.kept('apply_to')::uuid, pg_temp.u(14), 'x') $q$, 'permission denied');
select pg_temp.ok(
  (select count(*) from public.project_applications) = 1 and (select count(*) from public.project_application_contacts) = 1
  and not exists (select 1 from public.project_application_events),
  'applicants read their application and contact, not its history'
);
select pg_temp.fails($q$ select pg_temp.review('first_application', true, '', 'pending') $q$, 'forbidden');

select pg_temp.act_as(pg_temp.u(15));
select pg_temp.ok(
  not exists (select 1 from public.project_applications) and not exists (select 1 from public.project_application_contacts)
  and not exists (select 1 from public.project_application_events) and not pg_temp.sheet(pg_temp.u(14)),
  'others see nothing of it'
);
select pg_temp.fails($q$ select pg_temp.review('first_application', true, '', 'pending') $q$, 'forbidden');
select pg_temp.fails($q$ select public.withdraw_application(pg_temp.kept('first_application')::uuid) $q$, 'not_found');
select pg_temp.act_as(pg_temp.u(10));
select pg_temp.ok(not exists (select 1 from public.project_applications), 'nor the admin of another zone');
select pg_temp.fails($q$ select pg_temp.write_to(pg_temp.u(14)) $q$, 'row-level security');

select pg_temp.act_as(pg_temp.u(13));
select pg_temp.ok(
  pg_temp.sheet(pg_temp.u(14))
  and exists (select 1 from public.profile_backers where user_id = pg_temp.u(14))
  and exists (select 1 from public.profiles where user_id = pg_temp.u(14))
  and exists (select 1 from public.project_application_contacts)
  and (select count(*) from public.project_application_events) = 1
  and (select public.in_my_application_reach(a) from public.project_applications a),
  'the creator reads the application, its history and the sheet'
);
select pg_temp.ok(not public.can_edit_profile(pg_temp.u(14)) and not public.can_read_profile_by_role(pg_temp.u(14)), 'without editing it');
select pg_temp.fails($q$ select public.profile_pin_state(pg_temp.u(14)) $q$, 'forbidden');
select pg_temp.ok(not exists (select 1 from public.pin_requests where profile_user_id = pg_temp.u(14)) and not pg_temp.sheet(pg_temp.u(15)), 'nor their pin, nor other sheets');
select pg_temp.fails($q$ update public.project_applications set status = 'approved' $q$, 'permission denied');
select pg_temp.fails($q$ delete from public.project_application_events $q$, 'permission denied');

select pg_temp.act_as(pg_temp.u(9));
select pg_temp.ok(pg_temp.sheet(pg_temp.u(14)), 'so does the admin of the project zone');
select pg_temp.write_to(pg_temp.u(14));
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.write_to(pg_temp.u(9));
select pg_temp.fails($q$ select pg_temp.write_to(pg_temp.u(15)) $q$, 'row-level security');

-- A project's contact: verified profiles and whoever edits it. The columns are off limits.
select pg_temp.root();
update public.projects set phone = '555 9', mail = 'qa@example.invalid' where name = 'QA postular';
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select phone from public.projects $q$, 'permission denied');
select pg_temp.ok(public.project_contact(pg_temp.kept('apply_to')::uuid) ->> 'phone' = '555 9', 'verified profiles read the contact');
select pg_temp.root();
update public.profile_verifications set invalidated_at = clock_timestamp() where user_id = pg_temp.u(14) and subject = 'testimony';
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.ok(public.project_contact(pg_temp.kept('apply_to')::uuid) = '{"hidden": true}', 'one verification is not enough');
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.ok(public.project_contact(pg_temp.kept('apply_to')::uuid) ->> 'mail' = 'qa@example.invalid', 'its creator always reads it');
select pg_temp.act_as(null);
select pg_temp.fails($q$ select public.project_contact(pg_temp.kept('apply_to')::uuid) $q$, 'permission denied');
select pg_temp.root();
insert into public.profile_verifications (user_id, subject) values (pg_temp.u(14), 'testimony');

-- Decisions.
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.fails($q$ select pg_temp.review('first_application', false, ' ', 'pending') $q$, 'note_required');
select pg_temp.fails($q$ select pg_temp.review('first_application', true, '', 'rejected') $q$, 'stale');
select pg_temp.review('first_application', false, 'Sin cupo', 'pending');
select pg_temp.ok(
  not pg_temp.sheet(pg_temp.u(14)) and not exists (select 1 from public.project_application_contacts)
  and (select applicant_name = 'QA14' from public.project_applications)
  and (select count(*) from public.project_application_events) = 2,
  'rejected: the summary and history stay, the sheet and contact close'
);
select pg_temp.fails($q$ select pg_temp.review('first_application', false, 'otra vez', 'rejected') $q$, 'already_reviewed');
select pg_temp.review('first_application', true, '', 'rejected');
select pg_temp.ok(pg_temp.sheet(pg_temp.u(14)), 'reverting gives the access back');
select pg_temp.review('first_application', false, 'Sin cupo', 'approved');

select pg_temp.act_as(pg_temp.u(14));
select pg_temp.ok(
  (select a.decision_note = 'Sin cupo' and a.decision_seen_at is null from public.project_applications a),
  'the applicant reads why, as news'
);
select public.mark_applications_seen();
select pg_temp.ok((select a.decision_seen_at is not null from public.project_applications a), 'and marks it seen');
select pg_temp.keep('second_application', pg_temp.apply()::text);
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.fails($q$ select pg_temp.review('first_application', true, '', 'rejected') $q$, 'already_applied');
-- A closed project takes no more, and what waits is still reviewed.
select pg_temp.root();
update public.projects set status = 'closed' where name = 'QA postular';
select pg_temp.act_as(pg_temp.u(15));
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'not_accepting');
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.review('second_application', true, 'Bienvenido', 'pending');
select pg_temp.root();
update public.projects set status = 'open' where name = 'QA postular';

select pg_temp.act_as(pg_temp.u(14));
select public.withdraw_application(pg_temp.kept('second_application')::uuid);
select pg_temp.fails($q$ select public.withdraw_application(pg_temp.kept('second_application')::uuid) $q$, 'not_active');
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.ok(not pg_temp.sheet(pg_temp.u(14)) and not exists (select 1 from public.project_application_contacts), 'withdrawing closes the sheet and contact');
select pg_temp.fails($q$ select pg_temp.review('second_application', false, 'no', 'withdrawn') $q$, 'already_reviewed');

-- A reviewer who never exchanged messages cannot start once it is closed.
select pg_temp.act_as(pg_temp.u(15));
select pg_temp.keep('third_application', pg_temp.apply()::text);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.review('third_application', false, 'No', 'pending');
select pg_temp.fails($q$ select pg_temp.write_to(pg_temp.u(15)) $q$, 'row-level security');
select pg_temp.write_to(pg_temp.u(14));

-- Taking one into review: only from pending, and it stays active.
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.keep('reviewing_application', pg_temp.apply()::text);
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.start('reviewing_application');
select pg_temp.fails($q$ select pg_temp.start('reviewing_application') $q$, 'stale');
select pg_temp.ok(pg_temp.sheet(pg_temp.u(14)), 'the sheet stays open while in review');
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'already_applied');
select pg_temp.fails($q$ select pg_temp.start('reviewing_application') $q$, 'forbidden');
select pg_temp.act_as(pg_temp.u(9));
select pg_temp.review('reviewing_application', false, 'No', 'in_review');

-- Nobody reviews their own, whatever they may edit.
select pg_temp.act_as(pg_temp.u(4));
select pg_temp.keep('own_application', pg_temp.apply()::text);
select pg_temp.fails($q$ select pg_temp.review('own_application', true, '', 'pending') $q$, 'forbidden');
select pg_temp.ok(
  (select count(distinct action) from public.audit_log where entity_type = 'project_application') = 5,
  'account managers read the trail'
);
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.ok(not exists (select 1 from public.audit_log where entity_type = 'project_application'), 'reviewers do not');

-- A blocked account.
select pg_temp.root();
update auth.users set banned_until = now() + interval '1 day' where id in (pg_temp.u(13), pg_temp.u(15));
select pg_temp.act_as(pg_temp.u(13));
select pg_temp.ok(not exists (select 1 from public.project_applications) and not pg_temp.sheet(pg_temp.u(4)), 'a blocked reviewer loses access');
select pg_temp.act_as(pg_temp.u(15));
select pg_temp.fails($q$ select pg_temp.apply() $q$, 'forbidden');
select pg_temp.root();

-- ---------------------------------------------------------------------------
-- Home page
-- ---------------------------------------------------------------------------
select pg_temp.root();
select pg_temp.act_as(pg_temp.u(4));
insert into public.home_videos (title, youtube_id, active) values ('QA', 'aaaaaaaaaaa', true);
select pg_temp.ok((select count(*) from public.home_videos where active) = 1, 'only one video is on show');
select pg_temp.fails($q$ select public.set_home_projects(array(select gen_random_uuid() from generate_series(1, 7))) $q$, 'too_many');
select public.set_home_projects('{}'::uuid[]);
select pg_temp.act_as(null);
select pg_temp.ok((select count(*) from public.home_videos) = 1, 'visitors see only the video on show');
select pg_temp.fails($q$ insert into public.home_videos (title, youtube_id) values ('x', 'bbbbbbbbbbb') $q$, 'permission denied');
select pg_temp.fails($q$ select public.set_home_projects('{}'::uuid[]) $q$, 'permission denied');
select pg_temp.act_as(pg_temp.u(5));
select pg_temp.fails($q$ insert into public.home_videos (title, youtube_id) values ('x', 'bbbbbbbbbbb') $q$, 'row-level security');
select pg_temp.fails($q$ select public.set_home_projects('{}'::uuid[]) $q$, 'forbidden');
select pg_temp.fails($q$ insert into public.home_sister_sites (name, url) values ('x', 'https://x.org') $q$, 'row-level security');
select pg_temp.act_as(pg_temp.u(4));
insert into public.home_videos (title, title_en, description_en, youtube_id) values ('QA', 'QA en', 'QA en', 'ccccccccccc');
insert into public.home_sister_sites (name, url, active) values ('QA oculto', 'https://qa.example.invalid', false);
select pg_temp.fails($q$ insert into public.home_sister_sites (name, url) values ('x', 'http://x.org') $q$, 'check constraint');
select pg_temp.fails($q$ update public.home_videos set button = 'otro' $q$, 'check constraint');
update public.home_videos set button = 'map' where youtube_id = 'ccccccccccc';
select public.order_home_sister_sites(array(select id from public.home_sister_sites order by name));
select pg_temp.ok((select position = 1 from public.home_sister_sites where name = 'QA oculto'), 'sister sites take the given order');
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.home_sister_sites where not active), 'visitors see only the active sister sites');
select pg_temp.fails($q$ select public.order_home_sister_sites('{}'::uuid[]) $q$, 'permission denied');
select pg_temp.root();

-- ---------------------------------------------------------------------------
-- Deleting an account takes its data with it
-- ---------------------------------------------------------------------------
delete from auth.users where id in (pg_temp.u(1), pg_temp.u(3));
select pg_temp.ok(
  not exists (select 1 from public.profile_details where user_id = pg_temp.u(1))
  and not exists (select 1 from public.user_skills where user_id = pg_temp.u(1))
  and not exists (select 1 from public.pin_requests where profile_user_id = pg_temp.u(1)),
  'account deletion cascades'
);

-- Hidden pins: `pins.hide` decides; they leave the map and open no conversation.
select pg_temp.root();
insert into public.pins (title, lat, lng, country) values ('QA oculto', 21, -89.6, 'México');
select pg_temp.keep('hide_pin', id::text) from public.pins where title = 'QA oculto';
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select public.set_pin_hidden(pg_temp.kept('hide_pin')::uuid, true, 'x') $q$, 'forbidden');
select pg_temp.act_as(pg_temp.u(4));
select pg_temp.fails($q$ select public.set_pin_hidden(pg_temp.kept('hide_pin')::uuid, true, ' ') $q$, 'invalid_reason');
select public.set_pin_hidden(pg_temp.kept('hide_pin')::uuid, true, 'Duplicado');
select pg_temp.ok(
  exists (select 1 from public.pins where title = 'QA oculto') and (select reason = 'Duplicado' from public.pin_hidden where pin_id = pg_temp.kept('hide_pin')::uuid),
  'whoever manages it still reads it, with the reason'
);
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.ok(not exists (select 1 from public.pins where title = 'QA oculto') and not exists (select 1 from public.pin_hidden), 'members lose it');
select pg_temp.fails($q$ insert into public.pin_hidden (pin_id, reason) values (pg_temp.kept('hide_pin')::uuid, 'x') $q$, 'permission denied');
select pg_temp.act_as(null);
select pg_temp.ok(not exists (select 1 from public.pins where title = 'QA oculto') and not exists (select 1 from public.pin_hidden), 'visitors lose it');
select pg_temp.act_as(pg_temp.u(4));
select public.set_pin_hidden(pg_temp.kept('hide_pin')::uuid, false);
select pg_temp.act_as(null);
select pg_temp.ok(exists (select 1 from public.pins where title = 'QA oculto'), 'shown again');
select pg_temp.root();
select pg_temp.ok((select count(*) from public.audit_log where entity_id = pg_temp.kept('hide_pin') and action in ('pin.hidden', 'pin.unhidden')) = 2, 'both are audited');

-- Pin status: everyone reads it; its contact and `pins.write` change it; unavailable opens no conversation.
select pg_temp.root();
insert into public.pin_contacts (pin_id, user_id) values (pg_temp.kept('hide_pin')::uuid, pg_temp.u(15))
on conflict (pin_id) do update set user_id = excluded.user_id;
update auth.users set banned_until = null where id = pg_temp.u(15);
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select public.set_pin_status(pg_temp.kept('hide_pin')::uuid, 'paused') $q$, 'forbidden');
select pg_temp.act_as(pg_temp.u(15));
select pg_temp.fails($q$ select public.set_pin_status(pg_temp.kept('hide_pin')::uuid, 'gone') $q$, 'check constraint');
select public.set_pin_status(pg_temp.kept('hide_pin')::uuid, 'unavailable');
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ insert into public.messages (pin_id, body) values (pg_temp.kept('hide_pin')::uuid, 'QA hola') $q$, 'pin_unavailable');
select pg_temp.act_as(null);
select pg_temp.ok((select status = 'unavailable' from public.pins where title = 'QA oculto'), 'visitors read the status');
select pg_temp.fails($q$ select public.set_pin_status(pg_temp.kept('hide_pin')::uuid, 'paused') $q$, 'permission denied');
select pg_temp.act_as(pg_temp.u(4));
select public.set_pin_status(pg_temp.kept('hide_pin')::uuid, 'paused');
select pg_temp.root();
select pg_temp.ok(
  (select count(*) from public.audit_log where entity_id = pg_temp.kept('hide_pin') and action = 'pin.updated' and after ? 'status') = 2,
  'each change of status is audited'
);

-- Pin history: for who manages the pin; the exact place only for who may know it.
select pg_temp.root();
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select * from public.pin_history(pg_temp.kept('hide_pin')::uuid) $q$, 'forbidden');
select pg_temp.act_as(null);
select pg_temp.fails($q$ select * from public.pin_history(pg_temp.kept('hide_pin')::uuid) $q$, 'permission denied');
select pg_temp.act_as(pg_temp.u(4));
select pg_temp.ok(
  (select count(*) filter (where action = 'pin.created') = 1
      and count(*) filter (where action in ('pin.hidden', 'pin.unhidden')) = 2
   from public.pin_history(pg_temp.kept('hide_pin')::uuid)),
  'managers read the whole history'
);
-- A profile pin that moved: reading the trail alone does not tell where.
select pg_temp.root();
select pg_temp.keep('moved_pin', id::text) from public.pins where profile_user_id is not null limit 1;
select pg_temp.ok(pg_temp.kept('moved_pin') is not null, 'there is a profile pin to move');
update public.pins set exact_lat = exact_lat + 0.5 where id = pg_temp.kept('moved_pin')::uuid;
insert into public.roles (id, name_es, name_en) values ('qa_auditor', 'QA auditor', 'QA auditor');
insert into public.role_permissions (role, permission) values ('qa_auditor', 'profiles.audit_read');
insert into public.user_roles (user_id, role) values (pg_temp.u(14), 'qa_auditor');
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.ok(
  (select bool_or(after ->> 'exact_lat' = 'hidden') and not bool_or(coalesce(jsonb_typeof(after -> 'exact_lat') = 'number', false))
   from public.pin_history(pg_temp.kept('moved_pin')::uuid)),
  'the exact place is masked for who only reads the trail'
);
select pg_temp.root();

-- Published places stay inside the circle the map draws, and away from the real one.
select pg_temp.ok(
  (select bool_and(d between 990 and 2500) from (
     select sqrt(power((f.lat - 21.0) * 111320.0, 2) + power((f.lng + 89.6) * 111320.0 * cos(radians(21.0)), 2)) as d
     from generate_series(1, 200) as n, lateral public.fuzz_location(21.0, -89.6 + 0 * n) f
   ) as moved),
  'pins are published 1 - 2.4 km away'
);

-- Emails: only the database queues them, only `notifications.manage` asks for a test, only the sender takes them.
select pg_temp.act_as(pg_temp.u(14));
select pg_temp.fails($q$ select public.queue_test_email() $q$, 'forbidden');
select pg_temp.fails($q$ select public.notify(pg_temp.u(14), 'system.test') $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.claim_emails() $q$, 'permission denied');
select pg_temp.fails($q$ select * from public.email_outbox $q$, 'permission denied');
select pg_temp.act_as(pg_temp.u(4));
select pg_temp.keep('mail', public.queue_test_email()::text);
select pg_temp.root();
select pg_temp.ok(
  (select count(*) = 1 and bool_and(email <> '' and subject <> '' and attempts = 1) from public.claim_emails(20, pg_temp.kept('mail')::bigint)),
  'the sender takes it with its address and template'
);
select pg_temp.ok(not exists (select 1 from public.claim_emails(20, pg_temp.kept('mail')::bigint)), 'nobody takes it twice');
select public.finish_email(pg_temp.kept('mail')::bigint, 'failed', 'boom');
select pg_temp.ok(
  (select status = 'queued' and error = 'boom' and send_after > now() from public.email_outbox where id = pg_temp.kept('mail')::bigint),
  'a failure waits for another try'
);
-- What a person turns off is not queued, unless it is mandatory.
insert into public.notification_types (key, category) values ('qa.optional', 'activity');
select pg_temp.ok(public.notify(pg_temp.u(14), 'qa.optional', '{}', 'qa:1') is not null, 'optional types are on by default');
select pg_temp.ok(public.notify(pg_temp.u(14), 'qa.optional', '{}', 'qa:1') is null, 'one waiting email per thing');
insert into public.notification_preferences (user_id, key) values (pg_temp.u(14), 'qa.optional');
select pg_temp.ok(public.notify(pg_temp.u(14), 'qa.optional') is null, 'turned off by the person');
delete from public.notification_preferences where user_id = pg_temp.u(14);
update public.email_settings set unsubscribed_all = true where user_id = pg_temp.u(14);
select pg_temp.ok(public.notify(pg_temp.u(14), 'qa.optional') is null, 'unsubscribed from everything optional');
select pg_temp.ok(public.notify(pg_temp.u(14), 'system.test') is not null, 'mandatory ones still go');
update public.notification_types set enabled = false where key = 'system.test';
select pg_temp.ok(public.notify(pg_temp.u(4), 'system.test') is null, 'a type switched off sends nothing');
select public.dispatch_emails() where false;

-- Events: each one queues its email for the right person.
select pg_temp.root();
update public.notification_types set enabled = true;
delete from public.email_settings where user_id in (pg_temp.u(14), pg_temp.u(15));
delete from public.email_outbox;
create function pg_temp.mails(uid uuid, k text) returns int language sql stable
as $$ select count(*)::int from public.email_outbox where user_id = uid and key = k $$;

select pg_temp.keep('mail_req', gen_random_uuid()::text);
insert into public.pin_requests (id, requested_by, title, lat, lng) values (pg_temp.kept('mail_req')::uuid, pg_temp.u(14), 'QA correo', 19, -99);
update public.pin_requests set status = 'rejected' where id = pg_temp.kept('mail_req')::uuid;
select pg_temp.ok(
  (select data ->> 'title' = 'QA correo' from public.email_outbox where user_id = pg_temp.u(14) and key = 'pin_request.rejected'),
  'a resolved pin request tells who asked'
);

insert into public.project_applications (project_id, user_id, message)
select id, pg_temp.u(14), 'QA correo' from public.projects
where id not in (select project_id from public.project_applications where user_id = pg_temp.u(14)) limit 1;
update public.project_applications set status = 'in_review' where user_id = pg_temp.u(14) and message = 'QA correo';
update public.project_applications set status = 'approved' where user_id = pg_temp.u(14) and message = 'QA correo';
select pg_temp.ok(
  pg_temp.mails(pg_temp.u(14), 'application.in_review') = 1 and pg_temp.mails(pg_temp.u(14), 'application.approved') = 1,
  'each step of an application is told'
);

update public.pins set status = 'available' where id = pg_temp.kept('hide_pin')::uuid;
select pg_temp.act_as(pg_temp.u(14));
insert into public.messages (pin_id, body) values (pg_temp.kept('hide_pin')::uuid, 'QA uno');
insert into public.messages (pin_id, body) values (pg_temp.kept('hide_pin')::uuid, 'QA dos');
select pg_temp.root();
select pg_temp.ok(
  (select count(*) = 1 and bool_and(send_after = now() + interval '5 minutes') from public.email_outbox
   where user_id = pg_temp.u(15) and key = 'message.received'),
  'one email per conversation, after a wait'
);
update public.email_outbox set status = 'sent', sent_at = now() where key = 'message.received';
select pg_temp.act_as(pg_temp.u(14));
insert into public.messages (pin_id, body) values (pg_temp.kept('hide_pin')::uuid, 'QA tres');
select pg_temp.root();
select pg_temp.keep('mail', id::text) from public.email_outbox where key = 'message.received' and status = 'queued';
select pg_temp.ok(
  (select send_after = now() + interval '1 hour' from public.email_outbox where id = pg_temp.kept('mail')::bigint),
  'the next one waits an hour'
);
update public.email_outbox set send_after = now() where id = pg_temp.kept('mail')::bigint;
update public.messages set read_at = now() where recipient_id = pg_temp.u(15);
select pg_temp.ok(not exists (select 1 from public.claim_emails(20, pg_temp.kept('mail')::bigint)), 'read before it left');
select pg_temp.ok((select status = 'skipped' from public.email_outbox where id = pg_temp.kept('mail')::bigint), 'and left as skipped');

update auth.users set encrypted_password = 'qa-first' where id = pg_temp.u(14);
update auth.users set encrypted_password = 'qa-first' where id = pg_temp.u(14);
select pg_temp.ok(pg_temp.mails(pg_temp.u(14), 'security.password_changed') = 0, 'a first password is not a change');
update auth.users set encrypted_password = 'qa-second' where id = pg_temp.u(14);
select pg_temp.ok(pg_temp.mails(pg_temp.u(14), 'security.password_changed') = 1, 'a new password is told');

select 'all access tests passed' as result;

rollback;
