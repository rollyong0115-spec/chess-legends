-- Restricted public RPC wrappers. Only the server's service_role can execute.
create or replace function public.accept_chess_challenge(p_challenge_id uuid,p_actor_id uuid,p_initial_fen text,p_initial_clock_ms bigint,p_increment_ms integer)
returns uuid language sql security invoker set search_path='' as $$ select private.accept_chess_challenge(p_challenge_id,p_actor_id,p_initial_fen,p_initial_clock_ms,p_increment_ms); $$;
create or replace function public.commit_chess_move(p_game_id uuid,p_actor_id uuid,p_expected_version bigint,p_expected_ply integer,p_san text,p_uci text,p_fen_after text,p_pgn text,p_white_clock_ms bigint,p_black_clock_ms bigint,p_result text default null,p_termination text default null)
returns bigint language sql security invoker set search_path='' as $$ select private.commit_chess_move(p_game_id,p_actor_id,p_expected_version,p_expected_ply,p_san,p_uci,p_fen_after,p_pgn,p_white_clock_ms,p_black_clock_ms,p_result,p_termination); $$;
create or replace function public.resign_chess_game(p_game_id uuid,p_actor_id uuid)
returns void language sql security invoker set search_path='' as $$ select private.resign_chess_game(p_game_id,p_actor_id); $$;
revoke all on function public.accept_chess_challenge(uuid,uuid,text,bigint,integer) from public,anon,authenticated;
revoke all on function public.commit_chess_move(uuid,uuid,bigint,integer,text,text,text,text,bigint,bigint,text,text) from public,anon,authenticated;
revoke all on function public.resign_chess_game(uuid,uuid) from public,anon,authenticated;
grant execute on function public.accept_chess_challenge(uuid,uuid,text,bigint,integer) to service_role;
grant execute on function public.commit_chess_move(uuid,uuid,bigint,integer,text,text,text,text,bigint,bigint,text,text) to service_role;
grant execute on function public.resign_chess_game(uuid,uuid) to service_role;
