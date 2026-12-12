"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Home() {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!supabase) {
      setMessage("Add your Supabase URL and publishable/anon key to the environment variables first.");
      return;
    }
    setBusy(true);
    const result = mode === "signup"
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    setMessage(result.error?.message ?? (mode === "signup"
      ? "Account created. Check your email if confirmation is enabled."
      : "You are signed in."));
  }

  return (
    <main>
      <nav className="nav"><a className="brand" href="#"><span>♞</span> CHESS LEGENDS</a><a className="nav-link" href="#features">Explore</a></nav>
      <section className="hero">
        <div className="eyebrow"><span className="dot" /> THE NEXT MOVE IS YOURS</div>
        <h1>PLAY WITH <em>PURPOSE.</em><br />RISE TO LEGEND.</h1>
        <p className="intro">Your arena for brilliant moves, fierce rivalries, and legendary communities. Find your people. Build your legacy.</p>
        <div className="hero-actions"><a className="primary" href="#account">Enter the arena <span>↗</span></a><a className="secondary" href="#features">Discover the game</a></div>
        <div className="stats"><div><strong>01</strong><span>CHALLENGE PLAYERS</span></div><div><strong>02</strong><span>BUILD YOUR CLAN</span></div><div><strong>03</strong><span>CLAIM YOUR RANK</span></div></div>
      </section>
      <section className="features" id="features">
        <div className="section-kicker">MORE THAN A GAME</div><h2>MAKE EVERY MOVE<br /><em>MEAN SOMETHING.</em></h2>
        <div className="feature-grid">
          <article><b>♟</b><h3>Live Challenges</h3><p>Challenge rivals, accept duels, and track every hard-earned victory.</p></article>
          <article><b>⚔</b><h3>Clan Rivalries</h3><p>Build your team, climb clan rankings, and compete together.</p></article>
          <article><b>✦</b><h3>Smarter Play</h3><p>Review your games, uncover missed opportunities, and keep improving.</p></article>
        </div>
      </section>
      <section className="account" id="account">
        <div><div className="section-kicker">YOUR STORY STARTS HERE</div><h2>TAKE YOUR<br /><em>SEAT AT THE BOARD.</em></h2><p>Create your player account and prepare to make your mark.</p></div>
        <form onSubmit={handleAuth}>
          <div className="tabs"><button type="button" className={mode === "signup" ? "active" : ""} onClick={() => setMode("signup")}>Create account</button><button type="button" className={mode === "signin" ? "active" : ""} onClick={() => setMode("signin")}>Sign in</button></div>
          <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" /></label>
          <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters" /></label>
          <button className="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create player account ↗" : "Sign in ↗"}</button>
          {message && <p className="message" role="status">{message}</p>}
          <small>Secure authentication powered by Supabase.</small>
        </form>
      </section>
      <footer><a className="brand" href="#"><span>♞</span> CHESS LEGENDS</a><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}