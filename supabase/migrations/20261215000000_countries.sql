-- Countries as data (ISO 3166-1 alpha-2), and `country_code` beside every country written as text.
-- The text stays as the app writes it; the code is derived from it here, so a client can neither forget nor
-- forge it. Text that matches no country leaves the code null (`supabase/scripts/unmatched_countries.sql`).
-- Phase 1 of docs/plans/zone-admins.md. Needs 20261213.

create table public.countries (
  code text primary key check (code ~ '^[A-Z]{2}$'),
  name_es text not null,
  name_en text not null,
  continent text not null check (continent in ('africa', 'antarctica', 'asia', 'europe', 'north_america', 'oceania', 'south_america'))
);

alter table public.countries enable row level security;
revoke all on public.countries from anon, authenticated;
grant select on public.countries to anon, authenticated;
grant all on public.countries to service_role;

create policy "countries: read" on public.countries for select to anon, authenticated using (true);

-- The same list (and Spanish spelling) as `src/services/countries.ts`.
insert into public.countries (code, name_es, name_en, continent) values
  ('AD', 'Andorra', 'Andorra', 'europe'),
  ('AE', 'Emiratos Árabes Unidos', 'United Arab Emirates', 'asia'),
  ('AF', 'Afganistán', 'Afghanistan', 'asia'),
  ('AG', 'Antigua y Barbuda', 'Antigua & Barbuda', 'north_america'),
  ('AI', 'Anguila', 'Anguilla', 'north_america'),
  ('AL', 'Albania', 'Albania', 'europe'),
  ('AM', 'Armenia', 'Armenia', 'asia'),
  ('AO', 'Angola', 'Angola', 'africa'),
  ('AQ', 'Antártida', 'Antarctica', 'antarctica'),
  ('AR', 'Argentina', 'Argentina', 'south_america'),
  ('AS', 'Samoa Americana', 'American Samoa', 'oceania'),
  ('AT', 'Austria', 'Austria', 'europe'),
  ('AU', 'Australia', 'Australia', 'oceania'),
  ('AW', 'Aruba', 'Aruba', 'north_america'),
  ('AX', 'Islas Aland', 'Åland Islands', 'europe'),
  ('AZ', 'Azerbaiyán', 'Azerbaijan', 'asia'),
  ('BA', 'Bosnia y Herzegovina', 'Bosnia & Herzegovina', 'europe'),
  ('BB', 'Barbados', 'Barbados', 'north_america'),
  ('BD', 'Bangladés', 'Bangladesh', 'asia'),
  ('BE', 'Bélgica', 'Belgium', 'europe'),
  ('BF', 'Burkina Faso', 'Burkina Faso', 'africa'),
  ('BG', 'Bulgaria', 'Bulgaria', 'europe'),
  ('BH', 'Baréin', 'Bahrain', 'asia'),
  ('BI', 'Burundi', 'Burundi', 'africa'),
  ('BJ', 'Benín', 'Benin', 'africa'),
  ('BL', 'San Bartolomé', 'St. Barthélemy', 'north_america'),
  ('BM', 'Bermudas', 'Bermuda', 'north_america'),
  ('BN', 'Brunéi', 'Brunei', 'asia'),
  ('BO', 'Bolivia', 'Bolivia', 'south_america'),
  ('BQ', 'Caribe neerlandés', 'Caribbean Netherlands', 'north_america'),
  ('BR', 'Brasil', 'Brazil', 'south_america'),
  ('BS', 'Bahamas', 'Bahamas', 'north_america'),
  ('BT', 'Bután', 'Bhutan', 'asia'),
  ('BW', 'Botsuana', 'Botswana', 'africa'),
  ('BY', 'Bielorrusia', 'Belarus', 'europe'),
  ('BZ', 'Belice', 'Belize', 'north_america'),
  ('CA', 'Canadá', 'Canada', 'north_america'),
  ('CC', 'Islas Cocos', 'Cocos (Keeling) Islands', 'asia'),
  ('CD', 'República Democrática del Congo', 'Congo - Kinshasa', 'africa'),
  ('CF', 'República Centroafricana', 'Central African Republic', 'africa'),
  ('CG', 'Congo', 'Congo - Brazzaville', 'africa'),
  ('CH', 'Suiza', 'Switzerland', 'europe'),
  ('CI', 'Côte d’Ivoire', 'Côte d’Ivoire', 'africa'),
  ('CK', 'Islas Cook', 'Cook Islands', 'oceania'),
  ('CL', 'Chile', 'Chile', 'south_america'),
  ('CM', 'Camerún', 'Cameroon', 'africa'),
  ('CN', 'China', 'China', 'asia'),
  ('CO', 'Colombia', 'Colombia', 'south_america'),
  ('CR', 'Costa Rica', 'Costa Rica', 'north_america'),
  ('CU', 'Cuba', 'Cuba', 'north_america'),
  ('CV', 'Cabo Verde', 'Cape Verde', 'africa'),
  ('CW', 'Curazao', 'Curaçao', 'north_america'),
  ('CX', 'Isla de Navidad', 'Christmas Island', 'asia'),
  ('CY', 'Chipre', 'Cyprus', 'asia'),
  ('CZ', 'Chequia', 'Czechia', 'europe'),
  ('DE', 'Alemania', 'Germany', 'europe'),
  ('DJ', 'Yibuti', 'Djibouti', 'africa'),
  ('DK', 'Dinamarca', 'Denmark', 'europe'),
  ('DM', 'Dominica', 'Dominica', 'north_america'),
  ('DO', 'República Dominicana', 'Dominican Republic', 'north_america'),
  ('DZ', 'Argelia', 'Algeria', 'africa'),
  ('EC', 'Ecuador', 'Ecuador', 'south_america'),
  ('EE', 'Estonia', 'Estonia', 'europe'),
  ('EG', 'Egipto', 'Egypt', 'africa'),
  ('EH', 'Sáhara Occidental', 'Western Sahara', 'africa'),
  ('ER', 'Eritrea', 'Eritrea', 'africa'),
  ('ES', 'España', 'Spain', 'europe'),
  ('ET', 'Etiopía', 'Ethiopia', 'africa'),
  ('FI', 'Finlandia', 'Finland', 'europe'),
  ('FJ', 'Fiyi', 'Fiji', 'oceania'),
  ('FK', 'Islas Malvinas', 'Falkland Islands', 'south_america'),
  ('FM', 'Micronesia', 'Micronesia', 'oceania'),
  ('FO', 'Islas Feroe', 'Faroe Islands', 'europe'),
  ('FR', 'Francia', 'France', 'europe'),
  ('GA', 'Gabón', 'Gabon', 'africa'),
  ('GB', 'Reino Unido', 'United Kingdom', 'europe'),
  ('GD', 'Granada', 'Grenada', 'north_america'),
  ('GE', 'Georgia', 'Georgia', 'asia'),
  ('GF', 'Guayana Francesa', 'French Guiana', 'south_america'),
  ('GG', 'Guernesey', 'Guernsey', 'europe'),
  ('GH', 'Ghana', 'Ghana', 'africa'),
  ('GI', 'Gibraltar', 'Gibraltar', 'europe'),
  ('GL', 'Groenlandia', 'Greenland', 'north_america'),
  ('GM', 'Gambia', 'Gambia', 'africa'),
  ('GN', 'Guinea', 'Guinea', 'africa'),
  ('GP', 'Guadalupe', 'Guadeloupe', 'north_america'),
  ('GQ', 'Guinea Ecuatorial', 'Equatorial Guinea', 'africa'),
  ('GR', 'Grecia', 'Greece', 'europe'),
  ('GT', 'Guatemala', 'Guatemala', 'north_america'),
  ('GU', 'Guam', 'Guam', 'oceania'),
  ('GW', 'Guinea-Bisáu', 'Guinea-Bissau', 'africa'),
  ('GY', 'Guyana', 'Guyana', 'south_america'),
  ('HK', 'RAE de Hong Kong (China)', 'Hong Kong SAR China', 'asia'),
  ('HN', 'Honduras', 'Honduras', 'north_america'),
  ('HR', 'Croacia', 'Croatia', 'europe'),
  ('HT', 'Haití', 'Haiti', 'north_america'),
  ('HU', 'Hungría', 'Hungary', 'europe'),
  ('ID', 'Indonesia', 'Indonesia', 'asia'),
  ('IE', 'Irlanda', 'Ireland', 'europe'),
  ('IL', 'Israel', 'Israel', 'asia'),
  ('IM', 'Isla de Man', 'Isle of Man', 'europe'),
  ('IN', 'India', 'India', 'asia'),
  ('IO', 'Territorio Británico del Océano Índico', 'British Indian Ocean Territory', 'africa'),
  ('IQ', 'Irak', 'Iraq', 'asia'),
  ('IR', 'Irán', 'Iran', 'asia'),
  ('IS', 'Islandia', 'Iceland', 'europe'),
  ('IT', 'Italia', 'Italy', 'europe'),
  ('JE', 'Jersey', 'Jersey', 'europe'),
  ('JM', 'Jamaica', 'Jamaica', 'north_america'),
  ('JO', 'Jordania', 'Jordan', 'asia'),
  ('JP', 'Japón', 'Japan', 'asia'),
  ('KE', 'Kenia', 'Kenya', 'africa'),
  ('KG', 'Kirguistán', 'Kyrgyzstan', 'asia'),
  ('KH', 'Camboya', 'Cambodia', 'asia'),
  ('KI', 'Kiribati', 'Kiribati', 'oceania'),
  ('KM', 'Comoras', 'Comoros', 'africa'),
  ('KN', 'San Cristóbal y Nieves', 'St. Kitts & Nevis', 'north_america'),
  ('KP', 'Corea del Norte', 'North Korea', 'asia'),
  ('KR', 'Corea del Sur', 'South Korea', 'asia'),
  ('KW', 'Kuwait', 'Kuwait', 'asia'),
  ('KY', 'Islas Caimán', 'Cayman Islands', 'north_america'),
  ('KZ', 'Kazajistán', 'Kazakhstan', 'asia'),
  ('LA', 'Laos', 'Laos', 'asia'),
  ('LB', 'Líbano', 'Lebanon', 'asia'),
  ('LC', 'Santa Lucía', 'St. Lucia', 'north_america'),
  ('LI', 'Liechtenstein', 'Liechtenstein', 'europe'),
  ('LK', 'Sri Lanka', 'Sri Lanka', 'asia'),
  ('LR', 'Liberia', 'Liberia', 'africa'),
  ('LS', 'Lesoto', 'Lesotho', 'africa'),
  ('LT', 'Lituania', 'Lithuania', 'europe'),
  ('LU', 'Luxemburgo', 'Luxembourg', 'europe'),
  ('LV', 'Letonia', 'Latvia', 'europe'),
  ('LY', 'Libia', 'Libya', 'africa'),
  ('MA', 'Marruecos', 'Morocco', 'africa'),
  ('MC', 'Mónaco', 'Monaco', 'europe'),
  ('MD', 'Moldavia', 'Moldova', 'europe'),
  ('ME', 'Montenegro', 'Montenegro', 'europe'),
  ('MF', 'San Martín', 'St. Martin', 'north_america'),
  ('MG', 'Madagascar', 'Madagascar', 'africa'),
  ('MH', 'Islas Marshall', 'Marshall Islands', 'oceania'),
  ('MK', 'Macedonia del Norte', 'North Macedonia', 'europe'),
  ('ML', 'Mali', 'Mali', 'africa'),
  ('MM', 'Myanmar (Birmania)', 'Myanmar (Burma)', 'asia'),
  ('MN', 'Mongolia', 'Mongolia', 'asia'),
  ('MO', 'RAE de Macao (China)', 'Macao SAR China', 'asia'),
  ('MP', 'Islas Marianas del Norte', 'Northern Mariana Islands', 'oceania'),
  ('MQ', 'Martinica', 'Martinique', 'north_america'),
  ('MR', 'Mauritania', 'Mauritania', 'africa'),
  ('MS', 'Montserrat', 'Montserrat', 'north_america'),
  ('MT', 'Malta', 'Malta', 'europe'),
  ('MU', 'Mauricio', 'Mauritius', 'africa'),
  ('MV', 'Maldivas', 'Maldives', 'asia'),
  ('MW', 'Malaui', 'Malawi', 'africa'),
  ('MX', 'México', 'Mexico', 'north_america'),
  ('MY', 'Malasia', 'Malaysia', 'asia'),
  ('MZ', 'Mozambique', 'Mozambique', 'africa'),
  ('NA', 'Namibia', 'Namibia', 'africa'),
  ('NC', 'Nueva Caledonia', 'New Caledonia', 'oceania'),
  ('NE', 'Níger', 'Niger', 'africa'),
  ('NF', 'Isla Norfolk', 'Norfolk Island', 'oceania'),
  ('NG', 'Nigeria', 'Nigeria', 'africa'),
  ('NI', 'Nicaragua', 'Nicaragua', 'north_america'),
  ('NL', 'Países Bajos', 'Netherlands', 'europe'),
  ('NO', 'Noruega', 'Norway', 'europe'),
  ('NP', 'Nepal', 'Nepal', 'asia'),
  ('NR', 'Nauru', 'Nauru', 'oceania'),
  ('NU', 'Niue', 'Niue', 'oceania'),
  ('NZ', 'Nueva Zelanda', 'New Zealand', 'oceania'),
  ('OM', 'Omán', 'Oman', 'asia'),
  ('PA', 'Panamá', 'Panama', 'north_america'),
  ('PE', 'Perú', 'Peru', 'south_america'),
  ('PF', 'Polinesia Francesa', 'French Polynesia', 'oceania'),
  ('PG', 'Papúa Nueva Guinea', 'Papua New Guinea', 'oceania'),
  ('PH', 'Filipinas', 'Philippines', 'asia'),
  ('PK', 'Pakistán', 'Pakistan', 'asia'),
  ('PL', 'Polonia', 'Poland', 'europe'),
  ('PM', 'San Pedro y Miquelón', 'St. Pierre & Miquelon', 'north_america'),
  ('PN', 'Islas Pitcairn', 'Pitcairn Islands', 'oceania'),
  ('PR', 'Puerto Rico', 'Puerto Rico', 'north_america'),
  ('PS', 'Territorios Palestinos', 'Palestinian Territories', 'asia'),
  ('PT', 'Portugal', 'Portugal', 'europe'),
  ('PW', 'Palaos', 'Palau', 'oceania'),
  ('PY', 'Paraguay', 'Paraguay', 'south_america'),
  ('QA', 'Catar', 'Qatar', 'asia'),
  ('RE', 'Reunión', 'Réunion', 'africa'),
  ('RO', 'Rumanía', 'Romania', 'europe'),
  ('RS', 'Serbia', 'Serbia', 'europe'),
  ('RU', 'Rusia', 'Russia', 'europe'),
  ('RW', 'Ruanda', 'Rwanda', 'africa'),
  ('SA', 'Arabia Saudí', 'Saudi Arabia', 'asia'),
  ('SB', 'Islas Salomón', 'Solomon Islands', 'oceania'),
  ('SC', 'Seychelles', 'Seychelles', 'africa'),
  ('SD', 'Sudán', 'Sudan', 'africa'),
  ('SE', 'Suecia', 'Sweden', 'europe'),
  ('SG', 'Singapur', 'Singapore', 'asia'),
  ('SH', 'Santa Elena', 'St. Helena', 'africa'),
  ('SI', 'Eslovenia', 'Slovenia', 'europe'),
  ('SJ', 'Svalbard y Jan Mayen', 'Svalbard & Jan Mayen', 'europe'),
  ('SK', 'Eslovaquia', 'Slovakia', 'europe'),
  ('SL', 'Sierra Leona', 'Sierra Leone', 'africa'),
  ('SM', 'San Marino', 'San Marino', 'europe'),
  ('SN', 'Senegal', 'Senegal', 'africa'),
  ('SO', 'Somalia', 'Somalia', 'africa'),
  ('SR', 'Surinam', 'Suriname', 'south_america'),
  ('SS', 'Sudán del Sur', 'South Sudan', 'africa'),
  ('ST', 'Santo Tomé y Príncipe', 'São Tomé & Príncipe', 'africa'),
  ('SV', 'El Salvador', 'El Salvador', 'north_america'),
  ('SX', 'Sint Maarten', 'Sint Maarten', 'north_america'),
  ('SY', 'Siria', 'Syria', 'asia'),
  ('SZ', 'Esuatini', 'Eswatini', 'africa'),
  ('TC', 'Islas Turcas y Caicos', 'Turks & Caicos Islands', 'north_america'),
  ('TD', 'Chad', 'Chad', 'africa'),
  ('TG', 'Togo', 'Togo', 'africa'),
  ('TH', 'Tailandia', 'Thailand', 'asia'),
  ('TJ', 'Tayikistán', 'Tajikistan', 'asia'),
  ('TK', 'Tokelau', 'Tokelau', 'oceania'),
  ('TL', 'Timor-Leste', 'Timor-Leste', 'asia'),
  ('TM', 'Turkmenistán', 'Turkmenistan', 'asia'),
  ('TN', 'Túnez', 'Tunisia', 'africa'),
  ('TO', 'Tonga', 'Tonga', 'oceania'),
  ('TR', 'Turquía', 'Türkiye', 'asia'),
  ('TT', 'Trinidad y Tobago', 'Trinidad & Tobago', 'north_america'),
  ('TV', 'Tuvalu', 'Tuvalu', 'oceania'),
  ('TW', 'Taiwán', 'Taiwan', 'asia'),
  ('TZ', 'Tanzania', 'Tanzania', 'africa'),
  ('UA', 'Ucrania', 'Ukraine', 'europe'),
  ('UG', 'Uganda', 'Uganda', 'africa'),
  ('US', 'Estados Unidos', 'United States', 'north_america'),
  ('UY', 'Uruguay', 'Uruguay', 'south_america'),
  ('UZ', 'Uzbekistán', 'Uzbekistan', 'asia'),
  ('VA', 'Ciudad del Vaticano', 'Vatican City', 'europe'),
  ('VC', 'San Vicente y las Granadinas', 'St. Vincent & Grenadines', 'north_america'),
  ('VE', 'Venezuela', 'Venezuela', 'south_america'),
  ('VG', 'Islas Vírgenes Británicas', 'British Virgin Islands', 'north_america'),
  ('VI', 'Islas Vírgenes de EE. UU.', 'U.S. Virgin Islands', 'north_america'),
  ('VN', 'Vietnam', 'Vietnam', 'asia'),
  ('VU', 'Vanuatu', 'Vanuatu', 'oceania'),
  ('WF', 'Wallis y Futuna', 'Wallis & Futuna', 'oceania'),
  ('WS', 'Samoa', 'Samoa', 'oceania'),
  ('YE', 'Yemen', 'Yemen', 'asia'),
  ('YT', 'Mayotte', 'Mayotte', 'africa'),
  ('ZA', 'Sudáfrica', 'South Africa', 'africa'),
  ('ZM', 'Zambia', 'Zambia', 'africa'),
  ('ZW', 'Zimbabue', 'Zimbabwe', 'africa');

-- "The same text" as `fold` in the app: no accents, case or surrounding spaces.
create function public.fold_text(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(lower(regexp_replace(normalize(value, nfd), '[\u0300-\u036f]', '', 'g')), E' \t\r\n');
$$;

create function public.country_code_for(value text)
returns text
language sql
stable
set search_path = ''
as $$
  select c.code
  from public.countries c
  where public.fold_text(value) in (public.fold_text(c.name_es), public.fold_text(c.name_en))
  order by c.code
  limit 1;
$$;

alter table public.pins add column country_code text references public.countries (code);
alter table public.pin_requests add column country_code text references public.countries (code);
alter table public.projects add column country_code text references public.countries (code);
alter table public.profile_details add column home_country_code text references public.countries (code);

-- Filling the new column is not a change of the record: no audit entries, new dates or moved pins.
alter table public.pins disable trigger user;
alter table public.pin_requests disable trigger user;
alter table public.projects disable trigger user;
alter table public.profile_details disable trigger user;

update public.pins set country_code = public.country_code_for(country) where country <> '';
update public.pin_requests set country_code = public.country_code_for(country) where country <> '';
update public.projects set country_code = public.country_code_for(country) where country <> '';
update public.profile_details set home_country_code = public.country_code_for(home_country) where home_country <> '';

alter table public.pins enable trigger user;
alter table public.pin_requests enable trigger user;
alter table public.projects enable trigger user;
alter table public.profile_details enable trigger user;

create index pins_country_code_idx on public.pins (country_code);
create index pin_requests_country_code_idx on public.pin_requests (country_code);
create index projects_country_code_idx on public.projects (country_code);
create index profile_details_home_country_code_idx on public.profile_details (home_country_code);

create function public.set_country_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.country_code := public.country_code_for(new.country);
  return new;
end;
$$;

create function public.set_home_country_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.home_country_code := public.country_code_for(new.home_country);
  return new;
end;
$$;

create trigger pins_country_code
  before insert or update of country, country_code on public.pins
  for each row execute function public.set_country_code();
create trigger pin_requests_country_code
  before insert or update of country, country_code on public.pin_requests
  for each row execute function public.set_country_code();
create trigger projects_country_code
  before insert or update of country, country_code on public.projects
  for each row execute function public.set_country_code();
create trigger profile_details_country_code
  before insert or update of home_country, home_country_code on public.profile_details
  for each row execute function public.set_home_country_code();

-- As in 20261213, leaving the derived code out of the trail (the country itself is recorded).
create or replace function public.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Bookkeeping, the published (randomised) pin place and codes derived from the country: noise, not changes.
  ignored text[] := array['updated_at', 'created_at', 'lat', 'lng', 'country_code', 'home_country_code']
    || case when tg_argv[0] = 'pin' then array['created_by'] else '{}'::text[] end;
  old_j jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_j jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) end;
  before_j jsonb := '{}'::jsonb;
  after_j jsonb := '{}'::jsonb;
  k text;
begin
  if tg_op = 'UPDATE' then
    for k in select jsonb_object_keys(new_j) loop
      if not (k = any (ignored)) and (new_j -> k) is distinct from (old_j -> k) then
        before_j := before_j || jsonb_build_object(k, old_j -> k);
        after_j := after_j || jsonb_build_object(k, new_j -> k);
      end if;
    end loop;
    if after_j = '{}'::jsonb then
      return null;
    end if;
  else
    before_j := old_j - ignored;
  end if;

  perform public.audit_write(
    tg_argv[0] || case tg_op when 'UPDATE' then '.updated' else '.deleted' end,
    tg_argv[0],
    coalesce(new_j, old_j) ->> 'id',
    coalesce(new_j, old_j) ->> tg_argv[1],
    before_j,
    case when tg_op = 'UPDATE' then after_j end
  );
  return null;
end;
$$;
