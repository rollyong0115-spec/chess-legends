-- Keep administrator records private while allowing RLS policies to verify
-- the current authenticated user through a narrowly scoped security-definer helper.
create or replace function public.is_chess_legends_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.admin_users a
    where a.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_chess_legends_admin() from public;
revoke all on function public.is_chess_legends_admin() from anon;
grant execute on function public.is_chess_legends_admin() to authenticated;

drop policy if exists "Only administrators can read feedback" on public.community_feedback;
create policy "Only administrators can read feedback"
on public.community_feedback
for select
to authenticated
using ((select public.is_chess_legends_admin()));

drop policy if exists "Only administrators can update feedback" on public.community_feedback;
create policy "Only administrators can update feedback"
on public.community_feedback
for update
to authenticated
using ((select public.is_chess_legends_admin()))
with check ((select public.is_chess_legends_admin()));
