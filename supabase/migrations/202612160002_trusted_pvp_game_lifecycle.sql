-- Trusted PvP lifecycle functions. Applied to Supabase project yxhzyzckfuqzpihlbxrk.
create or replace function private.accept_chess_challenge(
 p_challenge_id uuid,p_actor_id uuid,p_initial_fen text,p_initial_clock_ms bigint,p_increment_ms integer
) returns uuid language plpgsql security definer set search_path='' as $$
declare v_challenge public.challenges%rowtype; v_game_id uuid;
begin
 select * into v_challenge from public.challenges where id=p_challenge_id for update;
 if not found then raise exception 'Challenge not found'; end if;
 if v_challenge.challenged_id<>p_actor_id then raise exception 'Only the invited player can accept'; end if;
 if v_challenge.status<>'pending' then raise exception 'Challenge is no longer pending'; end if;
 if v_challenge.expires_at<=now() then update public.challenges set status='expired' where id=p_challenge_id; raise exception 'Challenge expired'; end if;
 if p_initial_clock_ms<0 or p_increment_ms<0 then raise exception 'Invalid clock settings'; end if;
 insert into public.games(white_player_id,black_player_id,status,time_control,rated,current_fen,ply_count,white_clock_ms,black_clock_ms,increment_ms,last_move_at,state_version)
 values(v_challenge.challenger_id,v_challenge.challenged_id,'in_progress',v_challenge.time_control,v_challenge.rated,p_initial_fen,0,
 case when p_initial_clock_ms=0 then null else p_initial_clock_ms end,
 case when p_initial_clock_ms=0 then null else p_initial_clock_ms end,p_increment_ms,now(),0)
 returning id into v_game_id;
 update public.challenges set status='accepted' where id=p_challenge_id;
 return v_game_id;
end; $$;

create or replace function private.commit_chess_move(
 p_game_id uuid,p_actor_id uuid,p_expected_version bigint,p_expected_ply integer,p_san text,p_uci text,p_fen_after text,p_pgn text,
 p_white_clock_ms bigint,p_black_clock_ms bigint,p_result text default null,p_termination text default null
) returns bigint language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype; v_new_version bigint; v_expected_player uuid;
begin
 select * into v_game from public.games where id=p_game_id for update;
 if not found then raise exception 'Game not found'; end if;
 if v_game.status<>'in_progress' then raise exception 'Game is not active'; end if;
 if v_game.state_version<>p_expected_version or v_game.ply_count<>p_expected_ply then raise exception 'Game state changed; refresh the board'; end if;
 v_expected_player:=case when mod(v_game.ply_count,2)=0 then v_game.white_player_id else v_game.black_player_id end;
 if p_actor_id<>v_expected_player then raise exception 'It is not your turn'; end if;
 if p_white_clock_ms<0 or p_black_clock_ms<0 then raise exception 'Invalid clock'; end if;
 if p_result is not null and p_result not in ('1-0','0-1','1/2-1/2') then raise exception 'Invalid game result'; end if;
 update public.games set current_fen=p_fen_after,ply_count=v_game.ply_count+1,pgn=p_pgn,
 white_clock_ms=case when v_game.white_clock_ms is null then null else p_white_clock_ms end,
 black_clock_ms=case when v_game.black_clock_ms is null then null else p_black_clock_ms end,
 last_move_at=now(),state_version=v_game.state_version+1,
 status=case when p_result is null then 'in_progress' else 'completed' end,result=p_result,termination=p_termination,
 completed_at=case when p_result is null then null else now() end
 where id=p_game_id returning state_version into v_new_version;
 insert into public.game_moves(game_id,ply,player_id,san,uci,fen_after) values(p_game_id,v_game.ply_count+1,p_actor_id,p_san,p_uci,p_fen_after);
 return v_new_version;
end; $$;

create or replace function private.resign_chess_game(p_game_id uuid,p_actor_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_game public.games%rowtype;
begin
 select * into v_game from public.games where id=p_game_id for update;
 if not found then raise exception 'Game not found'; end if;
 if v_game.status<>'in_progress' then raise exception 'Game is not active'; end if;
 if p_actor_id=v_game.white_player_id then
  update public.games set status='completed',result='0-1',termination='resignation',completed_at=now(),state_version=state_version+1 where id=p_game_id;
 elsif p_actor_id=v_game.black_player_id then
  update public.games set status='completed',result='1-0',termination='resignation',completed_at=now(),state_version=state_version+1 where id=p_game_id;
 else raise exception 'You are not a player in this game'; end if;
end; $$;

revoke all on function private.accept_chess_challenge(uuid,uuid,text,bigint,integer) from public,anon,authenticated;
revoke all on function private.commit_chess_move(uuid,uuid,bigint,integer,text,text,text,text,bigint,bigint,text,text) from public,anon,authenticated;
revoke all on function private.resign_chess_game(uuid,uuid) from public,anon,authenticated;
grant execute on function private.accept_chess_challenge(uuid,uuid,text,bigint,integer) to service_role;
grant execute on function private.commit_chess_move(uuid,uuid,bigint,integer,text,text,text,text,bigint,bigint,text,text) to service_role;
grant execute on function private.resign_chess_game(uuid,uuid) to service_role;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='games') then
 alter publication supabase_realtime add table public.games;
 end if;
end $$;
