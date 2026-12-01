-- Authorize against protected database roles, never editable JWT metadata.
create schema if not exists fortis_private;
revoke all on schema fortis_private from public;
grant usage on schema fortis_private to authenticated;
create or replace function fortis_private.is_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.profiles where id=auth.uid() and role='admin' and active=true)
$$;
revoke all on function fortis_private.is_admin() from public,anon;
grant execute on function fortis_private.is_admin() to authenticated;
alter table public.profiles enable row level security;
drop policy if exists "auth read profiles" on public.profiles;
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or fortis_private.is_admin());
create policy profile_signup on public.profiles for insert to authenticated with check(id=auth.uid() and role='player' and active=true and email=auth.jwt()->>'email');
create policy profile_admin_update on public.profiles for update to authenticated using(fortis_private.is_admin()) with check(fortis_private.is_admin());
create policy profile_admin_delete on public.profiles for delete to authenticated using(fortis_private.is_admin() and id<>auth.uid());
alter table public.seasons enable row level security;
create policy seasons_admin_write on public.seasons for all to authenticated using(fortis_private.is_admin()) with check(fortis_private.is_admin());
alter table public.course_combos enable row level security;
create policy combos_read on public.course_combos for select to authenticated using(true);
create policy combos_admin_write on public.course_combos for all to authenticated using(fortis_private.is_admin()) with check(fortis_private.is_admin());
