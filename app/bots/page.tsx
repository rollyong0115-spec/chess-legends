"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chess, type Square } from "chess.js";
import { Chessboard, type PieceDropHandlerArgs } from "react-chessboard";

type Side = "w" | "b";
type TimeControl = "1+0" | "3+0" | "3+2" | "5+0" | "10+0" | "15+10";
const CLOCKS: Record<TimeControl, { minutes: number; increment: number; label: string }> = {
  "1+0": { minutes: 1, increment: 0, label: "Bullet · 1+0" },
  "3+0": { minutes: 3, increment: 0, label: "Blitz · 3+0" },
  "3+2": { minutes: 3, increment: 2, label: "Blitz · 3+2" },
  "5+0": { minutes: 5, increment: 0, label: "Blitz · 5+0" },
  "10+0": { minutes: 10, increment: 0, label: "Rapid · 10+0" },
  "15+10": { minutes: 15, increment: 10, label: "Rapid · 15+10" },
};
function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}
type Bot = { elo: number; name: string; title: string; tier: string; description: string; skill: number };
const BOTS: Bot[] = [
  { elo: 800, name: "Rookie", title: "LEARNING BOT", tier: "Beginner", description: "A gentle opponent for learning the basics.", skill: 0 },
  { elo: 1200, name: "Club Scout", title: "CLUB PLAYER", tier: "Intermediate", description: "Practise tactics and stop hanging pieces.", skill: 4 },
  { elo: 1500, name: "The Strategist", title: "CLUB PLAYER", tier: "Club", description: "A more thoughtful opponent with positional ideas.", skill: 7 },
  { elo: 1800, name: "Tactician", title: "ADVANCED", tier: "Advanced", description: "Expect sharper tactics and fewer easy mistakes.", skill: 11 },
  { elo: 2000, name: "Candidate", title: "EXPERT", tier: "Expert", description: "A demanding test of calculation and planning.", skill: 14 },
  { elo: 2300, name: "Mastermind", title: "FM-LEVEL TARGET", tier: "Master", description: "A strong engine setting inspired by master play.", skill: 17 },
  { elo: 2500, name: "The Challenger", title: "IM-LEVEL TARGET", tier: "Elite", description: "A very difficult engine opponent.", skill: 19 },
  { elo: 2700, name: "Grandmaster", title: "GM-LEVEL TARGET", tier: "Legend", description: "The toughest Bot Arena setting.", skill: 20 },
];
const ENGINE_ELO_MIN = 1320;
const ENGINE_ELO_MAX = 3190;

function getBotStrength(bot: Bot) {
  // Stockfish's UCI_Elo range starts at 1320. Lower tiers use Skill Level
  // and are explicitly labelled estimates until calibrated by match data.
  return bot.elo < ENGINE_ELO_MIN
    ? { limited: false, skill: bot.skill, elo: null as number | null }
    : { limited: true, skill: 20, elo: Math.min(ENGINE_ELO_MAX, Math.max(ENGINE_ELO_MIN, bot.elo)) };
}

function formatResult(game: Chess) {
  if (game.isCheckmate()) return game.turn() === "w" ? "Black wins by checkmate." : "White wins by checkmate.";
  if (game.isStalemate()) return "Draw by stalemate.";
  if (game.isThreefoldRepetition()) return "Draw by threefold repetition.";
  if (game.isInsufficientMaterial()) return "Draw by insufficient material.";
  if (game.isDraw()) return "Draw.";
  return "";
}

export default function BotArenaPage() {
  const game = useRef(new Chess());
  const worker = useRef<Worker | null>(null);
  const ready = useRef(false);
  const searching = useRef(false);
  const searchFen = useRef<string | null>(null);
  const [fen, setFen] = useState(game.current.fen());
  const [history, setHistory] = useState<string[]>([]);
  const [botElo, setBotElo] = useState(1500);
  const [timeControl, setTimeControl] = useState<TimeControl>("5+0");
  const [whiteMs, setWhiteMs] = useState(CLOCKS["5+0"].minutes * 60_000);
  const [blackMs, setBlackMs] = useState(CLOCKS["5+0"].minutes * 60_000);
  const [clockRunning, setClockRunning] = useState(false);
  const [flaggedSide, setFlaggedSide] = useState<Side | null>(null);
  const [gameNumber, setGameNumber] = useState(0);
  const [humanSide, setHumanSide] = useState<Side>("w");
  const [thinking, setThinking] = useState(false);
  const [engineStatus, setEngineStatus] = useState("Loading Stockfish Lite…");
  const [notice, setNotice] = useState("Choose your opponent, then make your first move.");
  const [selected, setSelected] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [engineError, setEngineError] = useState("");
  const humanSideRef = useRef<Side>(humanSide);
  const timeControlRef = useRef<TimeControl>(timeControl);
  const botEloRef = useRef(botElo);
  const bot = BOTS.find((item) => item.elo === botElo) ?? BOTS[2];
  const finished = game.current.isGameOver() || flaggedSide !== null;
  const status = flaggedSide
    ? (flaggedSide === "w" ? "White" : "Black") + " ran out of time — " + (flaggedSide === "w" ? "Black" : "White") + " wins."
    : game.current.isGameOver() ? formatResult(game.current)
    : thinking ? bot.name + " is thinking…"
    : (game.current.turn() === "w" ? "White" : "Black") + " to move" + (game.current.isCheck() ? " · Check" : "");
  const orientation = humanSide === "w" ? "white" : "black";
  humanSideRef.current = humanSide;
  timeControlRef.current = timeControl;
  botEloRef.current = botElo;

  const applyStrength = useCallback(() => {
    const current = worker.current;
    if (!current || !ready.current || searching.current) return;
    const strength = getBotStrength(BOTS.find((item) => item.elo === botElo) ?? BOTS[2]);
    ready.current = false;
    setEngineStatus("Setting opponent strength…");
    current.postMessage("setoption name UCI_LimitStrength value " + (strength.limited ? "true" : "false"));
    current.postMessage("setoption name Skill Level value " + strength.skill);
    if (strength.elo !== null) current.postMessage("setoption name UCI_Elo value " + strength.elo);
    current.postMessage("isready");
  }, [botElo]);

  useEffect(() => {
    let alive = true;
    const current = new Worker("/stockfish/stockfish-19-lite-single.js");
    worker.current = current;
    current.onmessage = (event: MessageEvent<string>) => {
      const line = String(event.data || "").trim();
      if (line === "uciok") {
        const strength = getBotStrength(BOTS.find((item) => item.elo === botEloRef.current) ?? BOTS[2]);
        current.postMessage("setoption name UCI_LimitStrength value " + (strength.limited ? "true" : "false"));
        current.postMessage("setoption name Skill Level value " + strength.skill);
        if (strength.elo !== null) current.postMessage("setoption name UCI_Elo value " + strength.elo);
        current.postMessage("isready");
      } else if (line === "readyok") {
        ready.current = true;
        if (alive) setEngineStatus("Stockfish Lite · Ready");
      } else if (line.startsWith("bestmove ")) {
        searching.current = false;
        if (!alive) return;
        if (searchFen.current !== game.current.fen() || game.current.turn() === humanSideRef.current) { setThinking(false); return; }
        const uci = line.split(/\s+/)[1];
        if (!uci || uci === "(none)") { setThinking(false); return; }
        try {
          const mover = game.current.turn();
          const move = game.current.move({ from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: (uci[4] || "q") as "q" | "r" | "b" | "n" });
          const increment = CLOCKS[timeControlRef.current].increment * 1000;
          if (increment) { if (mover === "w") setWhiteMs((v) => v + increment); else setBlackMs((v) => v + increment); }
          const moves = game.current.history({ verbose: true });
          const latest = moves[moves.length - 1];
          setFen(game.current.fen());
          setHistory(game.current.history());
          setLastMove(latest ? { from: latest.from, to: latest.to } : null);
          setSelected(null);
          setNotice("Your opponent played " + move.san + ".");
        } catch {
          setEngineError("The engine returned a move that could not be applied. Please start a new game.");
        }
        setThinking(false);
      }
    };
    current.onerror = () => {
      ready.current = false;
      if (alive) {
        setEngineStatus("Engine failed to load");
        setEngineError("Stockfish could not start in this browser. Refresh the page and try again.");
      }
    };
    current.postMessage("uci");
    return () => {
      alive = false;
      ready.current = false;
      searching.current = false;
      current.terminate();
      if (worker.current === current) worker.current = null;
    };
  // Initial worker handshake uses the default selected bot; changes are handled below.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!ready.current || searching.current) return;
    applyStrength();
  }, [applyStrength]);

  useEffect(() => {
    if (!ready.current || finished || game.current.turn() === humanSide || !worker.current) return;
    const current = worker.current;
    setThinking(true);
    setNotice(bot.name + " is calculating…");
    searching.current = true;
    searchFen.current = fen;
    current.postMessage("position fen " + fen);
    current.postMessage("go movetime " + (botElo >= 2300 ? 1800 : botElo >= 1800 ? 1200 : 800));
    return () => {
      if (searching.current) {
        current.postMessage("stop");
        searching.current = false;
      }
    };
  }, [fen, humanSide, bot.name, botElo, finished, engineStatus, gameNumber]);

  function syncAfterHumanMove(san: string, from: Square, to: Square) {
    setFen(game.current.fen());
    setHistory(game.current.history());
    setLastMove({ from, to });
    setSelected(null);
    setClockRunning(true);
    setNotice("You played " + san + ". " + bot.name + " is preparing its reply.");
  }

  function playMove(from: Square, to: Square) {
    if (finished || thinking || game.current.turn() !== humanSide) return false;
    try {
      const mover = game.current.turn();
      const move = game.current.move({ from, to, promotion: "q" });
      const increment = CLOCKS[timeControl].increment * 1000;
      if (increment) { if (mover === "w") setWhiteMs((v) => v + increment); else setBlackMs((v) => v + increment); }
      syncAfterHumanMove(move.san, from, to);
      return true;
    } catch {
      setNotice("That move is not legal. Choose a highlighted square.");
      return false;
    }
  }

  function onPieceDrop({ sourceSquare, targetSquare }: PieceDropHandlerArgs) {
    if (!targetSquare) return false;
    return playMove(sourceSquare as Square, targetSquare as Square);
  }

  function onSquareClick({ square }: { square: string }) {
    if (finished || thinking || game.current.turn() !== humanSide) return;
    const target = square as Square;
    if (selected) {
      const legal = game.current.moves({ square: selected, verbose: true }).find((move) => move.to === target);
      if (legal) { playMove(selected, target); return; }
    }
    const piece = game.current.get(target);
    setSelected(piece && piece.color === humanSide && piece.color === game.current.turn() ? target : null);
  }

  function resetClocks(control: TimeControl = timeControl, startImmediately = false) {
    const initial = CLOCKS[control].minutes * 60_000;
    setWhiteMs(initial);
    setBlackMs(initial);
    setFlaggedSide(null);
    setClockRunning(startImmediately);
  }

  function changeTimeControl(control: TimeControl) {
    setTimeControl(control);
    newGame(humanSide, control);
  }

  function newGame(nextSide: Side = humanSide, control: TimeControl = timeControl) {
    worker.current?.postMessage("stop");
    searching.current = false;
    searchFen.current = null;
    game.current = new Chess();
    setGameNumber((value) => value + 1);
    resetClocks(control, nextSide === "b");
    setFen(game.current.fen());
    setHistory([]);
    setLastMove(null);
    setSelected(null);
    setThinking(false);
    setHumanSide(nextSide);
    setNotice(nextSide === "w" ? "New match. You are White—make the first move." : "New match. " + bot.name + " plays White and moves first.");
    setEngineError("");
  }

  useEffect(() => {
    if (!clockRunning || finished) return;
    const timer = window.setInterval(() => {
      if (game.current.turn() === "w") setWhiteMs((value) => Math.max(0, value - 250));
      else setBlackMs((value) => Math.max(0, value - 250));
    }, 250);
    return () => window.clearInterval(timer);
  }, [clockRunning, fen, finished, timeControl]);

  useEffect(() => {
    if (clockRunning && !finished && whiteMs <= 0) {
      setFlaggedSide("w");
      worker.current?.postMessage("stop");
      setThinking(false);
    }
  }, [whiteMs, clockRunning, finished]);

  useEffect(() => {
    if (clockRunning && !finished && blackMs <= 0) {
      setFlaggedSide("b");
      worker.current?.postMessage("stop");
      setThinking(false);
    }
  }, [blackMs, clockRunning, finished]);

  const legalTargets = selected ? game.current.moves({ square: selected, verbose: true }) : [];
  const squareStyles: Record<string, React.CSSProperties> = {};
  if (lastMove) {
    squareStyles[lastMove.from] = { backgroundColor: "rgba(215,181,109,.38)" };
    squareStyles[lastMove.to] = { backgroundColor: "rgba(215,181,109,.58)" };
  }
  if (selected) squareStyles[selected] = { boxShadow: "inset 0 0 0 4px rgba(215,181,109,.95)" };
  for (const move of legalTargets) {
    squareStyles[move.to] = move.isCapture()
      ? { boxShadow: "inset 0 0 0 5px rgba(35,25,15,.48), inset 0 0 0 8px rgba(215,181,109,.92)", borderRadius: "50%" }
      : { backgroundImage: "radial-gradient(circle, rgba(35,25,15,.48) 0 17%, transparent 19%)" };
  }
  const checkedKing = game.current.isCheck()
    ? game.current.board().flat().find((piece) => piece?.type === "k" && piece.color === game.current.turn())?.square
    : undefined;
  if (checkedKing) squareStyles[checkedKing] = { backgroundColor: "rgba(190,42,42,.58)", boxShadow: "inset 0 0 0 4px rgba(145,20,20,.9), 0 0 22px rgba(220,45,45,.55)" };

  const chessboardOptions = {
    id: "chess-legends-bot-arena",
    position: fen,
    boardOrientation: orientation as "white" | "black",
    allowDragging: !finished && !thinking && game.current.turn() === humanSide,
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
    <main className="bot-arena-page">
      <header className="bot-arena-hero">
        <div className="section-kicker">CHESS LEGENDS · AI CHALLENGE</div>
        <h1>ENTER THE <em>BOT ARENA.</em></h1>
        <p>Choose an opponent, test your skills, and climb from your first victory to the toughest engine challenge.</p>
        <div className="bot-arena-engine">{engineStatus}</div>
      </header>

      <section className="bot-arena-layout">
        <div className="bot-arena-main">
          <div className="bot-arena-board-heading">
            <div><span className="section-kicker">YOUR OPPONENT</span><h2>{bot.name}</h2><p>{bot.title} · {bot.tier} tier</p></div>
            <div className="bot-arena-rating"><strong>{bot.elo}</strong><span>EST. ELO</span></div>
          </div>
          <div className="bot-arena-status" aria-live="polite">{status}</div>
          <div className="bot-arena-clocks">
            <div className={"bot-arena-clock" + (game.current.turn() === "b" && !finished ? " active" : "")}>
              <span>BLACK · {humanSide === "b" ? "YOU" : "BOT"}</span><strong>{formatClock(blackMs)}</strong>
            </div>
            <div className={"bot-arena-clock" + (game.current.turn() === "w" && !finished ? " active" : "")}>
              <span>WHITE · {humanSide === "w" ? "YOU" : "BOT"}</span><strong>{formatClock(whiteMs)}</strong>
            </div>
          </div>
          <div className="bot-arena-board"><Chessboard options={chessboardOptions} /></div>
          <div className="bot-arena-controls">
            <button onClick={() => newGame()}>NEW GAME</button>
            <button className="bot-arena-secondary" onClick={() => newGame(humanSide === "w" ? "b" : "w")}>SWAP SIDES</button>
            <button className="bot-arena-secondary" onClick={() => { if (!history.length || thinking) return; game.current.undo(); if (game.current.history().length) game.current.undo(); setFen(game.current.fen()); setHistory(game.current.history()); const moves = game.current.history({ verbose: true }); const last = moves[moves.length - 1]; setLastMove(last ? { from: last.from, to: last.to } : null); setNotice("Last turn taken back."); }}>UNDO TURN</button>
          </div>
          <p className="bot-arena-notice" aria-live="polite">{engineError || notice}</p>
          {finished && <div className="bot-arena-result"><strong>{game.current.isCheckmate() ? "CHECKMATE" : "MATCH COMPLETE"}</strong><span>{status}</span><button onClick={() => newGame()}>PLAY AGAIN</button></div>}
          <div className="bot-arena-moves"><span className="section-kicker">MOVE HISTORY</span>{history.length ? history.map((move, index) => <span key={index}>{index % 2 === 0 ? Math.floor(index / 2) + 1 + ". " : ""}{move}</span>) : <p>Your moves will appear here.</p>}</div>
        </div>

        <aside className="bot-arena-sidebar">
          <section className="bot-arena-panel">
            <span className="section-kicker">SELECT YOUR CHALLENGE</span>
            <h3>CHOOSE YOUR <em>OPPONENT.</em></h3>
            <label className="bot-arena-time-label">TIME CONTROL
              <select value={timeControl} onChange={(event) => changeTimeControl(event.target.value as TimeControl)}>
                {(Object.keys(CLOCKS) as TimeControl[]).map((key) => <option key={key} value={key}>{CLOCKS[key].label}</option>)}
              </select>
            </label>
            <div className="bot-arena-bot-list">
              {BOTS.map((option) => <button key={option.elo} className={"bot-arena-choice" + (option.elo === botElo ? " active" : "")} onClick={() => { setBotElo(option.elo); newGame(); }}>
                <span><strong>{option.name}</strong><small>{option.title}</small></span><b>{option.elo}</b>
              </button>)}
            </div>
            <p className="bot-arena-disclaimer">Ratings are target estimates, not FIDE ratings or verified playing-strength claims. We will calibrate them with match testing.</p>
          </section>
          <section className="bot-arena-panel">
            <span className="section-kicker">YOUR COLOUR</span>
            <h3>TAKE YOUR <em>SIDE.</em></h3>
            <div className="bot-arena-side-buttons">
              <button className={humanSide === "w" ? "active" : ""} onClick={() => newGame("w")}>WHITE</button>
              <button className={humanSide === "b" ? "active" : ""} onClick={() => newGame("b")}>BLACK</button>
              <button onClick={() => newGame(Math.random() < .5 ? "w" : "b")}>RANDOM</button>
            </div>
            <p className="bot-arena-description">{bot.description}</p>
          </section>
          <section className="bot-arena-panel bot-arena-next">
            <span className="section-kicker">COMING NEXT</span>
            <h3>THE <em>CLIMB.</em></h3>
            <p>Bot-win records, streaks, hardest opponent defeated, and a dedicated Bot Arena leaderboard. These will be tracked separately from human PvP ratings.</p>
            <Link href="/dashboard">VIEW PLAYER DASHBOARD ↗</Link>
          </section>
        </aside>
      </section>
    </main>
  );
}
