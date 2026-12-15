"use client";

import Link from "next/link";

const discordInvite = process.env.NEXT_PUBLIC_DISCORD_INVITE_URL;

export default function CommunityPage() {
  return (
    <main className="community-page">
      <section className="community-hero">
        <div className="section-kicker">THE CHESS LEGENDS COMMUNITY</div>
        <h1>MORE THAN A<br/><em>CHESSBOARD.</em></h1>
        <p>Meet players, find a clan, share ideas, ask questions, and grow together. Every great chess journey is better with a community.</p>
        <div className="community-actions">
          {discordInvite ? <a className="primary" href={discordInvite} target="_blank" rel="noopener noreferrer">Join our Discord ↗</a> : <span className="community-config-note">Discord invite link will appear here when the server is connected.</span>}
          <Link className="secondary-button" href="/messages">Open Messages</Link>
        </div>
      </section>
      <section className="community-grid">
        <article><span>◉</span><h2>Discord Community</h2><p>Announcements, chess chat, clan recruitment, tournament updates, voice rooms and community support.</p>{discordInvite ? <a href={discordInvite} target="_blank" rel="noopener noreferrer">Join the server ↗</a> : <small>Invite link not configured yet.</small>}</article>
        <article><span>✉</span><h2>Private Messages</h2><p>Talk directly with accepted friends without leaving Chess Legends.</p><Link href="/messages">Go to inbox ↗</Link></article>
        <article><span>⚑</span><h2>Clans</h2><p>Create a free clan, recruit members, and build your team identity.</p><Link href="/clans">Explore clans ↗</Link></article>
        <article><span>✦</span><h2>Help us improve</h2><p>Report bugs, suggest features, and help shape what we build next.</p><Link href="/feedback">Send feedback ↗</Link></article>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
