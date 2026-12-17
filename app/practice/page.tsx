"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chess, type Square } from "chess.js";
import { Chessboard, type PieceDropHandlerArgs } from "react-chessboard";
import { supabase } from "@/lib/supabase";

type Side = "w" | "b";
type Difficulty = "beginner" | "club" | "advanced";
type Experience = "complete_beginner" | "beginner" | "intermediate" | "advanced";
type TimeControl = "untimed" | "1+0" | "3+0" | "3+2" | "5+0" | "10+0" | "15+10";
type CoachHint = { san: string; instruction: string; explanation: string; from: Square; to: Square };

const EXPERIENCE_OPTIONS: { value: Experience; label: string; detail: string }[] = [
  { value: "complete_beginner", label: "Complete beginner", detail: "I've never played chess before." },
  { value: "beginner", label: "Beginner", detail: "I know the pieces, but I'm still learning." },
  { value: "intermediate", label: "Intermediate", detail: "I know the rules and some tactics." },
  { value: "advanced", label: "Advanced", detail: "I'm comfortable with strategy and analysis." },
];
const CLOCKS: Record<TimeControl, { minutes: number; increment: number; label: string }> = {
  untimed: { minutes: 0, increment: 0, label: "Untimed — learn at your pace" },
  "1+0": { minutes: 1, increment: 0, label: "Bullet · 1 min" },
  "3+0": { minutes: 3, increment: 0, label: "Blitz · 3 min" },
  "3+2": { minutes: 3, increment: 2, label: "Blitz · 3 min + 2 sec" },
  "5+0": { minutes: 5, increment: 0, label: "Blitz · 5 min" },
  "10+0": { minutes: 10, increment: 0, label: "Rapid · 10 min" },
  "15+10": { minutes: 15, increment: 10, label: "Rapid · 15 min + 10 sec" },
};
const VALUES: Record<string, number> = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };
const FULL_ENGINE_FILES = ["/stockfish/stockfish-19-single.js", "/stockfish/stockfish-19-single.wasm"];

function evaluate(game: Chess, aiSide: Side): number {
  if (game.isCheckmate()) return game.turn() === aiSide ? -100000 : 100000;
  if (game.isGameOver()) return 0;
  let score = 0;
  for (const row of game.board()) for (const piece of row) {
    if (piece) score += (VALUES[piece.type] ?? 0) * (piece.color === aiSide ? 1 : -1);
  }
  return score;
}

function minimax(game: Chess, depth: number, alpha: number, beta: number, aiSide: Side): number {
  if (depth <= 0 || game.isGameOver()) return evaluate(game, aiSide);
  const maximizing = game.turn() === aiSide;
  let best = maximizing ? -Infinity : Infinity;
  for (const candidate of game.moves({ verbose: true })) {
    game.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion ?? "q" });
    const score = minimax(game, depth - 1, alpha, beta, aiSide);
    game.undo();
    if (maximizing) { best = Math.max(best, score); alpha = Math.max(alpha, best); }
    else { best = Math.min(best, score); beta = Math.min(beta, best); }
    if (beta <= alpha) break;
  }
  return best;
}

function chooseComputerMove(fen: string, aiSide: Side, difficulty: Difficulty) {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;
  if (difficulty === "beginner") return moves[Math.floor(Math.random() * moves.length)] ?? null;
  const depth = difficulty === "club" ? 2 : 3;
  let bestMove = moves[0];
  let bestScore = -Infinity;
  for (const candidate of moves) {
    game.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion ?? "q" });
    const score = minimax(game, depth - 1, -Infinity, Infinity, aiSide);
    game.undo();
    if (score > bestScore) { bestScore = score; bestMove = candidate; }
  }
  return bestMove;
}

function formatClock(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000);
  const minutesPart = Math.floor(seconds / 60);
  const secondsPart = seconds % 60;
  return minutesPart + ":" + String(secondsPart).padStart(2, "0");
}

export default function PracticePage() {
  const game = useRef(new Chess());
  const [fen, setFen] = useState(game.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [humanSide, setHumanSide] = useState<Side>("w");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [experience, setExperience] = useState<Experience>("complete_beginner");
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [experienceMessage, setExperienceMessage] = useState("");
  const [timeControl, setTimeControl] = useState<TimeControl>("untimed");
  const [whiteMs, setWhiteMs] = useState(0);
  const [blackMs, setBlackMs] = useState(0);
  const [flaggedSide, setFlaggedSide] = useState<Side | null>(null);
  const [notice, setNotice] = useState("Your first game is ready. Drag a white piece to make your move.");
  const [thinking, setThinking] = useState(false);
  const [coachHint, setCoachHint] = useState<CoachHint | null>(null);
  const [coachLoading, setCoachLoading] = useState(false);
  const stockfishWorker = useRef<Worker | null>(null);
  const stockfishReady = useRef(false);
  const pendingEngineMove = useRef<{ fen: string; mover: Side } | null>(null);
  const [engineStatus, setEngineStatus] = useState("Loading Stockfish Lite…");
  const [engineMode, setEngineMode] = useState<"lite" | "full">("lite");
  const [fullDownloadBusy, setFullDownloadBusy] = useState(false);
  const [fullDownloadProgress, setFullDownloadProgress] = useState(0);
  const [fullEngineMessage, setFullEngineMessage] = useState("");
  const engineSettings = useRef({ timeControl, incrementMs: CLOCKS[timeControl].increment * 1000 });

  const turn = game.current.turn();
  const finished = game.current.isGameOver() || flaggedSide !== null;
  const orientation = aiEnabled ? (humanSide === "w" ? "white" : "black") : "white";
  const incrementMs = CLOCKS[timeControl].increment * 1000;
  const status = flaggedSide
    ? (flaggedSide === "w" ? "White" : "Black") + " ran out of time — " + (flaggedSide === "w" ? "Black" : "White") + " wins."
    : game.current.isGameOver()
      ? game.current.isCheckmate()
        ? "Checkmate — " + (turn === "w" ? "Black" : "White") + " wins."
        : game.current.isStalemate() ? "Draw — stalemate." : "Draw — the game is over."
      : thinking ? "Chess Legends AI is thinking…"
      : (turn === "w" ? "White" : "Black") + " to move" + (game.current.isCheck() ? " · Check" : "");

  useEffect(() => {
    engineSettings.current = { timeControl, incrementMs };
  }, [timeControl, incrementMs]);

  useEffect(() => {
    let alive = true;
    stockfishReady.current = false;
    pendingEngineMove.current = null;
    const workerUrl = engineMode === "full"
      ? "/stockfish/stockfish-19-single.js"
      : "/stockfish/stockfish-19-lite-single.js";
    setEngineStatus(engineMode === "full" ? "Loading Full Stockfish 19…" : "Loading Stockfish Lite 19…");
    const worker = new Worker(workerUrl);
    stockfishWorker.current = worker;
    worker.onmessage = (event: MessageEvent<string>) => {
      const line = String(event.data || "").trim();
      if (line === "uciok") worker.postMessage("isready");
      else if (line === "readyok") {
        stockfishReady.current = true;
        if (alive) setEngineStatus(engineMode === "full" ? "Full Stockfish 19 · Ready" : "Stockfish Lite 19 · Ready");
      } else if (line.startsWith("bestmove ")) {
        const request = pendingEngineMove.current;
        pendingEngineMove.current = null;
        if (!request || !alive) return;
        const uci = line.split(/\s+/)[1];
        if (!uci || uci === "(none)") { setThinking(false); return; }
        try {
          const move = game.current.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] || "q") as "q" | "r" | "b" | "n" });
          const currentSettings = engineSettings.current;
          if (currentSettings.timeControl !== "untimed" && currentSettings.incrementMs) {
            if (request.mover === "w") setWhiteMs((value) => value + currentSettings.incrementMs);
            else setBlackMs((value) => value + currentSettings.incrementMs);
          }
          syncGame("Stockfish played " + move.san + ". Your turn!");
        } catch {
          setNotice("Stockfish returned a move that could not be applied. Please start a new game.");
        }
        setThinking(false);
      }
    };
    worker.onerror = () => {
      stockfishReady.current = false;
      if (!alive) return;
      if (engineMode === "full") {
        window.localStorage.removeItem("chess-legends-stockfish-full-v19.0.2");
        setEngineMode("lite");
        setFullEngineMessage("Full Engine could not start. Switched back to Lite so you can keep playing.");
      } else {
        setEngineStatus("Engine failed to load · check connection and refresh");
      }
    };
    worker.postMessage("uci");
    return () => {
      alive = false;
      stockfishReady.current = false;
      pendingEngineMove.current = null;
      worker.terminate();
      if (stockfishWorker.current === worker) stockfishWorker.current = null;
    };
  }, [engineMode]);

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    void navigator.serviceWorker.register("/stockfish-cache-sw.js", { scope: "/" }).catch(() => {
      setFullEngineMessage("Browser caching is unavailable. Full Engine can still be downloaded for this session.");
    });
  }, []);

  useEffect(() => {
    let alive = true;
    async function restoreFullEngine() {
      try {
        if (!("caches" in window)) return;
        const cache = await caches.open("chess-legends-stockfish-v19.0.2");
        const cachedFiles = await Promise.all(FULL_ENGINE_FILES.map((asset) => cache.match(asset)));
        if (alive && cachedFiles.every((response) => response && response.ok)) {
          setEngineMode("full");
          setFullEngineMessage("Full Engine is saved in this browser's cache.");
        } else {
          window.localStorage.removeItem("chess-legends-stockfish-full-v19.0.2");
        }
      } catch {
        window.localStorage.removeItem("chess-legends-stockfish-full-v19.0.2");
      }
    }
    void restoreFullEngine();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const localLevel = window.localStorage.getItem("chess-legends-experience");
    if (localLevel && EXPERIENCE_OPTIONS.some((option) => option.value === localLevel)) setExperience(localLevel as Experience);
    let alive = true;
    async function loadExperience() {
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!alive || !user) return;
      setProfileUserId(user.id);
      const { data, error } = await supabase.from("profiles").select("experience_level").eq("id", user.id).maybeSingle();
      if (alive && !error && data?.experience_level && EXPERIENCE_OPTIONS.some((option) => option.value === data.experience_level)) {
        setExperience(data.experience_level as Experience);
      }
    }
    void loadExperience();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (timeControl === "untimed" || finished || thinking) return;
    const timer = window.setInterval(() => {
      if (turn === "w") setWhiteMs((value) => Math.max(0, value - 1000));
      else setBlackMs((value) => Math.max(0, value - 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [turn, timeControl, finished, thinking]);

  useEffect(() => {
    if (timeControl !== "untimed" && whiteMs === 0 && blackMs >= 0 && !finished) setFlaggedSide("w");
  }, [whiteMs, timeControl, finished, blackMs]);

  useEffect(() => {
    if (timeControl !== "untimed" && blackMs === 0 && whiteMs >= 0 && !finished) setFlaggedSide("b");
  }, [blackMs, timeControl, finished, whiteMs]);

  useEffect(() => {
    if (!aiEnabled || finished || turn === humanSide || !stockfishReady.current || !stockfishWorker.current) return;
    setThinking(true);
    setNotice("Stockfish is calculating its move…");
    const depth = difficulty === "beginner" ? 4 : difficulty === "club" ? 9 : 13;
    pendingEngineMove.current = { fen, mover: turn };
    stockfishWorker.current.postMessage("position fen " + fen);
    stockfishWorker.current.postMessage("go depth " + depth);
    return () => {
      if (pendingEngineMove.current?.fen === fen) {
        stockfishWorker.current?.postMessage("stop");
        pendingEngineMove.current = null;
      }
    };
  }, [fen, aiEnabled, humanSide, difficulty, finished, turn, engineStatus]);

  async function downloadFullEngine() {
    if (fullDownloadBusy) return;
    setFullDownloadBusy(true);
    setFullDownloadProgress(0);
    setFullEngineMessage("Downloading Stockfish 19 Full and saving both files in this browser's cache. Keep this page open.");
    try {
      if (!("caches" in window)) throw new Error("This browser does not support persistent Cache Storage.");
      const cache = await caches.open("chess-legends-stockfish-v19.0.2");
      for (const asset of FULL_ENGINE_FILES) {
        const response = await fetch(asset, { cache: "reload" });
        if (!response.ok || response.type === "opaque") {
          throw new Error(asset + " returned an unreadable response (HTTP " + response.status + ").");
        }
        const expectedLength = Number(response.headers.get("content-length") || 0);
        if (expectedLength && expectedLength < 1024) {
          throw new Error(asset + " is unexpectedly small; refusing to cache an incomplete engine.");
        }
        await cache.put(asset, response.clone());
        const cached = await cache.match(asset);
        if (!cached) throw new Error("The browser could not verify the cached file " + asset + ".");
        const cachedLength = Number(cached.headers.get("content-length") || 0);
        if (expectedLength && cachedLength && expectedLength !== cachedLength) {
          await cache.delete(asset);
          throw new Error("The cached file size did not match the download for " + asset + ".");
        }
        setFullDownloadProgress(Math.min(99, Math.round((FULL_ENGINE_FILES.indexOf(asset) + 1) / FULL_ENGINE_FILES.length * 100)));
      }
      const verified = await Promise.all(FULL_ENGINE_FILES.map((asset) => cache.match(asset)));
      if (!verified.every((response) => response && response.ok)) {
        throw new Error("One or more engine files could not be verified in browser storage.");
      }
      window.localStorage.setItem("chess-legends-stockfish-full-v19.0.2", "ready");
      setFullDownloadProgress(100);
      setEngineMode("full");
      setFullEngineMessage("Full Stockfish 19 is cached in this browser. It can be reused on later visits unless the browser clears site storage.");
    } catch (error) {
      window.localStorage.removeItem("chess-legends-stockfish-full-v19.0.2");
      try {
        const cache = await caches.open("chess-legends-stockfish-v19.0.2");
        await Promise.all(FULL_ENGINE_FILES.map((asset) => cache.delete(asset)));
      } catch { /* Cache cleanup is best-effort. */ }
      setFullEngineMessage("Download failed: " + (error instanceof Error ? error.message : "Check your connection and try again."));
    } finally {
      setFullDownloadBusy(false);
    }
  }

  function useLiteEngine() {
    window.localStorage.removeItem("chess-legends-stockfish-full-v19.0.2");
    setEngineMode("lite");
    setFullEngineMessage("Using the smaller Lite engine.");
  }

  function resetClocks(control: TimeControl = timeControl) {
    const initial = CLOCKS[control].minutes * 60 * 1000;
    setWhiteMs(initial);
    setBlackMs(initial);
    setFlaggedSide(null);
  }

  function syncGame(message?: string) {
    setCoachHint(null);
    setSelectedSquare(null);
    const current = game.current;
    setFen(current.fen());
    setHistory(current.history());
    const moves = current.history({ verbose: true });
    const latest = moves[moves.length - 1];
    setLastMove(latest ? { from: latest.from, to: latest.to } : null);
    if (message) setNotice(message);
  }

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare || finished || thinking || (aiEnabled && game.current.turn() !== humanSide)) return false;
    const mover = game.current.turn();
    setSelectedSquare(null);
    try {
      const move = game.current.move({ from: sourceSquare, to: targetSquare, promotion: "q" });
      if (timeControl !== "untimed" && incrementMs) {
        if (mover === "w") setWhiteMs((value) => value + incrementMs);
        else setBlackMs((value) => value + incrementMs);
      }
      syncGame(move.san + " — " + (move.isCapture() ? "capture." : "move played."));
      return true;
    } catch {
      setNotice("That move is not legal. Try another square.");
      return false;
    }
  }

  function requestCoachHint() {
    if (finished || thinking || (aiEnabled && turn !== humanSide)) return;
    setCoachLoading(true);
    setCoachHint(null);
    window.setTimeout(() => {
      const position = new Chess(fen);
      const candidate = chooseComputerMove(fen, turn, "club");
      if (!candidate) {
        setCoachHint({ san: "No legal move", instruction: "There isn't a legal move to suggest right now.", explanation: "The game may have ended. Start a new game if you want to practise another position.", from: "a1", to: "a1" });
        setCoachLoading(false);
        return;
      }
      const movingPiece = position.get(candidate.from as Square);
      const played = position.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion ?? "q" });
      const pieceNames: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
      const colourNames: Record<Side, string> = { w: "White", b: "Black" };
      const pieceName = movingPiece ? pieceNames[movingPiece.type] || "piece" : "piece";
      const capturedName = played.captured ? pieceNames[played.captured] || "piece" : "piece";
      let instruction = "Move your " + pieceName + " from " + played.from + " to " + played.to + ".";
      let explanation = "This move develops your piece to a useful square. Before playing it, check whether your opponent can capture it.";
      if (played.flags.includes("k") || played.flags.includes("q")) {
        const kingDestination = played.to;
        instruction = "Castle your king from " + played.from + " to " + kingDestination + ". The rook will move automatically.";
        explanation = "Castling is a special move that helps protect your king by moving it toward the corner and bringing your rook into play.";
      } else if (played.isCapture()) {
        instruction = "Move your " + pieceName + " from " + played.from + " to " + played.to + " to capture Black's or White's " + capturedName + ".";
        instruction = instruction.replace("Black's or White's", colourNames[turn === "w" ? "b" : "w"] + "'s");
        explanation = "The x in chess notation means a capture. You take the opponent's piece on the destination square.";
      }
      if (played.flags.includes("p")) {
        instruction = "Move your pawn from " + played.from + " to " + played.to + " and promote it to a queen.";
        explanation = "Your pawn has reached the far end of the board and becomes a queen.";
      }
      if (position.isCheckmate()) explanation += " This is checkmate: the opposing king has no legal escape.";
      else if (position.isCheck()) explanation += " This also gives check, so your opponent must respond to the attack on their king.";
      else if (movingPiece?.type === "p" && ["d4", "e4", "d5", "e5"].includes(played.to)) explanation += " It also helps you fight for control of the centre.";
      setCoachHint({ san: played.san, instruction, explanation, from: played.from as Square, to: played.to as Square });
      setCoachLoading(false);
    }, 30);
  }

  function restart() {
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    resetClocks();
    setNotice(aiEnabled && humanSide === "b" ? "New game. The AI moves first." : "New game started. Make your first move.");
  }

  function undo() {
    if (!game.current.history().length) return;
    game.current.undo();
    if (aiEnabled && game.current.history().length) game.current.undo();
    setThinking(false);
    resetClocks();
    syncGame("Last turn taken back. The clock has been reset for a fair retry.");
  }

  function changeMode(enabled: boolean) {
    setAiEnabled(enabled);
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    resetClocks();
    setNotice(enabled ? "Playing against Chess Legends AI. White moves first." : "Two-player mode. Play both sides.");
  }

  function changeSide(side: Side) {
    setHumanSide(side);
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    resetClocks();
    setNotice(side === "w" ? "You are White. Make the first move." : "You are Black. The AI will move first.");
  }

  function changeTimeControl(control: TimeControl) {
    setTimeControl(control);
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    resetClocks(control);
    setNotice(control === "untimed" ? "Untimed practice — take all the time you need." : "New timed game: " + CLOCKS[control].label + ".");
  }

  async function changeExperience(value: Experience) {
    setExperience(value);
    setExperienceMessage("Your training path is updated.");
    if (typeof window !== "undefined") window.localStorage.setItem("chess-legends-experience", value);
    if (!supabase || !profileUserId) {
      setExperienceMessage("Saved on this device. Sign in to sync your level to your account.");
      return;
    }
    const { error } = await supabase.from("profiles").update({ experience_level: value }).eq("id", profileUserId);
    setExperienceMessage(error ? "Saved on this device, but account sync failed: " + error.message : "Your experience level is saved to your account.");
  }

  function onSquareClick({ square }: { square: string }) {
    if (finished || thinking || (aiEnabled && game.current.turn() !== humanSide)) return;
    const clicked = square as Square;
    if (selectedSquare) {
      const target = game.current.moves({ square: selectedSquare, verbose: true }).find((move) => move.to === clicked);
      if (target) {
        try {
          const mover = game.current.turn();
          const played = game.current.move({ from: selectedSquare, to: clicked, promotion: "q" });
          if (timeControl !== "untimed" && incrementMs) {
            if (mover === "w") setWhiteMs((value) => value + incrementMs);
            else setBlackMs((value) => value + incrementMs);
          }
          syncGame(played.san + " — " + (played.isCapture() ? "capture." : "move played."));
        } catch {
          setSelectedSquare(null);
          setNotice("That move is not legal. Choose a highlighted destination.");
        }
        return;
      }
    }
    const piece = game.current.get(clicked);
    const selectable = piece && (!aiEnabled || piece.color === humanSide) && piece.color === game.current.turn();
    setSelectedSquare(selectable ? clicked : null);
  }

  const legalTargets = selectedSquare
    ? game.current.moves({ square: selectedSquare, verbose: true })
    : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { backgroundColor: "rgba(215,181,109,.42)" };
    squareStyles[lastMove.to] = { backgroundColor: "rgba(215,181,109,.62)" };
  }
  if (selectedSquare) {
    squareStyles[selectedSquare] = { boxShadow: "inset 0 0 0 4px rgba(215,181,109,.95)" };
  }
  for (const move of legalTargets) {
    squareStyles[move.to] = move.isCapture()
      ? { boxShadow: "inset 0 0 0 5px rgba(35,25,15,.48), inset 0 0 0 8px rgba(215,181,109,.92)", borderRadius: "50%" }
      : { backgroundImage: "radial-gradient(circle, rgba(35,25,15,.48) 0 17%, transparent 19%)" };
  }
  const checkedKing = game.current.isCheck()
    ? game.current.board().flat().find((piece) => piece?.type === "k" && piece.color === game.current.turn())?.square
    : undefined;
  if (checkedKing) {
    squareStyles[checkedKing] = {
      backgroundColor: "rgba(190,42,42,.58)",
      boxShadow: "inset 0 0 0 4px rgba(145,20,20,.9), 0 0 22px rgba(220,45,45,.55)",
    };
  }

  const chessboardOptions = {
    id: "chess-legends-practice",
    position: fen,
    boardOrientation: orientation as "white" | "black",
    allowDragging: !finished && !thinking && (!aiEnabled || turn === humanSide),
    showNotation: true,
    showAnimations: true,
    animationDurationInMs: 160,
    boardStyle: { borderRadius: "3px", border: "5px solid #302719", boxShadow: "0 18px 55px rgba(0,0,0,.48)", overflow: "hidden" as const, width: "100%" },
    lightSquareStyle: { backgroundColor: "#eadcc4" },
    darkSquareStyle: { backgroundColor: "#9b7656" },
    squareStyles,
    onSquareClick,
    onPieceDrop,
  };

  return (
    <main className="chess-practice">
      <nav className="nav">
        <Link className="brand" href="/">♞ CHESS LEGENDS</Link>
        <div className="nav-links"><Link className="nav-link" href="/academy">ACADEMY</Link><Link className="nav-link" href="/learn">PIECE GUIDE</Link><Link className="nav-link" href="/dashboard">DASHBOARD</Link></div>
      </nav>

      <header className="practice-hero">
        <div className="section-kicker">YOUR FIRST MOVE STARTS HERE</div>
        <h1>THE PRACTICE <em>BOARD.</em></h1>
        <p>Play a friendly computer opponent, learn at your own pace, or practice with a friend. Every move follows the real rules of chess.</p>
      </header>

      <section className="practice-layout">
        <div className="practice-board-wrap">
          <div className="practice-mode-panel">
            <div className="section-kicker">YOUR CHESS EXPERIENCE</div>
            <h2 className="practice-setup-title">WHERE ARE YOU <em>STARTING?</em></h2>
            <p className="practice-setup-copy">We&apos;ll shape your training around your experience. You can change this any time.</p>
            <div className="practice-settings">
              <label>YOUR LEVEL
                <select value={experience} onChange={(event) => void changeExperience(event.target.value as Experience)}>
                  {EXPERIENCE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <div className="practice-experience-detail">{EXPERIENCE_OPTIONS.find((option) => option.value === experience)?.detail}</div>
            </div>
            <p className="practice-save-note" aria-live="polite">{experienceMessage || (profileUserId ? "Your level can sync with your player profile." : "Sign in to sync your level across devices.")}</p>
          </div>

          <div className="practice-mode-panel">
            <div className="section-kicker">CHOOSE YOUR GAME</div>
            <div className="practice-mode-buttons">
              <button className={aiEnabled ? "active" : ""} onClick={() => changeMode(true)}>PLAY VS AI</button>
              <button className={!aiEnabled ? "active" : ""} onClick={() => changeMode(false)}>TWO PLAYERS</button>
            </div>
            <div className="practice-settings">
              {aiEnabled && <>
                <label>YOUR SIDE
                  <select value={humanSide} onChange={(event) => changeSide(event.target.value as Side)}>
                    <option value="w">White — move first</option><option value="b">Black — AI moves first</option>
                  </select>
                </label>
                <label>AI LEVEL
                  <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
                    <option value="beginner">Beginner</option><option value="club">Club</option><option value="advanced">Advanced</option>
                  </select>
                </label>
              </>}
              <label>TIME CONTROL
                <select value={timeControl} onChange={(event) => changeTimeControl(event.target.value as TimeControl)}>
                  {(Object.keys(CLOCKS) as TimeControl[]).map((key) => <option key={key} value={key}>{CLOCKS[key].label}</option>)}
                </select>
              </label>
            </div>
          </div>

          {timeControl !== "untimed" && (
            <div className="practice-clocks" aria-live="off">
              <div className={"practice-clock" + (turn === "b" && !finished ? " clock-active" : "")}>
                <span>BLACK {aiEnabled && humanSide === "w" ? "· COMPUTER" : ""}</span><strong>{formatClock(blackMs)}</strong>
              </div>
              <div className={"practice-clock" + (turn === "w" && !finished ? " clock-active" : "")}>
                <span>WHITE {aiEnabled && humanSide === "b" ? "· YOU" : aiEnabled ? "· YOU" : ""}</span><strong>{formatClock(whiteMs)}</strong>
              </div>
            </div>
          )}

          <div className="practice-status"><span className={turn === "w" ? "turn-dot white-dot" : "turn-dot black-dot"} />{status}</div>
          <div className="practice-modern-board"><Chessboard options={chessboardOptions} /></div>
          <div className="practice-board-controls">
            <button onClick={undo} disabled={!history.length || thinking}>UNDO TURN</button>
            <button onClick={restart}>NEW GAME</button>
          </div>
          <p className="practice-notice" aria-live="polite">{notice}</p>

          {finished && (
            <div className="practice-result">
              <strong>{flaggedSide ? "TIME EXPIRED" : game.current.isCheckmate() ? "CHECKMATE" : "GAME COMPLETE"}</strong>
              <span>{status}</span><button onClick={restart}>PLAY AGAIN</button>
            </div>
          )}
        </div>

        <aside className="practice-side">
          <section className="practice-coach" aria-live="polite">
            <div className="practice-coach-heading"><div><div className="section-kicker">CHESS LEGENDS COACH</div><h3>NEED A <em>HINT?</em></h3></div><span aria-hidden="true">♟</span></div>
            <p>Get a legal move suggestion and a simple explanation. Use it to learn—not just to copy.</p>
            <button type="button" onClick={requestCoachHint} disabled={finished || thinking || coachLoading || (aiEnabled && turn !== humanSide)}>{coachLoading ? "THINKING…" : "SHOW ME A HINT"}</button>
            {coachHint && <div className="practice-coach-answer"><strong>{coachHint.instruction}</strong><span>{coachHint.explanation}</span><small>Chess notation: {coachHint.san} · Move from {coachHint.from} to {coachHint.to}. Hint powered by the local practice engine; it is a learning suggestion, not a guaranteed best move.</small></div>}
          </section>
          <div className="practice-panel">
            <div className="section-kicker">YOUR TRAINING PARTNER</div>
            <h2>PLAY. LEARN. <em>IMPROVE.</em></h2>
            <p className="practice-tip">Stockfish 19 runs locally in your browser in a separate Web Worker. Beginner, Club and Advanced use different search depths.</p>
            <p className="practice-tip">Engine status: {engineStatus}. The Lite engine is small; Full Stockfish uses a roughly 99 MB download for deeper analysis.</p>
            <p className="practice-tip">Selected path: <strong>{EXPERIENCE_OPTIONS.find((option) => option.value === experience)?.label}</strong>.</p>
            <div className="practice-engine-upgrade">
              {engineMode === "full" ? (
                  <button type="button" onClick={useLiteEngine} disabled={fullDownloadBusy}>USE LITE ENGINE</button>
              ) : (
                <button type="button" onClick={() => void downloadFullEngine()} disabled={fullDownloadBusy}>
                  {fullDownloadBusy ? "DOWNLOADING FULL ENGINE…" : "DOWNLOAD FULL ENGINE · ~95 MB"}
                </button>
              )}
              {fullDownloadBusy && <p className="practice-tip" aria-live="polite">Download progress: {fullDownloadProgress}%</p>}
              {fullEngineMessage && <p className="practice-tip" aria-live="polite">{fullEngineMessage}</p>}
            </div>
          </div>
          <div className="practice-panel">
            <div className="section-kicker">MOVE HISTORY</div><h2>THE <em>GAME SO FAR.</em></h2>
            <div className="move-history">{history.length ? history.map((move, index) => <span key={index}>{index % 2 === 0 ? Math.floor(index / 2) + 1 + ". " : ""}{move}</span>) : <p>No moves yet. Your first move is waiting.</p>}</div>
          </div>
          <Link href="/learn" className="practice-learn-link">NEW TO CHESS? START WITH THE BEGINNER ACADEMY ↗</Link>
        </aside>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
