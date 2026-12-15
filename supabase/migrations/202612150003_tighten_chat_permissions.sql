
revoke all on table public.clan_chat_access from anon, authenticated;
grant select on table public.clan_chat_access to authenticated;
revoke all on table public.clan_chat_messages from anon, authenticated;
grant select, insert on table public.clan_chat_messages to authenticated;
revoke all on table public.direct_messages from anon, authenticated;
grant select, insert on table public.direct_messages to authenticated;
grant update (read_at) on table public.direct_messages to authenticated;
revoke execute on function public.set_clan_chat_access_on_join() from public, anon, authenticated;
revoke execute on function public.prevent_direct_message_identity_change() from public, anon, authenticated;
