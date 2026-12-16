alter table public.challenges add column if not exists game_id uuid references public.games(id) on delete set null;
create index if not exists challenges_game_id_idx on public.challenges(game_id) where game_id is not null;
create or replace function private.accept_chess_challenge(p_challenge_id uuid,p_actor_id uuid,p_initial_fen text,p_initial_clock_ms bigint,p_increment_ms integer)
returns uuid language plpgsql security definer set search_path='' as $$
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
 update public.challenges set status='accepted',game_id=v_game_id where id=p_challenge_id;
 return v_game_id;
end; $$;
revoke all on function private.accept_chess_challenge(uuid,uuid,text,bigint,integer) from public,anon,authenticated;
grant execute on function private.accept_chess_challenge(uuid,uuid,text,bigint,integer) to service_role;