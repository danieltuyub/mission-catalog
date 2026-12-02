-- Starting areas and professions. Needs 20261211. What is already in the catalog is kept: a skill found
-- under its name, or under a former one ("Doctor", "Dentista"), takes the new name and area.

insert into public.skill_areas (name_es, name_en, position)
select s.name_es, s.name_en, s.position
from (values
  ('Salud', 'Health', 1),
  ('Construcción', 'Construction', 2),
  ('Mecánica y transporte', 'Mechanics and transport', 3),
  ('Educación', 'Education', 4),
  ('Tecnología y medios', 'Technology and media', 5),
  ('Cocina y confección', 'Food and textiles', 6),
  ('Campo', 'Agriculture', 7),
  ('Administración y legal', 'Business and legal', 8),
  ('Arte', 'Arts', 9),
  ('Otros', 'Other', 10)
) as s (name_es, name_en, position)
where not exists (select 1 from public.skill_areas a where lower(btrim(a.name_es)) = lower(s.name_es));

-- Areas that were already there take their place in this order.
update public.skill_areas a
set position = s.position
from (values
  ('salud', 1), ('construcción', 2), ('mecánica y transporte', 3), ('educación', 4), ('tecnología y medios', 5),
  ('cocina y confección', 6), ('campo', 7), ('administración y legal', 8), ('arte', 9), ('otros', 10)
) as s (name_es, position)
where lower(btrim(a.name_es)) = s.name_es and a.position <> s.position;

do $$
declare
  s record;
  target uuid;
  existing uuid;
begin
  for s in
    select * from (values
      ('Salud', 'Medicina', 'Medicine', 1, array['doctor', 'doctora', 'médico', 'médica', 'medico', 'medica']),
      ('Salud', 'Odontología', 'Dentistry', 2, array['dentista', 'odontólogo', 'odontóloga', 'odontologo', 'odontologa']),
      ('Salud', 'Enfermería', 'Nursing', 3, array['enfermero', 'enfermera']),
      ('Salud', 'Psicología', 'Psychology', 4, array['psicólogo', 'psicóloga']),
      ('Salud', 'Fisioterapia', 'Physiotherapy', 5, array['fisioterapeuta']),
      ('Salud', 'Primeros auxilios', 'First aid', 6, '{}'),
      ('Construcción', 'Albañilería', 'Masonry', 1, array['albañil']),
      ('Construcción', 'Electricidad', 'Electrical work', 2, array['electricista']),
      ('Construcción', 'Plomería', 'Plumbing', 3, array['plomero']),
      ('Construcción', 'Carpintería', 'Carpentry', 4, array['carpintero']),
      ('Construcción', 'Pintura', 'Painting', 5, array['pintor']),
      ('Construcción', 'Herrería', 'Metalwork', 6, array['herrero']),
      ('Mecánica y transporte', 'Mecánica automotriz', 'Auto mechanics', 1, array['mecánico', 'mecanico', 'mecánica']),
      ('Mecánica y transporte', 'Conducción', 'Driving', 2, array['chofer']),
      ('Educación', 'Docencia', 'School teaching', 1, array['docente', 'maestro', 'profesor']),
      ('Educación', 'Idiomas', 'Languages', 2, '{}'),
      ('Educación', 'Traducción', 'Translation', 3, array['traductor']),
      ('Tecnología y medios', 'Informática', 'Information technology', 1, array['informático']),
      ('Tecnología y medios', 'Diseño gráfico', 'Graphic design', 2, array['diseñador gráfico']),
      ('Tecnología y medios', 'Fotografía y video', 'Photography and video', 3, '{}'),
      ('Cocina y confección', 'Cocina', 'Cooking', 1, array['cocinero']),
      ('Cocina y confección', 'Panadería', 'Baking', 2, array['panadero']),
      ('Cocina y confección', 'Costura', 'Sewing', 3, '{}'),
      ('Campo', 'Agricultura', 'Farming', 1, array['agricultor']),
      ('Campo', 'Ganadería', 'Livestock farming', 2, array['ganadero']),
      ('Campo', 'Veterinaria', 'Veterinary medicine', 3, array['veterinario']),
      ('Administración y legal', 'Administración', 'Business administration', 1, array['administrador']),
      ('Administración y legal', 'Contabilidad', 'Accounting', 2, array['contador']),
      ('Administración y legal', 'Derecho', 'Law', 3, array['abogado']),
      ('Arte', 'Música', 'Music', 1, array['músico']),
      ('Arte', 'Artes plásticas', 'Visual arts', 2, '{}')
    ) as t (area_es, name_es, name_en, position, former)
  loop
    select id into strict target from public.skill_areas where lower(btrim(name_es)) = lower(s.area_es);

    -- Under the new name if there is one, so that a former name never collides with it.
    select id into existing from public.skills
    where category = 'manual' and lower(btrim(name_es)) = any (lower(s.name_es) || s.former)
    order by lower(btrim(name_es)) <> lower(s.name_es), created_at
    limit 1;

    if existing is null then
      insert into public.skills (category, area_id, name_es, name_en, position)
      values ('manual', target, s.name_es, s.name_en, s.position);
    else
      update public.skills
      set area_id = target, name_es = s.name_es, name_en = s.name_en, position = s.position
      where id = existing;
    end if;

    -- A second entry for the same profession keeps its name, in the right area.
    update public.skills set area_id = target
    where category = 'manual' and area_id <> target and lower(btrim(name_es)) = any (s.former);
  end loop;
end $$;
