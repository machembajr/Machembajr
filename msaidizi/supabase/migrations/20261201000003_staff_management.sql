-- Admins can grant or remove expert roles by email from the app (Admin -> Team).
create or replace function public.set_staff_role(p_email text, p_role text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid;
begin
  if not public.is_admin() then
    raise exception 'only admins can manage the team';
  end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then
    return 'not_found';
  end if;
  if p_role = 'none' then
    if v_uid = auth.uid() then
      return 'self';
    end if;
    delete from public.staff_roles where user_id = v_uid;
    return 'removed';
  end if;
  if p_role not in ('admin', 'reviewer') then
    raise exception 'invalid role';
  end if;
  insert into public.staff_roles (user_id, role) values (v_uid, p_role::public.staff_role)
  on conflict (user_id) do update set role = excluded.role;
  return 'ok';
end $$;

create or replace function public.list_staff()
returns table (user_id uuid, email text, role public.staff_role, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, u.email::text, s.role, s.created_at
  from public.staff_roles s join auth.users u on u.id = s.user_id
  where public.is_admin()
  order by s.created_at;
$$;

revoke execute on function public.set_staff_role(text, text) from public, anon;
revoke execute on function public.list_staff() from public, anon;
grant execute on function public.set_staff_role(text, text) to authenticated;
grant execute on function public.list_staff() to authenticated;
