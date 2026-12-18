import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { Chess } from "chess.js";

export const dynamic = "force-dynamic";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLIC_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const INITIAL_FEN = new Chess().fen();
const TIME_CONTROLS: Record<string, { ms: number; increment: number }> = {
  "1+0": { ms: 60_000, increment: 0 },
  "3+0": { ms: 180_000, increment: 0 },
  "3+2": { ms: 180_000, increment: 2_000 },
  "5+0": { ms: 300_000, increment: 0 },
  "10+0": { ms: 600_000, increment: 0 },
  "15+10": { ms: 900_000, increment: 10_000 },
};

function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

async function clients() {
  if (!SUPABASE_URL || !PUBLIC_KEY || !SECRET_KEY) throw new Error("PvP server configuration is incomplete.");
  const cookieStore = await cookies();
  const userClient = createServerClient(SUPABASE_URL, PUBLIC_KEY, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll(values: { name: string; value: string; options: unknown }[]) {
        try { values.forEach(({ name, value, options }) => cookieStore.set(name, value, options as Parameters<typeof cookieStore.set>[2])); } catch { /* Server component cookie writes may be unavailable. */ }
      },
    },
  });
  const { data: { user }, error } = await userClient.auth.getUser();
  if (error || !user) throw new Error("Sign in to play online.");
  const admin = createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return { user, admin };
}

export async function GET(request: NextRequest) {
  try {
    const { user, admin } = await clients();
    const view = request.nextUrl.searchParams.get("view") || "challenges";
    if (view === "challenges") {
      const { data, error } = await admin.from("challenges").select("id,challenger_id,challenged_id,status,time_control,rated,created_at,expires_at,game_id")
        .or(`challenger_id.eq.${user.id},challenged_id.eq.${user.id}`).in("status", ["pending", "accepted"]).order("created_at", { ascending: false }).limit(50);
      if (error) { console.error("[pvp] challenge list query failed", { code: error.code, message: error.message, details: error.details, hint: error.hint }); return jsonError("Could not load challenges.", 500); }
      const ids = [...new Set((data || []).map((c) => c.challenger_id === user.id ? c.challenged_id : c.challenger_id))];
      const { data: profiles } = ids.length ? await admin.from("profiles").select("id,username,display_name,avatar_url").in("id", ids) : { data: [] };
      const byId = new Map((profiles || []).map((p) => [p.id, p]));
      return NextResponse.json({ challenges: (data || []).map((c) => ({ ...c, opponent: byId.get(c.challenger_id === user.id ? c.challenged_id : c.challenger_id) || null, incoming: c.challenged_id === user.id })) });
    }
    if (view === "game") {
      const gameId = request.nextUrl.searchParams.get("game_id");
      if (!gameId) return jsonError("Missing game id.");
      const { error: timeoutError } = await admin.rpc("settle_chess_timeout", { p_game_id: gameId, p_actor_id: user.id });
      if (timeoutError) console.error("[pvp] timeout settlement check failed", { code: timeoutError.code, message: timeoutError.message });
      const { data: game, error } = await admin.from("games").select("*").eq("id", gameId).maybeSingle();
      if (error || !game || ![game.white_player_id, game.black_player_id].includes(user.id)) return jsonError("Game not found.", 404);
      const { data: moves } = await admin.from("game_moves").select("ply,player_id,san,uci,fen_after,played_at").eq("game_id", gameId).order("ply");
      const opponentId = game.white_player_id === user.id ? game.black_player_id : game.white_player_id;
      const { data: opponent } = await admin.from("profiles").select("id,username,display_name,avatar_url").eq("id", opponentId).maybeSingle();
      return NextResponse.json({ game, moves: moves || [], opponent, playerColor: game.white_player_id === user.id ? "white" : "black" });
    }
    return jsonError("Unknown PvP view.");
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Server error.", 401);
  }
}

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin) return jsonError("Cross-site request blocked.", 403);
    const { user, admin } = await clients();
    const body = await request.json();
    const action = String(body.action || "");

    if (action === "challenge") {
      const opponentUsername = String(body.username || "").trim().replace(/^@/, "").toLowerCase();
      const timeControl = String(body.time_control || "5+0");
      if (!/^[a-z0-9_]{3,24}$/.test(opponentUsername)) return jsonError("Enter a valid username.");
      if (!TIME_CONTROLS[timeControl]) return jsonError("Choose a supported time control.");
      const { data: opponent, error: opponentError } = await admin.from("profiles").select("id,username").ilike("username", opponentUsername).maybeSingle();
      if (opponentError) { console.error("[pvp] opponent lookup failed", { code: opponentError.code, message: opponentError.message, details: opponentError.details, hint: opponentError.hint }); return jsonError("Could not look up that player right now.", 500); }
      if (!opponent) return jsonError("Player not found. Check the exact username in their public profile.", 404);
      if (opponent.id === user.id) return jsonError("You cannot challenge yourself.");
      const now = new Date().toISOString();
      await admin.from("challenges").update({ status: "expired" }).eq("status", "pending").lte("expires_at", now);
      const { data: existing, error: existingError } = await admin.from("challenges").select("id")
        .eq("status", "pending").gt("expires_at", now)
        .or(`and(challenger_id.eq.${user.id},challenged_id.eq.${opponent.id}),and(challenger_id.eq.${opponent.id},challenged_id.eq.${user.id})`)
        .limit(1).maybeSingle();
      if (existingError) return jsonError("Could not check existing challenges. Please try again.", 500);
      if (existing) return jsonError("You already have a pending challenge with this player.");
      const { data, error } = await admin.from("challenges").insert({
        challenger_id: user.id, challenged_id: opponent.id, status: "pending",
        time_control: timeControl, rated: body.rated === true, expires_at: new Date(Date.now() + 10 * 60_000).toISOString(),
      }).select("id").single();
      if (error) {
        if (error.code === "23505") return jsonError("You already have a pending challenge with this player.", 409);
        console.error("[pvp] challenge insert failed", { code: error.code, message: error.message, details: error.details, hint: error.hint });
        return jsonError("Could not send challenge.", 500);
      }
      return NextResponse.json({ ok: true, challenge_id: data.id });
    }

    if (action === "cancel") {
      const challengeId = String(body.challenge_id || "");
      const { data: canceled, error: cancelError } = await admin.from("challenges")
        .update({ status: "cancelled" })
        .eq("id", challengeId).eq("challenger_id", user.id).eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .select("id").maybeSingle();
      if (cancelError) return jsonError("Could not cancel this challenge.", 500);
      if (!canceled) return jsonError("This challenge is no longer pending or cannot be canceled.", 409);
      return NextResponse.json({ ok: true, canceled: true });
    }

    if (action === "respond") {
      const challengeId = String(body.challenge_id || "");
      const accept = body.accept === true;
      const { data: challenge, error } = await admin.from("challenges").select("*").eq("id", challengeId).maybeSingle();
      if (error || !challenge) return jsonError("Challenge not found.", 404);
      if (challenge.challenged_id !== user.id || challenge.status !== "pending") return jsonError("This challenge cannot be answered.");
      if (new Date(challenge.expires_at).getTime() <= Date.now()) {
        await admin.from("challenges").update({ status: "expired" }).eq("id", challengeId);
        return jsonError("This challenge has expired.");
      }
      if (!accept) {
        const { error: declineError } = await admin.from("challenges").update({ status: "declined" }).eq("id", challengeId).eq("status", "pending");
        if (declineError) return jsonError("Could not decline challenge.", 500);
        return NextResponse.json({ ok: true, declined: true });
      }
      const clock = TIME_CONTROLS[challenge.time_control];
      if (!clock) return jsonError("This challenge uses an unsupported time control.");
      const { data: gameId, error: acceptError } = await admin.rpc("accept_chess_challenge", {
        p_challenge_id: challengeId, p_actor_id: user.id, p_initial_fen: INITIAL_FEN,
        p_initial_clock_ms: clock.ms, p_increment_ms: clock.increment,
      });
      if (acceptError) {
        console.error("[pvp] challenge acceptance failed", {
          code: acceptError.code, message: acceptError.message,
          details: acceptError.details, hint: acceptError.hint,
        });
        return jsonError("Could not start the match. Refresh the lobby and try again.", 409);
      }
      if (typeof gameId !== "string" || !/^[0-9a-f-]{36}$/i.test(gameId)) {
        console.error("[pvp] challenge acceptance returned an invalid game id", { gameId });
        return jsonError("The challenge was accepted, but the match link could not be created. Refresh your invitations.", 500);
      }
      return NextResponse.json({ ok: true, game_id: gameId });
    }

    if (action === "offer_draw") {
      const gameId = String(body.game_id || "");
      const { error: timeoutError } = await admin.rpc("settle_chess_timeout", { p_game_id: gameId, p_actor_id: user.id });
      if (timeoutError) return jsonError("Could not verify the game clock. Refresh and try again.", 409);
      const { data, error } = await admin.rpc("offer_chess_draw", { p_game_id: gameId, p_actor_id: user.id });
      if (error) return jsonError(error.message, 409);
      return NextResponse.json({ ok: true, status: data });
    }

    if (action === "respond_draw") {
      const gameId = String(body.game_id || "");
      const accept = body.accept === true;
      const { error: timeoutError } = await admin.rpc("settle_chess_timeout", { p_game_id: gameId, p_actor_id: user.id });
      if (timeoutError) return jsonError("Could not verify the game clock. Refresh and try again.", 409);
      const { data, error } = await admin.rpc("respond_chess_draw", { p_game_id: gameId, p_actor_id: user.id, p_accept: accept });
      if (error) return jsonError(error.message, 409);
      return NextResponse.json({ ok: true, status: data });
    }

    if (action === "move") {
      const gameId = String(body.game_id || "");
      const from = String(body.from || "");
      const to = String(body.to || "");
      const promotion = String(body.promotion || "q");
      const expectedVersion = Number(body.state_version);
      if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to) || !["q","r","b","n"].includes(promotion)) return jsonError("Invalid move.");
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) return jsonError("Refresh the game and try again.");
      const { data: game, error } = await admin.from("games").select("*").eq("id", gameId).maybeSingle();
      if (error || !game || ![game.white_player_id, game.black_player_id].includes(user.id)) return jsonError("Game not found.", 404);
      if (game.status !== "in_progress") return jsonError("This game has ended.");
      if (Number(game.state_version) !== expectedVersion) return jsonError("The board has changed. Refreshing the game is required.", 409);
      const chess = new Chess(game.current_fen || INITIAL_FEN);
      const isWhiteTurn = chess.turn() === "w";
      const expectedPlayer = isWhiteTurn ? game.white_player_id : game.black_player_id;
      if (expectedPlayer !== user.id) return jsonError("It is not your turn.", 409);

      let whiteClock = game.white_clock_ms == null ? null : Number(game.white_clock_ms);
      let blackClock = game.black_clock_ms == null ? null : Number(game.black_clock_ms);
      const now = Date.now();
      if (whiteClock !== null && blackClock !== null && game.last_move_at) {
        const elapsed = Math.max(0, now - new Date(game.last_move_at).getTime());
        if (isWhiteTurn) whiteClock -= elapsed; else blackClock -= elapsed;
        if ((isWhiteTurn ? whiteClock : blackClock) <= 0) {
          await admin.rpc("settle_chess_timeout", { p_game_id: gameId, p_actor_id: user.id });
          return jsonError("Your clock has expired. The game has been recorded as a timeout.", 409);
        }
      }
      let move: ReturnType<Chess["move"]>;
      try { move = chess.move({ from, to, promotion }); } catch { return jsonError("That is not a legal chess move."); }
      if (!move) return jsonError("That is not a legal chess move.");
      if (whiteClock !== null && blackClock !== null) {
        if (isWhiteTurn) whiteClock += Number(game.increment_ms || 0);
        else blackClock += Number(game.increment_ms || 0);
      }
      const { data: oldMoves } = await admin.from("game_moves").select("uci").eq("game_id", gameId).order("ply");
      const replay = new Chess();
      for (const item of oldMoves || []) replay.move({ from: item.uci.slice(0,2), to: item.uci.slice(2,4), promotion: item.uci[4] || "q" });
      replay.move({ from, to, promotion });
      const pgn = replay.pgn();
      const result = chess.isCheckmate() ? (isWhiteTurn ? "1-0" : "0-1") :
        chess.isDraw() ? "1/2-1/2" : null;
      const termination = chess.isCheckmate() ? "checkmate" :
        chess.isStalemate() ? "stalemate" :
        chess.isThreefoldRepetition() ? "threefold_repetition" :
        chess.isInsufficientMaterial() ? "insufficient_material" :
        chess.isDraw() ? "draw" : null;
      const { data: version, error: moveError } = await admin.rpc("commit_chess_move", {
        p_game_id: gameId, p_actor_id: user.id, p_expected_version: expectedVersion,
        p_expected_ply: Number(game.ply_count), p_san: move.san,
        p_uci: from + to + (move.promotion || ""), p_fen_after: chess.fen(), p_pgn: pgn,
        p_white_clock_ms: whiteClock ?? 0, p_black_clock_ms: blackClock ?? 0,
        p_result: result, p_termination: termination,
      });
      if (moveError) return jsonError(moveError.message, 409);
      if (Number(version) === -1) {
        return jsonError("Your clock expired before the move was committed. The game has been recorded as a timeout.", 409);
      }
      return NextResponse.json({ ok: true, state_version: version, fen: chess.fen(), san: move.san, result, termination });
    }

    if (action === "resign") {
      const { error } = await admin.rpc("resign_chess_game", { p_game_id: String(body.game_id || ""), p_actor_id: user.id });
      if (error) return jsonError(error.message, 409);
      return NextResponse.json({ ok: true });
    }
    return jsonError("Unknown PvP action.");
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Server error.", 500);
  }
}
