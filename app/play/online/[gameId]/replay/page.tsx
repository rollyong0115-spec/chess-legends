"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Chess, type Square } from "chess.js";
import { Chessboard } from "react-chessboard";

type ReplayState = {
  game: {
    id: string;
    white_player_id: string;
    black_player_id: string;
    status: string;
    result: string | null;
    current_fen: string;
    time_control: string | null;
    rated: boolean;
    termination: string | null;
  };
  moves: { ply: number; san: string; uci: string; fen_after: string }[];
  opponent: { username: string; display_name: string | null; avatar_url: string | null } | null;
  playerColor: "white" | "black";
};

export default function GameReplayPage() {
  const params = useParams<{ gameId: string }>();
  const gameId = params.gameId;
  const [data, setData] = useState<ReplayState | null>(null);
  const [error, setError] = useState("");
  const [ply, setPly] = useState(0);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/pvp?view=game&game_id=" + encodeURIComponent(gameId), { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to load this game.");
      setData(payload);
      setPly(payload.moves.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load this game.");
    } finally {
      setLoading(false);
    }
  }, [gameId]);

  useEffect(() => { void load(); }, [load]);

  const replay = useMemo(() => {
    const chess = new Chess();
    if (!data) return { fen: chess.fen(), san: [] as string[], issue: "" };
    const san: string[] = [];
    let issue = "";
    for (const move of data.moves) {
      try {
        const played = chess.move({
          from: move.uci.slice(0, 2) as Square,
          to: move.uci.slice(2, 4) as Square,
          promotion: move.uci[4] || "q",
        });
        if (!played) { issue = "The saved move list contains an invalid move."; break; }
        san.push(played.san);
      } catch {
        issue = "The saved move list could not be replayed completely.";
        break;
      }
    }
    const position = new Chess();
    for (let index = 0; index < Math.min(ply, san.length); index++) {
      const move = data.moves[index];
      position.move({
        from: move.uci.slice(0, 2) as Square,
        to: move.uci.slice(2, 4) as Square,
        promotion: move.uci[4] || "q",
      });
    }
    return { fen: position.fen(), san, issue };
  }, [data, ply]);

  const moveRows = useMemo(() => {
    if (!data) return [];
    return Array.from({ length: Math.ceil(data.moves.length / 2) }, (_, index) => ({
      number: index + 1,
      white: data.moves[index * 2],
      black: data.moves[index * 2 + 1],
    }));
  }, [data]);

  function downloadPgn() {
    if (!data) return;
    const chess = new Chess();
    for (const move of data.moves) {
      chess.move({
        from: move.uci.slice(0, 2) as Square,
        to: move.uci.slice(2, 4) as Square,
        promotion: move.uci[4] || "q",
      });
    }
    chess.header("Event", "Chess Legends Online");
    chess.header("Result", data.game.result || "*");
    const blobUrl = URL.createObjectURL(new Blob([chess.pgn()], { type: "application/x-chess-pgn;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = blobUrl;
    anchor.download = "chess-legends-" + gameId + ".pgn";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(blobUrl);
  }

  const boardOptions = {
    id: "chess-legends-replay-" + gameId,
    position: replay.fen,
    boardOrientation: data?.playerColor || "white",
    allowDragging: false,
    showNotation: true,
    showAnimations: true,
    animationDurationInMs: 120,
    boardStyle: { borderRadius: "3px", border: "5px solid #302719", boxShadow: "0 18px 55px rgba(0,0,0,.38)", overflow: "hidden" as const, width: "100%" },
    lightSquareStyle: { backgroundColor: "#eadcc4" },
    darkSquareStyle: { backgroundColor: "#9b7656" },
  };

  return (
    <main className="page-shell online-game-page online-arena-page">
      <div className="section-kicker">CHESS LEGENDS · GAME ARCHIVE</div>
      <h1>MATCH <em>REPLAY.</em></h1>
      {loading ? <p className="online-game-status">Loading your game record…</p> : null}
      {!loading && error ? <section className="arena-status-card"><strong>REPLAY UNAVAILABLE</strong><p>{error}</p><Link className="button secondary" href="/dashboard">BACK TO DASHBOARD</Link></section> : null}
      {data ? <>
        <div className="arena-status-card" style={{ marginBottom: 18 }}>
          <span className="section-kicker">{data.game.rated ? "RATED MATCH" : "FRIENDLY MATCH"}</span>
          <strong>{data.game.result || data.game.status.replaceAll("_", " ").toUpperCase()}</strong>
          <p>{data.game.termination || "Match record"} · {data.game.time_control || "Standard"} · {data.moves.length} plies</p>
        </div>
        <div className="online-arena-layout">
          <section className="online-arena-main">
            <div className="online-board-toolbar"><span>POSITION {ply} / {data.moves.length}</span><span>{ply === 0 ? "START POSITION" : replay.san[ply - 1] || "POSITION"}</span></div>
            <div className="online-board-wrap"><Chessboard options={boardOptions} /></div>
            <div className="arena-panel" style={{ marginTop: 16, padding: 16 }}>
              <div className="online-game-actions arena-actions">
                <button className="button secondary" type="button" disabled={ply === 0} onClick={() => setPly(0)}>⏮ START</button>
                <button className="button secondary" type="button" disabled={ply === 0} onClick={() => setPly(value => Math.max(0, value - 1))}>← BACK</button>
                <button className="button primary" type="button" disabled={ply >= data.moves.length} onClick={() => setPly(value => Math.min(data.moves.length, value + 1))}>NEXT →</button>
                <button className="button secondary" type="button" disabled={ply >= data.moves.length} onClick={() => setPly(data.moves.length)}>END ⏭</button>
              </div>
              <label style={{ display: "block", marginTop: 18 }}>Move {ply} of {data.moves.length}
                <input aria-label="Replay move position" type="range" min="0" max={data.moves.length} value={ply} onChange={event => setPly(Number(event.target.value))} style={{ display: "block", width: "100%", accentColor: "#d7b56d" }} />
              </label>
              {replay.issue ? <p role="alert">{replay.issue}</p> : null}
            </div>
          </section>
          <aside className="online-arena-sidebar">
            <div className="arena-panel">
              <div className="arena-panel-tabs"><span className="active">MOVE HISTORY</span></div>
              <div className="arena-tab-content">
                <div className="arena-move-table">
                  {moveRows.map(row => <div className="arena-move-row" key={row.number}>
                    <small>{row.number}.</small>
                    <button type="button" aria-label={"Go to move " + row.number + " white"} onClick={() => setPly(row.number * 2 - 1)} style={{ background: ply === row.number * 2 - 1 ? "rgba(215,181,109,.22)" : "transparent", color: "inherit", border: 0, textAlign: "left", cursor: "pointer" }}>{row.white?.san || "—"}</button>
                    <button type="button" aria-label={"Go to move " + row.number + " black"} disabled={!row.black} onClick={() => setPly(row.number * 2)} style={{ background: ply === row.number * 2 ? "rgba(215,181,109,.22)" : "transparent", color: "inherit", border: 0, textAlign: "left", cursor: row.black ? "pointer" : "default" }}>{row.black?.san || ""}</button>
                  </div>)}
                </div>
                {!data.moves.length ? <p className="arena-empty">No moves were recorded in this game.</p> : null}
              </div>
            </div>
            <div className="online-game-actions arena-actions" style={{ marginTop: 16 }}>
              <button className="button secondary" type="button" onClick={downloadPgn}>↓ DOWNLOAD PGN</button>
              <Link className="button primary" href="/play/online">PLAY AGAIN</Link>
              <Link className="button secondary" href="/dashboard">DASHBOARD</Link>
            </div>
          </aside>
        </div>
      </> : null}
    </main>
  );
}
