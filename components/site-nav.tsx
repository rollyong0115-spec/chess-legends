import Link from "next/link";

const menus = [
  { label: "LEARN", items: [
    { label: "Academy Lessons", href: "/academy", icon: "♟" },
    { label: "Play Coach", href: "/practice", icon: "♞" },
    { label: "Openings", href: null, icon: "📖" },
    { label: "Endgames", href: null, icon: "♜" },
  ]},
  { label: "ANALYZE", items: [
    { label: "Practice Board & Engine", href: "/practice", icon: "♟" },
    { label: "Game History", href: "/dashboard", icon: "⌁" },
    { label: "Player Stats", href: "/dashboard", icon: "▥" },
    { label: "Full Game Review", href: null, icon: "⌕" },
  ]},
  { label: "PUZZLES", items: [
    { label: "Daily Puzzle", href: null, icon: "🧩" },
    { label: "Puzzle Rush", href: null, icon: "⚡" },
    { label: "Puzzle Battle", href: null, icon: "♟" },
    { label: "Custom Puzzles", href: null, icon: "📖" },
  ]},
  { label: "PLAY", items: [
    { label: "Bot Arena", href: "/bots", icon: "🤖" },
    { label: "Practice Coach", href: "/practice", icon: "♞" },
    { label: "Play Online", href: "/play/online", icon: "♟" },
    { label: "Friends", href: "/friends", icon: "♧" },
    { label: "Tournaments", href: null, icon: "🏆" },
    { label: "Variants", href: null, icon: "♜" },
  ]},
  { label: "COMMUNITY", items: [
    { label: "Community Hub", href: "/community", icon: "◉" },
    { label: "Messages", href: "/messages", icon: "✉" },
    { label: "Notifications", href: "/notifications", icon: "♢" },
    { label: "Clans", href: "/clans", icon: "⚑" },
    { label: "Player Directory", href: "/players", icon: "♙" },
    { label: "Feedback", href: "/feedback", icon: "✦" },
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
              {menu.items.map((item) => item.href ? (
                <Link href={item.href} key={item.label}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>
              ) : (
                <span className="site-menu-soon" key={item.label}><span aria-hidden="true">{item.icon}</span>{item.label}<small>SOON</small></span>
              ))}
            </div>
          </details>
        ))}
        <Link className="site-nav-cta" href="/dashboard">DASHBOARD ↗</Link>
      </nav>
    </header>
  );
}
