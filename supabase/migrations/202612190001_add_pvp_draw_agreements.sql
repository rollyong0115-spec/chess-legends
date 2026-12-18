-- Phase 3B: server-authoritative draw offers for live PvP games.
alter table public.games
  add column if not exists draw_offer_by uuid references public.profiles(id) on delete set null,
  add column if not exists draw_offered_at timestamptz;

create or replace function private.offer_chess_draw(p_game_id uuid, p_actor_id uuid)
returns text
language plpgsql
security definer
set search_path=''
as $$
declare v_game public.games%rowtype;
begin
  select * into v_game from public.games where id=p_game_id for update;
  if not found then raise exception 'Game not found'; end if;
  if v_game.status <> 'in_progress' then raise exception 'This game has ended'; end if;
  if p_actor_id not in (v_game.white_player_id, v_game.black_player_id) then raise exception 'You are not a player in this game'; end if;

  if v_game.draw_offer_by is null then
    update public.games set draw_offer_by=p_actor_id, draw_offered_at=clock_timestamp(), state_version=state_version+1 where id=p_game_id;
    return 'offered';
  elsif v_game.draw_offer_by = p_actor_id then
    update public.games set draw_offer_by=null, draw_offered_at=null, state_version=state_version+1 where id=p_game_id;
    return 'withdrawn';
  else
    raise exception 'Your opponent has offered a draw. Accept or decline it.';
  end if;
end;
$$;

create or replace function private.respond_chess_draw(p_game_id uuid, p_actor_id uuid, p_accept boolean)
returns text
language plpgsql
security definer
set search_path=''
as $$
declare v_game public.games%rowtype;
begin
  select * into v_game from public.games where id=p_game_id for update;
  if not found then raise exception 'Game not found'; end if;
  if v_game.status <> 'in_progress' then raise exception 'This game has ended'; end if;
  if p_actor_id not in (v_game.white_player_id, v_game.black_player_id) then raise exception 'You are not a player in this game'; end if;
  if v_game.draw_offer_by is null then raise exception 'There is no draw offer to answer'; end if;
  if v_game.draw_offer_by = p_actor_id then raise exception 'You cannot answer your own draw offer'; end if;

  if p_accept then
    update public.games set status='completed', result='1/2-1/2', termination='agreement',
      completed_at=clock_timestamp(), draw_offer_by=null, draw_offered_at=null,
      state_version=state_version+1 where id=p_game_id;
    return 'accepted';
  else
    update public.games set draw_offer_by=null, draw_offered_at=null,
      state_version=state_version+1 where id=p_game_id;
    return 'declined';
  end if;
end;
$$;

create or replace function public.offer_chess_draw(p_game_id uuid, p_actor_id uuid)
returns text language sql security definer set search_path=''
as $$ select private.offer_chess_draw(p_game_id,p_actor_id); $$;

create or replace function public.respond_chess_draw(p_game_id uuid, p_actor_id uuid, p_accept boolean)
returns text language sql security definer set search_path=''
as $$ select private.respond_chess_draw(p_game_id,p_actor_id,p_accept); $$;

revoke all on function private.offer_chess_draw(uuid,uuid) from public,anon,authenticated;
revoke all on function private.respond_chess_draw(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function private.offer_chess_draw(uuid,uuid) to service_role;
grant execute on function private.respond_chess_draw(uuid,uuid,boolean) to service_role;
revoke all on function public.offer_chess_draw(uuid,uuid) from public,anon,authenticated;
revoke all on function public.respond_chess_draw(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.offer_chess_draw(uuid,uuid) to service_role;
grant execute on function public.respond_chess_draw(uuid,uuid,boolean) to service_role;
