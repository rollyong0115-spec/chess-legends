"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Chess, type Square } from "chess.js";
import { Chessboard, type PieceDropHandlerArgs } from "react-chessboard";
import { supabase } from "@/lib/supabase";

type GameState = {
  game: { id: string; white_player_id: string; black_player_id: string; status: string; result: string | null; current_fen: string; ply_count: number; white_clock_ms: number | null; black_clock_ms: number | null; increment_ms: number; last_move_at: string | null; state_version: number; termination: string | null; draw_offer_by: string | null; pgn: string | null };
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
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [sideTab, setSideTab] = useState<"moves" | "chat" | "info">("moves");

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

  async function submitMove(from: Square, to: Square) {
    if (!state || !active || !isMyTurn || busy) return;
    setBusy(true);
    setSelectedSquare(null);
    try {
      const response = await fetch("/api/pvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "move", game_id: gameId, from, to, state_version: state.game.state_version }) });
      const payload = await response.json();
      if (!response.ok) setNotice(payload.error || "Move rejected.");
      else setNotice("Played " + payload.san + ".");
      await refresh();
    } catch { setNotice("Connection lost. Your move was not confirmed."); await refresh(); }
    finally { setBusy(false); }
  }

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare || !state || !active || !isMyTurn || busy) return false;
    const legal = chess.moves({ square: sourceSquare as Square, verbose: true }).some((move) => move.to === targetSquare);
    if (!legal) return false;
    void submitMove(sourceSquare as Square, targetSquare as Square);
    return true;
  }

  function onSquareClick({ square }: { square: string }) {
    if (!state || !active || !isMyTurn || busy) return;
    const clicked = square as Square;
    if (selectedSquare) {
      const targetMove = chess.moves({ square: selectedSquare, verbose: true }).find((move) => move.to === clicked);
      if (targetMove) { void submitMove(selectedSquare, clicked); return; }
    }
    const piece = chess.get(clicked);
    const ownColor = state.playerColor === "white" ? "w" : "b";
    setSelectedSquare(piece?.color === ownColor ? clicked : null);
  }

  const legalTargets = selectedSquare ? chess.moves({ square: selectedSquare, verbose: true }) : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  const previousMoves = chess.history({ verbose: true });
  const previousMove = previousMoves[previousMoves.length - 1];
  if (previousMove) {
    squareStyles[previousMove.from] = { backgroundColor: "rgba(215,181,109,.38)" };
    squareStyles[previousMove.to] = { backgroundColor: "rgba(215,181,109,.58)" };
  }
  if (selectedSquare) squareStyles[selectedSquare] = { boxShadow: "inset 0 0 0 4px rgba(215,181,109,.95)" };
  for (const move of legalTargets) {
    squareStyles[move.to] = move.captured
      ? { boxShadow: "inset 0 0 0 5px rgba(35,25,15,.48), inset 0 0 0 8px rgba(215,181,109,.92)", borderRadius: "50%" }
      : { backgroundImage: "radial-gradient(circle, rgba(35,25,15,.42) 0 17%, transparent 19%)" };
  }
  const checkedKing = chess.isCheck()
    ? chess.board().flat().find((piece) => piece?.type === "k" && piece.color === chess.turn())?.square
    : undefined;
  if (checkedKing) {
    squareStyles[checkedKing] = {
      backgroundColor: "rgba(190,42,42,.58)",
      boxShadow: "inset 0 0 0 4px rgba(145,20,20,.9), 0 0 22px rgba(220,45,45,.55)",
    };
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

  async function drawAction(accept?: boolean) {
    if (!state || busy) return;
    setBusy(true);
    try {
      const response = await fetch("/api/pvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(accept === undefined
          ? { action: "offer_draw", game_id: gameId }
          : { action: "respond_draw", game_id: gameId, accept }),
      });
      const payload = await response.json();
      if (!response.ok) setNotice(payload.error || "Could not update the draw offer.");
      else setNotice(payload.status === "offered" ? "Draw offered to your opponent."
        : payload.status === "withdrawn" ? "Your draw offer was withdrawn."
        : payload.status === "accepted" ? "Draw agreed. The game is complete."
        : "Draw offer declined.");
      await refresh();
    } catch {
      setNotice("Connection lost. Refreshing the match state.");
      await refresh();
    } finally { setBusy(false); }
  }

  function downloadPgn() {
    if (!state) return;
    const replay = new Chess();
    for (const move of state.moves) {
      replay.move({
        from: move.uci.slice(0, 2) as Square,
        to: move.uci.slice(2, 4) as Square,
        promotion: move.uci[4] || "q",
      });
    }
    const result = state.game.result || "*";
    replay.header("Event", "Chess Legends Online");
    replay.header("Result", result);
    replay.header("White", state.playerColor === "white" ? "You" : opponentName);
    replay.header("Black", state.playerColor === "black" ? "You" : opponentName);
    const pgn = replay.pgn();
    const url = URL.createObjectURL(new Blob([pgn], { type: "application/x-chess-pgn;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "chess-legends-" + gameId + ".pgn";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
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
    squareStyles,
    onSquareClick,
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
            <nav className="arena-top-tabs" aria-label="Online play navigation">
              <Link className="active" href="/play/online"><span>◉</span> PLAY</Link>
              <Link href="/play/online"><span>＋</span> NEW GAME</Link>
              <Link href="/dashboard"><span>▤</span> GAMES</Link>
              <Link href="/players"><span>♟</span> PLAYERS</Link>
            </nav>
            <div className="arena-panel">
              <div className="arena-panel-tabs" role="tablist" aria-label="Match details">
                <button type="button" role="tab" aria-selected={sideTab === "moves"} className={sideTab === "moves" ? "active" : ""} onClick={() => setSideTab("moves")}>MOVES</button>
                <button type="button" role="tab" aria-selected={sideTab === "chat"} className={sideTab === "chat" ? "active" : ""} onClick={() => setSideTab("chat")}>CHAT</button>
                <button type="button" role="tab" aria-selected={sideTab === "info"} className={sideTab === "info" ? "active" : ""} onClick={() => setSideTab("info")}>INFO</button>
              </div>
              {sideTab === "moves" && <section className="arena-tab-content">
                <div className="section-kicker">MOVE LIST</div>
                <div className="arena-move-table">{Array.from({ length: Math.ceil(state.moves.length / 2) }, (_, index) => {
                  const white = state.moves[index * 2];
                  const black = state.moves[index * 2 + 1];
                  return <div className="arena-move-row" key={index}><small>{index + 1}.</small><span>{white?.san || "—"}</span><span>{black?.san || ""}</span></div>;
                })}</div>
                {!state.moves.length && <p className="arena-empty">The game begins with White&apos;s first move.</p>}
              </section>}
              {sideTab === "chat" && <section className="arena-tab-content arena-chat-placeholder"><div className="section-kicker">MATCH CHAT</div><p>In-game chat is not connected yet. Your clan chat and direct messages remain available in Community.</p><Link href="/friends">OPEN MESSAGES ↗</Link></section>}
              {sideTab === "info" && <section className="arena-tab-content">
                <div className="section-kicker">MATCH INFORMATION</div>
                <dl className="arena-info-list"><div><dt>YOUR COLOR</dt><dd>{state.playerColor.toUpperCase()}</dd></div><div><dt>OPPONENT</dt><dd>{opponentName}</dd></div><div><dt>STATUS</dt><dd>{active ? (isMyTurn ? "YOUR TURN" : "OPPONENT'S TURN") : "COMPLETED"}</dd></div><div><dt>TIME CONTROL</dt><dd>{clockLabel(state.game.white_clock_ms)} start · +{Math.round(state.game.increment_ms / 1000)}s</dd></div></dl>
              </section>}
            </div>
            <div className="arena-status-card">
              <span className="section-kicker">MATCH STATUS</span>
              <strong>{!active ? "GAME OVER" : isMyTurn ? "YOUR MOVE" : "OPPONENT'S MOVE"}</strong>
              <p>{notice}</p>
            </div>
            <div className="online-game-actions arena-actions">
              {active && !state.game.draw_offer_by && <button className="button secondary" disabled={busy} onClick={() => void drawAction()}>½ OFFER DRAW</button>}
              {active && state.game.draw_offer_by === state.game.white_player_id && state.playerColor === "white" && <button className="button secondary" disabled={busy} onClick={() => void drawAction()}>WITHDRAW DRAW</button>}
              {active && state.game.draw_offer_by === state.game.black_player_id && state.playerColor === "black" && <button className="button secondary" disabled={busy} onClick={() => void drawAction()}>WITHDRAW DRAW</button>}
              {active && state.game.draw_offer_by && state.game.draw_offer_by !== (state.playerColor === "white" ? state.game.white_player_id : state.game.black_player_id) && <>
                <button className="button primary" disabled={busy} onClick={() => void drawAction(true)}>ACCEPT DRAW</button>
                <button className="button secondary" disabled={busy} onClick={() => void drawAction(false)}>DECLINE DRAW</button>
              </>}
              {active && <button className="button secondary" disabled={busy} onClick={() => void resign()}>⚑ RESIGN</button>}
              {!active && <Link className="button primary" href={"/play/online/" + gameId + "/replay"}>▶ REVIEW GAME</Link>}
              {!active && <button className="button secondary" onClick={downloadPgn}>↓ DOWNLOAD PGN</button>}
              <Link className="button primary" href="/play/online">NEW MATCH</Link>
            </div>
            {active && state.game.draw_offer_by && <p className="online-result">{state.game.draw_offer_by === (state.playerColor === "white" ? state.game.white_player_id : state.game.black_player_id) ? "You offered a draw. Waiting for your opponent." : "Your opponent has offered a draw."}</p>}
            {!active && <p className="online-result">Result: {state.game.result || "—"} · {state.game.termination || "completed"}</p>}
          </aside>
        </div>
      </> : <p className="online-game-status">{notice}</p>}
    </main>
  );
}
