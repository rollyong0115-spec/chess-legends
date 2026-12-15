
-- Correct the accepted-friend check for direct messages.
drop policy if exists "Friends send direct messages" on public.direct_messages;
create policy "Friends send direct messages"
on public.direct_messages for insert to authenticated
with check (
  (select auth.uid()) = sender_id
  and exists (
    select 1 from public.friend_requests fr
    where fr.status = 'accepted'
      and (
        (fr.sender_id = direct_messages.sender_id and fr.recipient_id = direct_messages.recipient_id)
        or
        (fr.sender_id = direct_messages.recipient_id and fr.recipient_id = direct_messages.sender_id)
      )
  )
);

alter table public.clans add column if not exists chat_history_policy text not null default 'since_joining'
  check (chat_history_policy in ('full', '7_days', '30_days', 'since_joining'));

alter table public.clan_members drop constraint if exists clan_members_role_check;
alter table public.clan_members add constraint clan_members_role_check
  check (role in ('member', 'officer', 'leader'));

create table if not exists public.clan_chat_access (
  clan_id uuid not null,
  user_id uuid not null,
  history_start_at timestamptz not null,
  granted_at timestamptz not null default now(),
  primary key (clan_id, user_id),
  foreign key (clan_id, user_id) references public.clan_members(clan_id, user_id) on delete cascade
);

insert into public.clan_chat_access (clan_id, user_id, history_start_at, granted_at)
select cm.clan_id, cm.user_id, cm.joined_at, cm.joined_at
from public.clan_members cm
on conflict (clan_id, user_id) do nothing;

create or replace function public.set_clan_chat_access_on_join()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare policy text; start_at timestamptz;
begin
  select c.chat_history_policy into policy from public.clans c where c.id = new.clan_id;
  start_at := case policy
    when 'full' then '-infinity'::timestamptz
    when '7_days' then now() - interval '7 days'
    when '30_days' then now() - interval '30 days'
    else now()
  end;
  insert into public.clan_chat_access (clan_id, user_id, history_start_at)
  values (new.clan_id, new.user_id, start_at)
  on conflict (clan_id, user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists clan_member_grant_chat_access on public.clan_members;
create trigger clan_member_grant_chat_access after insert on public.clan_members
for each row execute function public.set_clan_chat_access_on_join();

create table if not exists public.clan_chat_messages (
  id uuid primary key default gen_random_uuid(),
  clan_id uuid not null references public.clans(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists clan_chat_messages_clan_created_idx
  on public.clan_chat_messages (clan_id, created_at desc);

alter table public.clan_chat_access enable row level security;
alter table public.clan_chat_messages enable row level security;

create policy "Members read their own clan chat access" on public.clan_chat_access
for select to authenticated using (
  user_id = (select auth.uid())
  and exists (select 1 from public.clan_members cm
    where cm.clan_id = clan_chat_access.clan_id and cm.user_id = (select auth.uid()))
);

create policy "Clan members read permitted chat history" on public.clan_chat_messages
for select to authenticated using (
  exists (
    select 1 from public.clan_chat_access a
    join public.clan_members cm on cm.clan_id = a.clan_id and cm.user_id = a.user_id
    where a.clan_id = clan_chat_messages.clan_id
      and a.user_id = (select auth.uid())
      and clan_chat_messages.created_at >= a.history_start_at
  )
);

create policy "Current clan members send chat messages" on public.clan_chat_messages
for insert to authenticated with check (
  sender_id = (select auth.uid())
  and exists (select 1 from public.clan_members cm
    where cm.clan_id = clan_chat_messages.clan_id and cm.user_id = (select auth.uid()))
);

create policy "Clan leaders and officers update chat history policy" on public.clans
for update to authenticated using (
  exists (select 1 from public.clan_members cm
    where cm.clan_id = clans.id and cm.user_id = (select auth.uid())
      and cm.role in ('leader', 'officer'))
) with check (
  exists (select 1 from public.clan_members cm
    where cm.clan_id = clans.id and cm.user_id = (select auth.uid())
      and cm.role in ('leader', 'officer'))
);

create policy "Clan leaders manage officer roles" on public.clan_members
for update to authenticated using (
  exists (select 1 from public.clan_members leader
    where leader.clan_id = clan_members.clan_id
      and leader.user_id = (select auth.uid()) and leader.role = 'leader')
) with check (role in ('member', 'officer'));

grant select on public.clan_chat_access to authenticated;
grant select, insert on public.clan_chat_messages to authenticated;
grant update (chat_history_policy) on public.clans to authenticated;
grant update (role) on public.clan_members to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'clan_chat_messages') then
    alter publication supabase_realtime add table public.clan_chat_messages;
  end if;
end $$;
