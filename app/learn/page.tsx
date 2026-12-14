import Link from "next/link";

const pieces = [
  {name:"King",symbol:"♔",move:"One square in any direction. Keep it safe — checkmate ends the game.",tip:"The king cannot move onto a square attacked by an enemy piece."},
  {name:"Queen",symbol:"♕",move:"Any number of squares horizontally, vertically or diagonally.",tip:"The queen is the most powerful piece, but don't trade it carelessly."},
  {name:"Rook",symbol:"♖",move:"Any number of squares horizontally or vertically.",tip:"Rooks become especially powerful on open files and ranks."},
  {name:"Bishop",symbol:"♗",move:"Any number of squares diagonally.",tip:"Each bishop stays on the same color squares for the whole game."},
  {name:"Knight",symbol:"♘",move:"Moves in an L shape: two squares one way, then one square sideways.",tip:"Knights can jump over other pieces."},
  {name:"Pawn",symbol:"♙",move:"Usually moves one square forward. From its starting square it may move two. It captures one square diagonally.",tip:"A pawn reaching the far end promotes, usually to a queen."}
];

export default function LearnPage() {
  return (
    <main className="learn-shell">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/academy">ACADEMY</Link><Link className="nav-link" href="/practice">PRACTICE BOARD</Link><Link className="nav-link" href="/dashboard">DASHBOARD</Link></div></nav>
      <header className="learn-hero"><div className="section-kicker">CHESS LEGENDS ACADEMY · LESSON 01</div><h1>LEARN CHESS.<br/><em>FROM ZERO.</em></h1><p>Never played before? Perfect. We&apos;ll start with the basics and build your confidence one idea at a time.</p><Link href="/practice" className="primary">TRY THE PRACTICE BOARD ↗</Link></header>
      <section className="learn-content"><div className="section-kicker">MEET YOUR PIECES</div><h2>SIX PIECES.<br/><em>ONE BIG ADVENTURE.</em></h2><div className="piece-grid">{pieces.map(piece=><article className="piece-card" key={piece.name}><span>{piece.symbol}</span><h3>{piece.name}</h3><p>{piece.move}</p><small>{piece.tip}</small></article>)}</div>
      <div className="learn-basics"><article><div className="section-kicker">THE GOAL</div><h2>PROTECT YOUR KING.</h2><p>Chess is a two-player strategy game. White moves first, then players take turns. The goal is to checkmate the opposing king — attack it so it has no legal way to escape.</p></article><article><div className="section-kicker">YOUR FIRST TIPS</div><h2>KEEP IT SIMPLE.</h2><ul><li>Try to control the center of the board.</li><li>Bring your knights and bishops into the game.</li><li>Keep your king safe by castling when appropriate.</li><li>Before every move, ask: “Can my opponent capture this piece?”</li></ul></article></div>
      <div className="learn-cta"><h2>READY TO <em>TRY?</em></h2><p>Open the board and make your first legal moves. No rating, pressure or experience required.</p><Link href="/practice" className="primary">PLAY YOUR FIRST PRACTICE GAME ↗</Link></div></section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
