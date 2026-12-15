import Link from "next/link";

const amounts = ["₱20", "₱50", "₱100", "₱200", "Any amount"];

export default function DonatePage() {
  return (
    <main className="donate-page">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><Link className="nav-link" href="/dashboard">DASHBOARD</Link></nav>
      <section className="donate-wrap">
        <div className="section-kicker">OPTIONAL COMMUNITY SUPPORT</div>
        <h1>HELP KEEP<br /><em>THE BOARD OPEN.</em></h1>
        <p className="donate-intro">Chess Legends is being built as a welcoming place to learn, practice, and meet other players. If you enjoy the community and want to help with hosting and development, you can support the project with a voluntary contribution.</p>
        <div className="donate-card">
          <div className="donate-symbol">♞</div>
          <div className="section-kicker">BUY US A COFFEE</div>
          <h2>Every little move <em>helps.</em></h2>
          <p>Suggested contributions</p>
          <div className="donate-amounts">{amounts.map((amount) => <span key={amount}>{amount}</span>)}</div>
          <div className="donate-qr-placeholder">
            <strong>UnionBank QR</strong>
            <span>The payment QR will appear here once its public display is confirmed.</span>
          </div>
          <p className="donate-small">Donations are completely optional. They do not unlock features, improve ratings, change clan access, or affect competitive rewards. Chess Legends does not automatically verify manual QR payments.</p>
        </div>
        <Link className="feedback-back" href="/dashboard">← Back to your dashboard</Link>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
