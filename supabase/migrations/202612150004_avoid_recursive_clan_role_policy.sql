-- Avoid querying clan_members from its own UPDATE policy.
-- The clan creator is the authoritative leader for officer appointment.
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
with check (role in ('member', 'officer'));
