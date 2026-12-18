"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Profile = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  chess_title: string | null;
  country: string | null;
};
type Stats = { rating: number; wins: number; losses: number; draws: number; games_played: number };
type Game = {
  id: string;
  white_player_id: string;
  black_player_id: string;
  status: string;
  result: string | null;
  time_control: string | null;
  started_at: string | null;
  completed_at: string | null;
};
type Counts = { total_online: number; active: number; playing: number; watching: number };

const emptyStats: Stats = { rating: 0, wins: 0, losses: 0, draws: 0, games_played: 0 };
const emptyCounts: Counts = { total_online: 0, active: 0, playing: 0, watching: 0 };

export default function PlayerDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [games, setGames] = useState<Game[]>([]);
  const [counts, setCounts] = useState<Counts>(emptyCounts);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) {
      setMessage("Chess Legends is not connected to its database right now.");
      setLoading(false);
      return;
    }
    let alive = true;
    const load = async () => {
      const { data: authData } = await supabase!.auth.getUser();
      const currentUser = authData.user;
      if (!alive) return;
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }

      const [profileResult, statsResult, gamesResult, countsResult, adminResult] = await Promise.all([
        supabase!.from("profiles").select("username,display_name,avatar_url,bio,chess_title,country").eq("id", currentUser.id).maybeSingle(),
        supabase!.from("player_stats").select("rating,wins,losses,draws,games_played").eq("user_id", currentUser.id).maybeSingle(),
        supabase!.from("games").select("id,white_player_id,black_player_id,status,result,time_control,started_at,completed_at").or("white_player_id.eq." + currentUser.id + ",black_player_id.eq." + currentUser.id).order("started_at", { ascending: false }).limit(6),
        supabase!.rpc("get_live_player_counts"),
        supabase!.rpc("get_admin_dashboard")
      ]);
      if (!alive) return;
      if (profileResult.data) setProfile(profileResult.data as Profile);
      if (statsResult.data) setStats(statsResult.data as Stats);
      if (gamesResult.data) setGames(gamesResult.data as Game[]);
      if (countsResult.data?.[0]) setCounts(countsResult.data[0] as Counts);
      setIsAdmin(!adminResult.error && Boolean(adminResult.data));
      if (profileResult.error) setMessage("Your profile could not be loaded: " + profileResult.error.message);
      setLoading(false);
    };
    void load();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(() => { void load(); });
    const timer = window.setInterval(async () => {
      const { data } = await supabase!.rpc("get_live_player_counts");
      if (alive && data?.[0]) setCounts(data[0] as Counts);
    }, 30000);
    return () => {
      alive = false;
      window.clearInterval(timer);
      subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const name = profile?.display_name || profile?.username || user?.email?.split("@")[0] || "Player";
  const total = stats.games_played || (stats.wins + stats.losses + stats.draws);
  const winRate = total ? Math.round((stats.wins / total) * 100) : 0;

  if (loading) {
    return <main className="dashboard-shell"><div className="dashboard-loading">Preparing your arena…</div></main>;
  }

  if (!user) {
    return (
      <main className="dashboard-shell">
        <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><Link className="nav-link" href="/#account">SIGN IN</Link></nav>
        <section className="dashboard-empty"><div className="section-kicker">PLAYER ACCESS</div><h1>YOUR ARENA <em>AWAITS.</em></h1><p>Sign in to open your player dashboard and track your Chess Legends journey.</p><Link className="primary" href="/#account">Sign in or create an account ↗</Link></section>
      </main>
    );
  }

  return (
    <main className="dashboard-shell">
      <nav className="nav dashboard-nav">
        <Link className="brand" href="/">♞ CHESS LEGENDS</Link>
        <div className="nav-links"><Link className="nav-link" href="/players">PLAYERS</Link><Link className="nav-link" href="/friends">FRIENDS</Link>{isAdmin && <Link className="nav-link" href="/admin">ADMIN</Link>}<button className="dashboard-signout" onClick={signOut}>SIGN OUT</button></div>
      </nav>
      <section className="dashboard-hero">
        <div className="dashboard-greeting">
          <div className="section-kicker">YOUR PERSONAL CHESS HQ</div>
          <h1>WELCOME BACK,<br /><em>{name}.</em></h1>
          <p>Your next move starts here. Build your reputation, meet rivals and keep climbing.</p>
        </div>
        <div className="dashboard-player-card">
          {profile?.avatar_url ? <img className="dashboard-avatar" src={profile.avatar_url} alt="" /> : <div className="dashboard-avatar dashboard-avatar-fallback">{name.charAt(0).toUpperCase()}</div>}
          <div className="dashboard-player-info"><strong>{name}</strong><span>@{profile?.username || "player"}</span>{profile?.chess_title && <small>{profile.chess_title}</small>}{profile?.country && <small>{profile.country}</small>}</div>
          <Link href="/#account" className="dashboard-edit-link">EDIT PROFILE ↗</Link>
        </div>
      </section>

      <section className="dashboard-stats">
        <article><span>CHESS RATING</span><strong>{stats.rating > 0 ? stats.rating : "—"}</strong><small>{stats.rating > 0 ? "Current rating" : "Unrated · play your first game"}</small></article>
        <article><span>GAMES PLAYED</span><strong>{total}</strong><small>Your recorded matches</small></article>
        <article><span>VICTORIES</span><strong>{stats.wins}</strong><small>{stats.losses} losses · {stats.draws} draws</small></article>
        <article><span>WIN RATE</span><strong>{total ? winRate + "%" : "—"}</strong><small>Based on recorded games</small></article>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-heading"><div><div className="section-kicker">MAKE YOUR MOVE</div><h2>QUICK <em>ACTIONS.</em></h2></div></div>
        <div className="dashboard-actions">
          <Link href="/notifications" className="dashboard-action"><span className="action-symbol">♢</span><strong>Notifications</strong><small>Friend requests, clan invites, challenges and messages.</small><b>OPEN INBOX ↗</b></Link>
          <Link href="/players" className="dashboard-action"><span className="action-symbol">♟</span><strong>Find Players</strong><small>Discover rivals and community members.</small><b>EXPLORE PLAYERS ↗</b></Link>
          <Link href="/clans" className="dashboard-action"><span className="action-symbol">♜</span><strong>Clans</strong><small>Create a free clan or join a team of fellow players.</small><b>EXPLORE CLANS ↗</b></Link>
          <Link href="/#account" className="dashboard-action"><span className="action-symbol">✦</span><strong>My Profile</strong><small>Update your identity and player details.</small><b>MANAGE PROFILE ↗</b></Link>
          <Link href="/academy" className="dashboard-action"><span className="action-symbol">✦</span><strong>Guided Academy</strong><small>Follow lessons, missions and earn learning XP.</small><b>CONTINUE JOURNEY ↗</b></Link>
          <Link href="/learn" className="dashboard-action"><span className="action-symbol">♜</span><strong>Piece Guide</strong><small>Review how every chess piece moves.</small><b>LEARN THE PIECES ↗</b></Link>
          <Link href="/practice" className="dashboard-action"><span className="action-symbol">♞</span><strong>Practice Board</strong><small>Play legal moves and get comfortable with chess.</small><b>OPEN BOARD ↗</b></Link>
          <Link href="/donate" className="dashboard-action"><span className="action-symbol">♡</span><strong>Buy Us a Coffee</strong><small>Support the free Chess Legends community. Every donation is optional.</small><b>SUPPORT THE PROJECT ↗</b></Link>
          <Link href="/feedback" className="dashboard-action"><span className="action-symbol">✉</span><strong>Share Feedback</strong><small>Suggest a feature, report a bug, or help us improve.</small><b>SEND FEEDBACK ↗</b></Link>
        </div>
      </section>

      <section className="dashboard-lower">
        <div className="dashboard-section dashboard-history">
          <div className="section-kicker">YOUR RECENT ACTIVITY</div><h2>RECENT <em>MATCHES.</em></h2>
          {games.length === 0 ? <div className="dashboard-blank"><strong>Your story starts with a first game.</strong><p>Once chess matches are available, your latest results will appear here.</p></div> : games.map((game) => {
            const isWhite = game.white_player_id === user.id;
            const won = (isWhite && game.result === "1-0") || (!isWhite && game.result === "0-1");
            const drawn = game.result === "1/2-1/2";
            return <article className="dashboard-match" key={game.id}><div><strong>{game.status === "completed" ? (won ? "Victory" : drawn ? "Draw" : "Defeat") : "Game in progress"}</strong><small>{game.time_control || "Standard"} · {game.started_at ? new Date(game.started_at).toLocaleDateString() : "Date pending"}</small></div><span>{game.result || game.status}</span>{game.status === "completed" ? <Link href={"/play/online/" + game.id + "/replay"}>REPLAY ↗</Link> : <Link href={"/play/online/" + game.id}>OPEN ↗</Link>}</article>;
          })}
        </div>
        <aside className="dashboard-community">
          <div className="section-kicker">THE ARENA RIGHT NOW</div><h2>COMMUNITY <em>PULSE.</em></h2>
          <div className="community-total"><strong>{counts.total_online}</strong><span>PLAYERS ONLINE</span></div>
          <div className="community-line"><span>Active</span><strong>{counts.active}</strong></div>
          <div className="community-line"><span>Playing</span><strong>{counts.playing}</strong></div>
          <div className="community-line"><span>Watching</span><strong>{counts.watching}</strong></div>
          <Link href="/players" className="dashboard-community-link">VISIT PLAYER DIRECTORY ↗</Link>
        </aside>
      </section>
      {message && <p className="dashboard-message">{message}</p>}
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span><Link href="/donate">SUPPORT US</Link> · <Link href="/feedback">FEEDBACK</Link></span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
