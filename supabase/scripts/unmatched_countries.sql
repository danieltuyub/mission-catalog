-- Countries written as text that match no row of `countries`: correct the record's country in the app
-- (its code fills itself). Read only. Empty result: everything matched.
select source, value as country, count(*) as records
from (
  select 'pins' as source, country as value from public.pins where country_code is null
  union all
  select 'pin_requests', country from public.pin_requests where country_code is null
  union all
  select 'projects', country from public.projects where country_code is null
  union all
  select 'profile_details', home_country from public.profile_details where home_country_code is null
) as unmatched
where btrim(value) <> ''
group by source, value
order by source, value;
