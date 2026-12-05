-- Pins are published 1 - 2.4 km from their real place (it was 300 - 900 m) and the map draws a 2.5 km circle,
-- with the real place always inside. Existing pins are moved once. Needs 20261205 (profile pins).

create or replace function public.fuzz_location(in_lat float8, in_lng float8)
returns table (lat float8, lng float8)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Uniform over the area of the ring, not over its width: no distance is likelier than the area it covers.
  metres float8 := sqrt(power(1000, 2) + random() * (power(2400, 2) - power(1000, 2)));
  bearing float8 := random() * 2 * pi();
begin
  lat := greatest(least(in_lat + metres * cos(bearing) / 111320.0, 90), -90);
  lng := (mod((in_lng + metres * sin(bearing) / (111320.0 * greatest(cos(radians(in_lat)), 0.01)) + 540)::numeric, 360) - 180)::float8;
  return next;
end;
$$;

revoke all on function public.fuzz_location(float8, float8) from public, anon, authenticated;

-- As in 20261205: a profile pin that moves keeps its published point while the new place stays in the circle.
create or replace function public.pins_hide_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  north float8;
  east float8;
begin
  if tg_op = 'INSERT' then
    new.exact_lat := new.lat;
    new.exact_lng := new.lng;
    select f.lat, f.lng into new.lat, new.lng from public.fuzz_location(new.exact_lat, new.exact_lng) f;
  elsif old.profile_user_id is not null
    and (new.exact_lat is distinct from old.exact_lat or new.exact_lng is distinct from old.exact_lng) then
    north := (new.exact_lat - old.lat) * 111320.0;
    east := (mod((new.exact_lng - old.lng + 540)::numeric, 360) - 180)::float8 * 111320.0 * cos(radians(new.exact_lat));
    if sqrt(north * north + east * east) > 2500 then
      select f.lat, f.lng into new.lat, new.lng from public.fuzz_location(new.exact_lat, new.exact_lng) f;
    else
      new.lat := old.lat;
      new.lng := old.lng;
    end if;
  else
    -- The place is chosen once, on the map: updates never move it (nor reveal it).
    new.lat := old.lat;
    new.lng := old.lng;
    new.exact_lat := old.exact_lat;
    new.exact_lng := old.exact_lng;
  end if;
  return new;
end;
$$;

-- Every existing pin, once. (The update trigger keeps places fixed on purpose; it is off for this only.)
alter table public.pins disable trigger pins_hide_location;

update public.pins p
set (lat, lng) = (select f.lat, f.lng from public.fuzz_location(p.exact_lat, p.exact_lng) f);

alter table public.pins enable trigger pins_hide_location;
