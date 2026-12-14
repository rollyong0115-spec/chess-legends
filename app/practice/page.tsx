"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Chess, type Square } from "chess.js";

const glyph: Record<string,string> = {
  wk:"♔", wq:"♕", wr:"♖", wb:"♗", wn:"♘", wp:"♙",
  bk:"♚", bq:"♛", br:"♜", bb:"♝", bn:"♞", bp:"♟︎"
};
const files = "abcdefgh";

export default function PracticePage() {
  const game = useRef(new Chess());
  const [fen,setFen] = useState(game.current.fen());
  const [selected,setSelected] = useState<Square|null>(null);
  const [targets,setTargets] = useState<Square[]>([]);
  const [notice,setNotice] = useState("White moves first. Select a piece to see its legal moves.");
  const [history,setHistory] = useState<string[]>([]);
  const [lastMove,setLastMove] = useState<{from:Square;to:Square}|null>(null);
  const [orientation,setOrientation] = useState<"white"|"black">("white");

  
  const turn = game.current.turn();
  const finished = game.current.isGameOver();
  const status = finished
    ? game.current.isCheckmate() ? "Checkmate — "+(turn==="w"?"Black":"White")+" wins."
      : game.current.isStalemate() ? "Draw — stalemate."
      : game.current.isThreefoldRepetition() ? "Draw — threefold repetition."
      : game.current.isInsufficientMaterial() ? "Draw — insufficient material."
      : "Draw — the game is over."
    : (turn==="w"?"White":"Black")+" to move"+(game.current.isCheck()?" · Check":"");

  function refresh(message?:string) {
    const current=game.current;
    setFen(current.fen());
    setHistory(current.history());
    const verbose=current.history({verbose:true});
    const latest=verbose[verbose.length-1];
    setLastMove(latest?{from:latest.from,to:latest.to}:null);
    setSelected(null);
    setTargets([]);
    setNotice(message || (current.isGameOver() ? "Game finished. Restart to play again." : current.isCheck() ? "Check! Your king is under attack." : "Legal moves are highlighted on the board."));
  }

  function choose(square:Square) {
    if(finished) return;
    const piece=game.current.get(square);
    if(selected && targets.includes(square)) {
      try {
        const move=game.current.move({from:selected,to:square,promotion:"q"});
        refresh(move.san+" — "+(move.isCapture()?"capture.":"move played."));
      } catch {
        setNotice("That move is not legal. Choose a highlighted square.");
      }
      return;
    }
    if(piece && piece.color===turn) {
      const moves=game.current.moves({square,verbose:true});
      setSelected(square);
      setTargets(moves.map(move=>move.to));
      setNotice(moves.length ? "Choose a highlighted destination." : "This piece has no legal moves right now.");
    } else {
      setSelected(null);
      setTargets([]);
      setNotice("Select one of your own pieces first.");
    }
  }

  function restart() {
    game.current.reset();
    refresh("New game started. White moves first.");
  }
  function undo() {
    const move=game.current.undo();
    if(move) refresh("Undid "+move.san+".");
  }

  const rows = orientation==="white" ? Array.from({length:8},(_,i)=>i) : Array.from({length:8},(_,i)=>7-i);
  const cols = orientation==="white" ? Array.from({length:8},(_,i)=>i) : Array.from({length:8},(_,i)=>7-i);

  return (
    <main className="chess-practice">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/learn">LEARN</Link><Link className="nav-link" href="/dashboard">DASHBOARD</Link></div></nav>
      <header className="practice-hero"><div className="section-kicker">YOUR FIRST MOVE STARTS HERE</div><h1>THE PRACTICE <em>BOARD.</em></h1><p>Learn by playing. This is a legal chessboard powered by chess.js. Play both sides, explore moves and get comfortable with the rules.</p></header>
      <section className="practice-layout">
        <div className="practice-board-wrap">
          <div className="practice-status"><span className={turn==="w"?"turn-dot white-dot":"turn-dot black-dot"} />{status}</div>
          <div className="practice-board" role="group" aria-label="Interactive chessboard">
            {rows.map((r)=>cols.map((c)=>{
              const square=(files[c]+(8-r)) as Square;
              const piece=game.current.get(square);
              const isLight=(r+c)%2===0;
              const isTarget=targets.includes(square);
              const isLast=lastMove?.from===square||lastMove?.to===square;
              return <button key={square} type="button" aria-label={square+(piece?" "+(piece.color==="w"?"white ":"black ")+piece.type:" empty")} className={"practice-square "+(isLight?"light":"dark")+(selected===square?" selected":"")+(isLast?" last-move":"")+(isTarget?" legal-target":"")} onClick={()=>choose(square)}>
                {piece?<span className={piece.color==="w"?"piece-white":"piece-black"} aria-hidden="true">{glyph[piece.color+piece.type] ?? (piece.type==="k"?(piece.color==="w"?"♔":"♚"):piece.type==="q"?(piece.color==="w"?"♕":"♛"):piece.type==="r"?(piece.color==="w"?"♖":"♜"):piece.type==="b"?(piece.color==="w"?"♗":"♝"):piece.type==="n"?(piece.color==="w"?"♘":"♞"):(piece.color==="w"?"♙":"♟"))}</span>:null}
                {c===cols[0]&&<small className="rank-label">{8-r}</small>}
                {r===rows[7]&&<small className="file-label">{files[c]}</small>}
              </button>;
            }))}
          </div>
          <div className="practice-board-controls"><button onClick={undo} disabled={!history.length}>UNDO MOVE</button><button onClick={restart}>NEW GAME</button><button onClick={()=>setOrientation(v=>v==="white"?"black":"white")}>FLIP BOARD</button></div>
          <p className="practice-notice" aria-live="polite">{notice}</p>
        </div>
        <aside className="practice-side">
          <div className="practice-panel"><div className="section-kicker">HOW TO PLAY</div><h2>ONE MOVE <em>AT A TIME.</em></h2><ol><li>Tap one of your pieces.</li><li>Green dots show where it can legally move.</li><li>Tap a highlighted square to move.</li><li>Play both White and Black for now.</li></ol><p className="practice-tip">Tip: pawns move forward, but capture diagonally. The knight is the only piece that can jump over others.</p></div>
          <div className="practice-panel"><div className="section-kicker">MOVE HISTORY</div><h2>THE <em>GAME SO FAR.</em></h2><div className="move-history">{history.length?history.map((move,i)=><span key={i}>{i%2===0?Math.floor(i/2)+1+". ":""}{move}</span>):<p>No moves yet. Your first move is waiting.</p>}</div></div>
          <Link href="/learn" className="practice-learn-link">NEW TO CHESS? START WITH THE BEGINNER ACADEMY ↗</Link>
        </aside>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
