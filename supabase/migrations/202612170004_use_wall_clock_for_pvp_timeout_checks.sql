-- Use actual wall-clock time after acquiring the row lock. PostgreSQL now()
-- is fixed at transaction start and can undercount time spent waiting for a lock.
create or replace function private.commit_chess_move(
  p_game_id uuid,p_actor_id uuid,p_expected_version bigint,p_expected_ply integer,
  p_san text,p_uci text,p_fen_after text,p_pgn text,
  p_white_clock_ms bigint,p_black_clock_ms bigint,
  p_result text default null,p_termination text default null
)
returns bigint language plpgsql security definer set search_path=''
as $$
declare
  v_game public.games%rowtype; v_new_version bigint; v_expected_player uuid;
  v_white_clock bigint; v_black_clock bigint; v_elapsed bigint; v_active_clock bigint; v_now timestamptz;
begin
  select * into v_game from public.games where id=p_game_id for update;
  if not found then raise exception 'Game not found'; end if;
  if v_game.status<>'in_progress' then raise exception 'Game is not active'; end if;
  if v_game.state_version<>p_expected_version or v_game.ply_count<>p_expected_ply then raise exception 'Game state changed; refresh the board'; end if;
  v_expected_player:=case when mod(v_game.ply_count,2)=0 then v_game.white_player_id else v_game.black_player_id end;
  if p_actor_id<>v_expected_player then raise exception 'It is not your turn'; end if;
  v_now:=clock_timestamp();
  if v_game.white_clock_ms is null or v_game.black_clock_ms is null then
    v_white_clock:=null; v_black_clock:=null;
  else
    v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_game.last_move_at))*1000)::bigint);
    v_active_clock:=case when mod(v_game.ply_count,2)=0 then v_game.white_clock_ms else v_game.black_clock_ms end;
    if v_elapsed>=v_active_clock then
      update public.games set status='completed',result=case when mod(v_game.ply_count,2)=0 then '0-1' else '1-0' end,
        termination='timeout',completed_at=v_now,
        white_clock_ms=case when mod(v_game.ply_count,2)=0 then 0 else white_clock_ms end,
        black_clock_ms=case when mod(v_game.ply_count,2)=1 then 0 else black_clock_ms end,
        state_version=state_version+1 where id=p_game_id;
      return -1;
    end if;
    v_white_clock:=v_game.white_clock_ms; v_black_clock:=v_game.black_clock_ms;
    if mod(v_game.ply_count,2)=0 then v_white_clock:=v_white_clock-v_elapsed+coalesce(v_game.increment_ms,0);
    else v_black_clock:=v_black_clock-v_elapsed+coalesce(v_game.increment_ms,0); end if;
  end if;
  if p_result is not null and p_result not in ('1-0','0-1','1/2-1/2') then raise exception 'Invalid game result'; end if;
  update public.games set current_fen=p_fen_after,ply_count=v_game.ply_count+1,pgn=p_pgn,
    white_clock_ms=v_white_clock,black_clock_ms=v_black_clock,last_move_at=v_now,state_version=v_game.state_version+1,
    status=case when p_result is null then 'in_progress' else 'completed' end,result=p_result,termination=p_termination,
    completed_at=case when p_result is null then null else v_now end
    where id=p_game_id returning state_version into v_new_version;
  insert into public.game_moves(game_id,ply,player_id,san,uci,fen_after)
    values(p_game_id,v_game.ply_count+1,p_actor_id,p_san,p_uci,p_fen_after);
  return v_new_version;
end;
$$;

create or replace function private.settle_chess_timeout(p_game_id uuid,p_actor_id uuid)
returns boolean language plpgsql security definer set search_path=''
as $$
declare
  v_game public.games%rowtype; v_white_turn boolean; v_clock bigint; v_elapsed bigint; v_result text; v_now timestamptz;
begin
  select * into v_game from public.games where id=p_game_id for update;
  if not found then raise exception 'Game not found'; end if;
  if p_actor_id not in (v_game.white_player_id,v_game.black_player_id) then raise exception 'You are not a player in this game'; end if;
  if v_game.status<>'in_progress' or v_game.last_move_at is null then return false; end if;
  v_now:=clock_timestamp();
  v_white_turn:=mod(v_game.ply_count,2)=0;
  v_clock:=case when v_white_turn then v_game.white_clock_ms else v_game.black_clock_ms end;
  if v_clock is null then return false; end if;
  v_elapsed:=greatest(0,floor(extract(epoch from (v_now-v_game.last_move_at))*1000)::bigint);
  if v_elapsed<v_clock then return false; end if;
  v_result:=case when v_white_turn then '0-1' else '1-0' end;
  update public.games set status='completed',result=v_result,termination='timeout',completed_at=v_now,
    white_clock_ms=case when v_white_turn then 0 else white_clock_ms end,
    black_clock_ms=case when v_white_turn then black_clock_ms else 0 end,state_version=state_version+1 where id=p_game_id;
  return true;
end;
$$;

revoke all on function private.commit_chess_move(uuid,uuid,bigint,integer,text,text,text,text,bigint,bigint,text,text) from public,anon,authenticated;
grant execute on function private.commit_chess_move(uuid,uuid,bigint,integer,text,text,text,text,bigint,bigint,text,text) to service_role;
revoke all on function private.settle_chess_timeout(uuid,uuid) from public,anon,authenticated;
grant execute on function private.settle_chess_timeout(uuid,uuid) to service_role;
