create or replace function private.settle_chess_timeout(p_game_id uuid, p_actor_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game public.games%rowtype;
  v_white_turn boolean;
  v_clock bigint;
  v_elapsed bigint;
  v_result text;
begin
  select * into v_game from public.games where id = p_game_id for update;
  if not found then raise exception 'Game not found'; end if;
  if p_actor_id not in (v_game.white_player_id, v_game.black_player_id) then
    raise exception 'You are not a player in this game';
  end if;
  if v_game.status <> 'in_progress' or v_game.last_move_at is null then return false; end if;
  v_white_turn := mod(v_game.ply_count, 2) = 0;
  v_clock := case when v_white_turn then v_game.white_clock_ms else v_game.black_clock_ms end;
  if v_clock is null then return false; end if;
  v_elapsed := greatest(0, floor(extract(epoch from (now() - v_game.last_move_at)) * 1000)::bigint);
  if v_elapsed < v_clock then return false; end if;
  v_result := case when v_white_turn then '0-1' else '1-0' end;
  update public.games
  set status='completed', result=v_result, termination='timeout', completed_at=now(),
      white_clock_ms=case when v_white_turn then 0 else white_clock_ms end,
      black_clock_ms=case when v_white_turn then black_clock_ms else 0 end,
      state_version=state_version+1
  where id=p_game_id;
  return true;
end;
$$;
revoke all on function private.settle_chess_timeout(uuid,uuid) from public, anon, authenticated;
grant execute on function private.settle_chess_timeout(uuid,uuid) to service_role;
create or replace function public.settle_chess_timeout(p_game_id uuid, p_actor_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$ select private.settle_chess_timeout(p_game_id, p_actor_id); $$;
revoke all on function public.settle_chess_timeout(uuid,uuid) from public, anon, authenticated;
grant execute on function public.settle_chess_timeout(uuid,uuid) to service_role;
