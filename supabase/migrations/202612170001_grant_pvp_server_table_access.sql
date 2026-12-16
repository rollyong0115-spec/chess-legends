-- Allow the trusted server-side PvP API (using the Supabase secret key)
-- to read player/game data and manage challenge lifecycle.
-- The secret key is never exposed to browser clients; RLS remains enabled.
grant select on public.profiles to service_role;
grant select, insert, update on public.challenges to service_role;
grant select, update on public.games to service_role;
grant select on public.game_moves to service_role;
