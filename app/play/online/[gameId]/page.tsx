"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Chess } from "chess.js";
import { Chessboard, type PieceDropHandlerArgs } from "react-chessboard";
import { supabase } from "@/lib/supabase";

type GameState = {
  game: { id: string; white_player_id: string; black_player_id: string; status: string; result: string | null; current_fen: string; ply_count: number; white_clock_ms: number | null; black_clock_ms: number | null; increment_ms: number; last_move_at: string | null; state_version: number; termination: string | null };
  moves: { ply: number; san: string; player_id: string; uci: string }[];
  opponent: { username: string; display_name: string | null; avatar_url: string | null } | null;
  playerColor: "white" | "black";
};

function clockLabel(ms: number | null) {
  if (ms === null) return "—";
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

export default function OnlineGamePage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;
  const [state, setState] = useState<GameState | null>(null);
  const [notice, setNotice] = useState("Connecting to your match…");
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(Date.now());
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const timeoutCheckRef = useRef(false);
  const [isBoardFullscreen, setIsBoardFullscreen] = useState(false);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/pvp?view=game&game_id=" + encodeURIComponent(gameId), { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) { setNotice(payload.error || "Unable to load this match."); return; }
    setState(payload);
    setNotice(payload.game.status === "in_progress" ? "Connected · moves are validated by Chess Legends servers." : "This match has finished.");
  }, [gameId]);

  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 5000); return () => window.clearInterval(timer); }, [refresh]);
  useEffect(() => {
    const handleFullscreenChange = () => setIsBoardFullscreen(document.fullscreenElement === boardWrapRef.current);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const channel = client.channel("pvp-game-" + gameId)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "games", filter: "id=eq." + gameId }, () => void refresh())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "game_moves", filter: "game_id=eq." + gameId }, () => void refresh())
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [gameId, refresh]);

  const chess = useMemo(() => {
    try { return new Chess(state?.game.current_fen || undefined); } catch { return new Chess(); }
  }, [state?.game.current_fen]);
  const isMyTurn = state ? chess.turn() === (state.playerColor === "white" ? "w" : "b") : false;
  const active = state?.game.status === "in_progress";
  const whiteClock = state?.game.white_clock_ms == null ? null : Number(state.game.white_clock_ms) - (active && chess.turn() === "w" && state.game.last_move_at ? tick - new Date(state.game.last_move_at).getTime() : 0);
  const blackClock = state?.game.black_clock_ms == null ? null : Number(state.game.black_clock_ms) - (active && chess.turn() === "b" && state.game.last_move_at ? tick - new Date(state.game.last_move_at).getTime() : 0);
  const myClock = state ? (state.playerColor === "white" ? whiteClock : blackClock) : null;
  const opponentClock = state ? (state.playerColor === "white" ? blackClock : whiteClock) : null;
  const opponentName = state?.opponent?.display_name || state?.opponent?.username || "OPPONENT";
  const opponentInitial = opponentName.slice(0, 1).toUpperCase();
  const isMyClockRunning = Boolean(active && isMyTurn);
  const isOpponentClockRunning = Boolean(active && !isMyTurn);

  useEffect(() => {
    const runningClock = chess.turn() === "w" ? whiteClock : blackClock;
    if (!active || runningClock === null || runningClock > 0 || timeoutCheckRef.current) return;
    timeoutCheckRef.current = true;
    void refresh().finally(() => { timeoutCheckRef.current = false; });
  }, [active, blackClock, chess, refresh, whiteClock]);

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!state || !targetSquare || !active || !isMyTurn || busy) return false;
    setBusy(true);
    void (async () => {
      try {
        const response = await fetch("/api/pvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "move", game_id: gameId, from: sourceSquare, to: targetSquare, state_version: state.game.state_version }) });
        const payload = await response.json();
        if (!response.ok) setNotice(payload.error || "Move rejected.");
        else setNotice("Played " + payload.san + ".");
        await refresh();
      } catch { setNotice("Connection lost. Your move was not confirmed."); await refresh(); }
      finally { setBusy(false); }
    })();
    return true;
  }

  async function toggleBoardFullscreen() {
    const boardElement = boardWrapRef.current;
    if (!boardElement) return;
    try {
      if (document.fullscreenElement === boardElement) await document.exitFullscreen();
      else await boardElement.requestFullscreen();
    } catch {
      setNotice("Full-screen mode is unavailable in this browser. You can still use the larger board.");
    }
  }

  async function resign() {
    if (!window.confirm("Resign this game?")) return;
    setBusy(true);
    const response = await fetch("/api/pvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "resign", game_id: gameId }) });
    const payload = await response.json();
    setNotice(response.ok ? "You resigned." : payload.error || "Could not resign.");
    await refresh();
    setBusy(false);
  }

  const options = {
    id: "chess-legends-online-" + gameId,
    position: state?.game.current_fen || "start",
    boardOrientation: state?.playerColor || "white",
    allowDragging: Boolean(active && isMyTurn && !busy),
    showNotation: true,
    showAnimations: true,
    animationDurationInMs: 140,
    boardStyle: { borderRadius: "3px", border: "5px solid #302719", boxShadow: "0 18px 55px rgba(0,0,0,.48)", overflow: "hidden" as const, width: "100%" },
    lightSquareStyle: { backgroundColor: "#eadcc4" },
    darkSquareStyle: { backgroundColor: "#9b7656" },
    onPieceDrop,
  };

  return (
    <main className="page-shell online-game-page online-arena-page">
      <div className="section-kicker">CHESS LEGENDS · LIVE PVP</div>
      <h1>THE <em>ARENA.</em></h1>
      {state ? <>
        <div className="online-arena-layout">
          <section className="online-arena-main">
            <div className={`online-player-strip opponent-strip ${isOpponentClockRunning ? "clock-active" : ""}`}>
              <div className="online-player-avatar">{opponentInitial}</div>
              <div className="online-player-identity"><small>OPPONENT · {state.playerColor === "white" ? "BLACK" : "WHITE"}</small><strong>{opponentName}</strong></div>
              <div className="online-player-clock"><small>{isOpponentClockRunning ? "THINKING" : "CLOCK"}</small><b>{clockLabel(opponentClock)}</b></div>
            </div>
            <div className="online-board-toolbar"><span>LIVE BOARD</span><button className="button secondary" type="button" onClick={() => void toggleBoardFullscreen()}>{isBoardFullscreen ? "EXIT FULL SCREEN" : "EXPAND BOARD ⛶"}</button></div>
            <div className="online-board-wrap" ref={boardWrapRef}><Chessboard options={options} /></div>
            <div className={`online-player-strip my-strip ${isMyClockRunning ? "clock-active" : ""}`}>
              <div className="online-player-avatar you-avatar">♟</div>
              <div className="online-player-identity"><small>YOU · {state.playerColor.toUpperCase()}</small><strong>YOUR SIDE</strong></div>
              <div className="online-player-clock"><small>{isMyClockRunning ? "YOUR TURN" : "CLOCK"}</small><b>{clockLabel(myClock)}</b></div>
            </div>
          </section>
          <aside className="online-arena-sidebar">
            <div className="arena-status-card">
              <span className="section-kicker">MATCH STATUS</span>
              <strong>{!active ? "GAME OVER" : isMyTurn ? "YOUR MOVE" : "OPPONENT'S MOVE"}</strong>
              <p>{notice}</p>
              <div className="arena-status-meta"><span>TIME CONTROL</span><b>{state.game.increment_ms ? `+ ${Math.round(state.game.increment_ms / 1000)} SEC INCREMENT` : "STANDARD CLOCK"}</b></div>
            </div>
            <section className="online-move-list arena-move-list"><div className="section-kicker">MOVE HISTORY</div><div className="arena-moves">{state.moves.length ? state.moves.map((move) => <span key={move.ply}><small>{Math.ceil(move.ply / 2)}.</small> {move.san}</span>) : <p>The opening move is waiting. Make your move!</p>}</div></section>
            <div className="online-game-actions arena-actions">{active && <button className="button secondary" disabled={busy} onClick={() => void resign()}>RESIGN</button>}<Link className="button primary" href="/play/online">BACK TO LOBBY</Link></div>
            {!active && <p className="online-result">Result: {state.game.result || "—"} · {state.game.termination || "completed"}</p>}
          </aside>
        </div>
      </> : <p className="online-game-status">{notice}</p>}
    </main>
  );
}
