import Link from "next/link";

const menus = [
  { label: "LEARN", items: [
    { label: "Academy Lessons", href: "/academy", icon: "♟" },
    { label: "Practice Coach", href: "/practice", icon: "♞" },
    { label: "Piece Guide", href: "/learn", icon: "📖" },
  ]},
  { label: "PLAY", items: [
    { label: "Bot Arena", href: "/bots", icon: "🤖" },
    { label: "Practice Board", href: "/practice", icon: "♟" },
    { label: "Play Online", href: "/play/online", icon: "♞" },
    { label: "Friends", href: "/friends", icon: "♧" },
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
              {menu.items.map((item) => (
                <Link href={item.href} key={item.label}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>
              ))}
            </div>
          </details>
        ))}
        <Link className="site-nav-cta" href="/dashboard">DASHBOARD ↗</Link>
      </nav>
    </header>
  );
}
