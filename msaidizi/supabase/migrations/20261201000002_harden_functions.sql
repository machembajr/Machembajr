-- Signed-out visitors never need the RLS helper functions.
-- Signed-in users must keep EXECUTE because RLS policies call them as the caller;
-- they only reveal facts about the caller themself (own membership / own staff role).
revoke execute on function public.is_staff() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.is_company_member(uuid) from public, anon;
revoke execute on function public.try_uuid(text) from public, anon;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_company_member(uuid) to authenticated;
grant execute on function public.try_uuid(text) to authenticated;
