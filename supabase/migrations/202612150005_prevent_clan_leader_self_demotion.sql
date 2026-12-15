-- Keep the clan creator from accidentally demoting themselves through direct API calls.
drop policy if exists "Clan leaders manage officer roles" on public.clan_members;
create policy "Clan leaders manage officer roles"
on public.clan_members for update to authenticated
using (
  exists (
    select 1 from public.clans c
    where c.id = clan_members.clan_id
      and c.creator_id = (select auth.uid())
  )
)
with check (role in ('member', 'officer') and user_id <> (select auth.uid()));
