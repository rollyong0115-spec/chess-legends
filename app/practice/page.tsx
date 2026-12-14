"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chess, type Square } from "chess.js";
import { Chessboard, type PieceDropHandlerArgs } from "react-chessboard";

type Side = "w" | "b";
type Difficulty = "beginner" | "club" | "advanced";

const VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

function evaluate(game: Chess, aiSide: Side): number {
  if (game.isCheckmate()) return game.turn() === aiSide ? -100000 : 100000;
  if (game.isGameOver()) return 0;

  let score = 0;
  for (const row of game.board()) {
    for (const piece of row) {
      if (!piece) continue;
      const material = VALUES[piece.type] ?? 0;
      const sign = piece.color === aiSide ? 1 : -1;
      score += material * sign;
    }
  }
  return score;
}

function minimax(
  game: Chess,
  depth: number,
  alpha: number,
  beta: number,
  aiSide: Side,
): number {
  if (depth <= 0 || game.isGameOver()) return evaluate(game, aiSide);

  const maximizing = game.turn() === aiSide;
  let best = maximizing ? -Infinity : Infinity;
  const moves = game.moves({ verbose: true });

  for (const candidate of moves) {
    game.move({
      from: candidate.from,
      to: candidate.to,
      promotion: candidate.promotion ?? "q",
    });
    const score = minimax(game, depth - 1, alpha, beta, aiSide);
    game.undo();

    if (maximizing) {
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
    } else {
      best = Math.min(best, score);
      beta = Math.min(beta, best);
    }
    if (beta <= alpha) break;
  }
  return best;
}

function chooseComputerMove(fen: string, aiSide: Side, difficulty: Difficulty) {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;

  if (difficulty === "beginner") {
    const safeMoves = moves.filter((candidate) => {
      game.move({ from: candidate.from, to: candidate.to, promotion: candidate.promotion ?? "q" });
      const safe = !game.isCheckmate();
      game.undo();
      return safe;
    });
    const pool = safeMoves.length ? safeMoves : moves;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }

  const depth = difficulty === "club" ? 2 : 3;
  let bestMove = moves[0];
  let bestScore = -Infinity;

  for (const candidate of moves) {
    game.move({
      from: candidate.from,
      to: candidate.to,
      promotion: candidate.promotion ?? "q",
    });
    const score = minimax(game, depth - 1, -Infinity, Infinity, aiSide);
    game.undo();

    if (score > bestScore) {
      bestScore = score;
      bestMove = candidate;
    }
  }
  return bestMove;
}

export default function PracticePage() {
  const game = useRef(new Chess());
  const [fen, setFen] = useState(game.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [aiEnabled, setAiEnabled] = useState(true);
  const [humanSide, setHumanSide] = useState<Side>("w");
  const [difficulty, setDifficulty] = useState<Difficulty>("beginner");
  const [notice, setNotice] = useState("Your first game is ready. Drag a white piece to make your move.");
  const [thinking, setThinking] = useState(false);

  const turn = game.current.turn();
  const finished = game.current.isGameOver();
  const aiSide: Side = humanSide === "w" ? "b" : "w";
  const orientation = aiEnabled ? (humanSide === "w" ? "white" : "black") : "white";
  const status = finished
    ? game.current.isCheckmate()
      ? `Checkmate — ${turn === "w" ? "Black" : "White"} wins.`
      : game.current.isStalemate()
        ? "Draw — stalemate."
        : "Draw — the game is over."
    : thinking
      ? "Chess Legends AI is thinking…"
      : `${turn === "w" ? "White" : "Black"} to move${game.current.isCheck() ? " · Check" : ""}`;

  function syncGame(message?: string) {
    const current = game.current;
    setFen(current.fen());
    setHistory(current.history());
    const moves = current.history({ verbose: true });
    const latest = moves[moves.length - 1];
    setLastMove(latest ? { from: latest.from, to: latest.to } : null);
    if (message) setNotice(message);
  }

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare || finished || thinking) return false;
    if (aiEnabled && game.current.turn() !== humanSide) return false;

    try {
      const move = game.current.move({
        from: sourceSquare,
        to: targetSquare,
        promotion: "q",
      });
      syncGame(`${move.san} — ${move.isCapture() ? "capture." : "move played."}`);
      return true;
    } catch {
      setNotice("That move is not legal. Try another square.");
      return false;
    }
  }

  useEffect(() => {
    if (!aiEnabled || finished || turn === humanSide) return;

    setThinking(true);
    setNotice("Chess Legends AI is thinking…");
    const timer = window.setTimeout(() => {
      const move = chooseComputerMove(game.current.fen(), aiSide, difficulty);
      if (move) {
        const played = game.current.move({
          from: move.from,
          to: move.to,
          promotion: move.promotion ?? "q",
        });
        syncGame(`AI played ${played.san}. Your turn!`);
      }
      setThinking(false);
    }, 450);

    return () => window.clearTimeout(timer);
  }, [fen, aiEnabled, humanSide, aiSide, difficulty, finished, turn]);

  function restart() {
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    setNotice(aiEnabled && humanSide === "b" ? "New game. The AI moves first." : "New game started. Make your first move.");
  }

  function undo() {
    if (!game.current.history().length) return;
    game.current.undo();
    if (aiEnabled && game.current.history().length) game.current.undo();
    setThinking(false);
    syncGame("Last turn taken back. Try a different move.");
  }

  function changeMode(enabled: boolean) {
    setAiEnabled(enabled);
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    setNotice(enabled ? "Playing against Chess Legends AI. White moves first." : "Two-player mode. Play both sides.");
  }

  function changeSide(side: Side) {
    setHumanSide(side);
    game.current.reset();
    setHistory([]);
    setLastMove(null);
    setThinking(false);
    setFen(game.current.fen());
    setNotice(side === "w" ? "You are White. Make the first move." : "You are Black. The AI will move first.");
  }

  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { backgroundColor: "rgba(215,181,109,.42)" };
    squareStyles[lastMove.to] = { backgroundColor: "rgba(215,181,109,.62)" };
  }

  const chessboardOptions = {
    id: "chess-legends-practice",
    position: fen,
    boardOrientation: orientation as "white" | "black",
    allowDragging: !finished && !thinking && (!aiEnabled || turn === humanSide),
    showNotation: true,
    showAnimations: true,
    animationDurationInMs: 160,
    boardStyle: {
      borderRadius: "3px",
      border: "5px solid #302719",
      boxShadow: "0 18px 55px rgba(0,0,0,.48)",
      overflow: "hidden" as const,
      width: "100%",
    },
    lightSquareStyle: { backgroundColor: "#eadcc4" },
    darkSquareStyle: { backgroundColor: "#9b7656" },
    squareStyles,
    onPieceDrop,
  };

  return (
    <main className="chess-practice">
      <nav className="nav">
        <Link className="brand" href="/">♞ CHESS LEGENDS</Link>
        <div className="nav-links">
          <Link className="nav-link" href="/learn">LEARN</Link>
          <Link className="nav-link" href="/dashboard">DASHBOARD</Link>
        </div>
      </nav>

      <header className="practice-hero">
        <div className="section-kicker">YOUR FIRST MOVE STARTS HERE</div>
        <h1>THE PRACTICE <em>BOARD.</em></h1>
        <p>Play a friendly computer opponent, learn at your own pace, or practice with a friend. Every move follows the real rules of chess.</p>
      </header>

      <section className="practice-layout">
        <div className="practice-board-wrap">
          <div className="practice-mode-panel">
            <div className="section-kicker">CHOOSE YOUR GAME</div>
            <div className="practice-mode-buttons">
              <button className={aiEnabled ? "active" : ""} onClick={() => changeMode(true)}>PLAY VS AI</button>
              <button className={!aiEnabled ? "active" : ""} onClick={() => changeMode(false)}>TWO PLAYERS</button>
            </div>
            {aiEnabled && (
              <div className="practice-settings">
                <label>YOUR SIDE
                  <select value={humanSide} onChange={(event) => changeSide(event.target.value as Side)}>
                    <option value="w">White — move first</option>
                    <option value="b">Black — AI moves first</option>
                  </select>
                </label>
                <label>AI LEVEL
                  <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as Difficulty)}>
                    <option value="beginner">Beginner</option>
                    <option value="club">Club</option>
                    <option value="advanced">Advanced</option>
                  </select>
                </label>
              </div>
            )}
          </div>

          <div className="practice-status">
            <span className={turn === "w" ? "turn-dot white-dot" : "turn-dot black-dot"} />
            {status}
          </div>
          <div className="practice-modern-board">
            <Chessboard options={chessboardOptions} />
          </div>
          <div className="practice-board-controls">
            <button onClick={undo} disabled={!history.length || thinking}>UNDO TURN</button>
            <button onClick={restart}>NEW GAME</button>
          </div>
          <p className="practice-notice" aria-live="polite">{notice}</p>
          {finished && (
            <div className="practice-result">
              <strong>{game.current.isCheckmate() ? "CHECKMATE" : "GAME COMPLETE"}</strong>
              <span>{status}</span>
              <button onClick={restart}>PLAY AGAIN</button>
            </div>
          )}
        </div>

        <aside className="practice-side">
          <div className="practice-panel">
            <div className="section-kicker">YOUR TRAINING PARTNER</div>
            <h2>PLAY. LEARN. <em>IMPROVE.</em></h2>
            <p className="practice-tip">Beginner is a gentle random-move opponent. Club and Advanced use a built-in search that looks ahead and values material. This first AI runs locally in your browser.</p>
            <p className="practice-tip">This is an early practice AI, not Stockfish. We'll add the stronger Stockfish engine after its GPL-3.0 distribution requirements are properly handled.</p>
          </div>
          <div className="practice-panel">
            <div className="section-kicker">MOVE HISTORY</div>
            <h2>THE <em>GAME SO FAR.</em></h2>
            <div className="move-history">
              {history.length ? history.map((move, index) => (
                <span key={index}>{index % 2 === 0 ? Math.floor(index / 2) + 1 + ". " : ""}{move}</span>
              )) : <p>No moves yet. Your first move is waiting.</p>}
            </div>
          </div>
          <Link href="/learn" className="practice-learn-link">NEW TO CHESS? START WITH THE BEGINNER ACADEMY ↗</Link>
        </aside>
      </section>

      <footer>
        <Link className="brand" href="/">♞ CHESS LEGENDS</Link>
        <span>PLAY. COMPETE. RISE.</span>
        <span>© 2026 CHESS LEGENDS</span>
      </footer>
    </main>
  );
}
