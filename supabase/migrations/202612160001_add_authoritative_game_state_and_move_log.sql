-- Server-authoritative multiplayer game state.
-- Clients may read their own games and move history, but cannot write outcomes or moves.
alter table public.games
  add column if not exists current_fen text,
  add column if not exists ply_count integer not null default 0 check (ply_count >= 0),
  add column if not exists white_clock_ms bigint,
  add column if not exists black_clock_ms bigint,
  add column if not exists increment_ms integer not null default 0 check (increment_ms >= 0),
  add column if not exists last_move_at timestamptz,
  add column if not exists state_version bigint not null default 0 check (state_version >= 0),
  add column if not exists termination text;

create table if not exists public.game_moves (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.games(id) on delete cascade,
  ply integer not null check (ply > 0),
  player_id uuid not null references public.profiles(id) on delete restrict,
  san text not null,
  uci text not null,
  fen_after text not null,
  played_at timestamptz not null default now(),
  unique (game_id, ply)
);
create index if not exists game_moves_game_ply_idx on public.game_moves (game_id, ply);
alter table public.game_moves enable row level security;

drop policy if exists "Players can view moves in their games" on public.game_moves;
create policy "Players can view moves in their games"
on public.game_moves for select to authenticated
using (
  exists (
    select 1 from public.games g
    where g.id = game_moves.game_id
      and ((select auth.uid()) = g.white_player_id
        or (select auth.uid()) = g.black_player_id)
  )
);

revoke all on public.game_moves from anon, authenticated;
grant select on public.game_moves to authenticated;
revoke insert, update, delete on public.games from anon, authenticated;
revoke insert, update, delete on public.game_moves from anon, authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public' and tablename = 'game_moves'
     ) then
    alter publication supabase_realtime add table public.game_moves;
  end if;
end $$;
