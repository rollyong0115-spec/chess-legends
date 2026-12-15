import Link from "next/link";

const menus = [
  { label: "LEARN", items: [
    ["Academy Lessons", "/academy", "♟"],
    ["Play Coach", "/practice", "♞"],
    ["Openings", "/academy", "📖"],
    ["Endgames", "/academy", "♜"],
  ]},
  { label: "ANALYZE", items: [
    ["Practice Board & Engine", "/practice", "♟"],
    ["Game History", "/dashboard", "⌁"],
    ["Player Stats", "/dashboard", "▥"],
  ]},
  { label: "PUZZLES", items: [
    ["Puzzle Training", "/practice", "🧩"],
    ["Daily Puzzle", "/practice", "☀"],
    ["Puzzle Rush", "/practice", "⚡"],
  ]},
  { label: "PLAY", items: [
    ["Play Bots", "/practice", "🤖"],
    ["Find Players", "/players", "♟"],
    ["Friends", "/friends", "♧"],
    ["Tournaments", "/clans", "🏆"],
  ]},
  { label: "COMMUNITY", items: [
    ["Community Hub", "/community", "◉"],
    ["Messages", "/messages", "✉"],
    ["Clans", "/clans", "⚑"],
    ["Leaderboards", "/dashboard", "▤"],
    ["Feedback", "/feedback", "✦"],
  ]},
];

export default function SiteNav() {
  return (
    <header className="site-header">
      <Link className="site-brand" href="/">♞ <span>CHESS LEGENDS</span></Link>
      <nav className="site-nav" aria-label="Main navigation">
        {menus.map((menu) => (
          <details className="site-menu" key={menu.label}>
            <summary>{menu.label}<span className="menu-chevron">⌄</span></summary>
            <div className="site-menu-panel">
              {menu.items.map(([label, href, icon]) => (
                <Link href={href} key={label}><span aria-hidden="true">{icon}</span>{label}</Link>
              ))}
            </div>
          </details>
        ))}
        <Link className="site-nav-cta" href="/dashboard">DASHBOARD ↗</Link>
      </nav>
    </header>
  );
}
