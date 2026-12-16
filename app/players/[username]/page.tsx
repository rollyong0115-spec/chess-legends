"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  country: string | null;
  website_url: string | null;
  favorite_opening: string | null;
  chess_title: string | null;
  created_at: string;
};
type Game = {
  id: string;
  white_player_id: string;
  black_player_id: string;
  result: string | null;
  completed_at: string | null;
  time_control: string | null;
};

export default function PublicPlayerProfile() {
  const params = useParams<{ username: string }>();
  const username = decodeURIComponent(params.username);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [viewer, setViewer] = useState<User | null>(null);
  const [isFriend, setIsFriend] = useState(false);
  const [games, setGames] = useState<Game[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setError("Player profiles are temporarily unavailable.");
      setLoading(false);
      return;
    }
    let alive = true;
    const load = async () => {
      const result = await supabase!.from("profiles")
        .select("id,username,display_name,avatar_url,bio,country,website_url,favorite_opening,chess_title,created_at")
        .ilike("username", username)
        .maybeSingle();
      if (!alive) return;
      if (result.error || !result.data) {
        setError("We couldn't find that player.");
        setLoading(false);
        return;
      }
      const player = result.data as Profile;
      setProfile(player);
      const history = await supabase!.from("games")
        .select("id,white_player_id,black_player_id,result,completed_at,time_control")
        .eq("status", "completed")
        .or("white_player_id.eq." + player.id + ",black_player_id.eq." + player.id)
        .order("completed_at", { ascending: false })
        .limit(100);
      if (alive && history.data) setGames(history.data as Game[]);
      if (alive) setLoading(false);
    };
    void load();
    return () => { alive = false; };
  }, [username]);

  const wins = games.filter((game) =>
    (game.white_player_id === profile?.id && game.result === "1-0") ||
    (game.black_player_id === profile?.id && game.result === "0-1")
  ).length;
  const losses = games.filter((game) =>
    (game.white_player_id === profile?.id && game.result === "0-1") ||
    (game.black_player_id === profile?.id && game.result === "1-0")
  ).length;
  const draws = games.filter((game) => game.result === "1/2-1/2").length;
  const winRate = games.length ? Math.round((wins / games.length) * 100) : 0;

  const matchRows = games.slice(0, 10).map((game) => {
    const isWhite = game.white_player_id === profile?.id;
    const won = (isWhite && game.result === "1-0") || (!isWhite && game.result === "0-1");
    const drawn = game.result === "1/2-1/2";
    const outcome = won ? "Victory" : drawn ? "Draw" : "Defeat";
    const date = game.completed_at ? new Date(game.completed_at).toLocaleDateString() : "Completed";
    return (
      <article className="history-row" key={game.id}>
        <div><strong>{outcome}</strong><small>{game.time_control || "Standard"} · {date}</small></div>
        <span>{game.result}</span>
      </article>
    );
  });

  return (
    <main>
      <nav className="nav">
        <Link className="brand" href="/">♞ CHESS LEGENDS</Link>
        <div className="nav-links">
          <Link className="nav-link" href="/players">PLAYER DIRECTORY</Link>
          <Link className="nav-link" href="/dashboard">DASHBOARD</Link>
        </div>
      </nav>
      <section className="public-profile">
        {loading ? <p>Loading player profile…</p> : null}
        {!loading && error ? (
          <div className="profile-not-found">
            <h1>PLAYER <em>NOT FOUND.</em></h1>
            <p>{error}</p>
            <Link className="primary" href="/players">Back to player directory</Link>
          </div>
        ) : null}
        {!loading && !error && profile ? (
          <>
            <div className="profile-cover">
              <div className="section-kicker">CHESS LEGENDS PLAYER</div>
              <div className="public-profile-heading">
                {profile.avatar_url ? (
                  <img className="public-avatar" src={profile.avatar_url} alt={profile.display_name || profile.username} />
                ) : (
                  <div className="public-avatar avatar-fallback">{(profile.display_name || profile.username).charAt(0).toUpperCase()}</div>
                )}
                <div>
                  <div className="public-name">
                    {profile.display_name || profile.username}
                    {profile.chess_title ? <span className="chess-title">{profile.chess_title}</span> : null}
                  </div>
                  <div className="public-handle">@{profile.username}</div>
                  {profile.country ? <div className="public-country">♟ {profile.country}</div> : null}
                </div>
              </div>
            </div>
            {viewer && viewer.id !== profile.id && <div className="public-profile-actions">{isFriend ? <Link className="primary" href={"/messages?to=" + profile.id}>MESSAGE PLAYER ↗</Link> : <Link className="secondary-button" href="/friends">ADD FRIEND TO MESSAGE</Link>}</div>}\n            <p className="public-bio">{profile.bio || "This player is building their Chess Legends story."}</p>
            <div className="profile-details">
              {profile.favorite_opening ? <div><small>FAVORITE OPENING</small><strong>{profile.favorite_opening}</strong></div> : null}
              {profile.website_url ? <div><small>WEBSITE</small><strong><a href={profile.website_url} target="_blank" rel="noreferrer">{profile.website_url}</a></strong></div> : null}
              <div><small>MEMBER SINCE</small><strong>{new Date(profile.created_at).toLocaleDateString(undefined, { year: "numeric", month: "long" })}</strong></div>
            </div>
            <div className="public-stats">
              <article><strong>{games.length}</strong><span>RECENT GAMES</span></article>
              <article><strong>{wins}</strong><span>WINS</span></article>
              <article><strong>{losses}</strong><span>LOSSES</span></article>
              <article><strong>{draws}</strong><span>DRAWS</span></article>
              <article><strong>{winRate}%</strong><span>WIN RATE</span></article>
            </div>
            <div className="profile-history">
              <h2>RECENT <em>MATCHES.</em></h2>
              {matchRows.length === 0 ? <p>No completed matches yet. Their game record will appear here once they start playing.</p> : matchRows}
            </div>
          </>
        ) : null}
      </section>
      <footer>
        <Link className="brand" href="/">♞ CHESS LEGENDS</Link>
        <span>PLAY. COMPETE. RISE.</span>
        <span>© 2026 CHESS LEGENDS</span>
      </footer>
    </main>
  );
}
