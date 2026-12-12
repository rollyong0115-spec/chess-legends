"use client";

import { FormEvent, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
};

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  async function loadProfile(currentUser: User) {
    if (!supabase) return;
    const fallbackUsername =
      (currentUser.user_metadata?.username as string | undefined) ||
      currentUser.email?.split("@")[0] ||
      "player";
    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: currentUser.id,
          username: fallbackUsername,
          display_name:
            (currentUser.user_metadata?.display_name as string | undefined) ||
            fallbackUsername,
        },
        { onConflict: "id", ignoreDuplicates: true }
      )
      .select("id, username, display_name, avatar_url, bio, created_at")
      .single();

    if (error) {
      const existing = await supabase
        .from("profiles")
        .select("id, username, display_name, avatar_url, bio, created_at")
        .eq("id", currentUser.id)
        .maybeSingle();
      if (existing.data) setProfile(existing.data as Profile);
      else setMessage("Your account is signed in, but your player profile could not load: " + error.message);
      return;
    }
    setProfile(data as Profile);
    setDisplayName(data.display_name ?? "");
    setBio(data.bio ?? "");
  }

  useEffect(() => {
    if (!supabase) {
      setChecking(false);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
        void loadProfile(data.user);
      }
      setChecking(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      setUser(currentUser);
      if (currentUser) {
        setTimeout(() => void loadProfile(currentUser), 0);
      } else {
        setProfile(null);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setMessage("Supabase is not configured. Add the project URL and publishable key in Vercel, then redeploy.");
      return;
    }
    setBusy(true);
    setMessage("");
    const result =
      mode === "signup"
        ? await supabase.auth.signUp({
            email,
            password,
            options: { data: { username: username.trim(), display_name: username.trim() } },
          })
        : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (result.error) {
      setMessage(result.error.message);
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setMessage("Registration received! Check your email to confirm your account, then sign in.");
    } else {
      setMessage(mode === "signup" ? "Welcome to Chess Legends! Your player account is ready." : "Welcome back!");
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user || !profile) return;
    setBusy(true);
    setMessage("");
    const cleanName = displayName.trim();
    const cleanBio = bio.trim();
    const { data, error } = await supabase
      .from("profiles")
      .update({ display_name: cleanName || profile.username, bio: cleanBio, updated_at: new Date().toISOString() })
      .eq("id", user.id)
      .select("id, username, display_name, avatar_url, bio, created_at")
      .single();
    setBusy(false);
    if (error) setMessage(error.message);
    else {
      setProfile(data as Profile);
      setMessage("Your player profile has been updated.");
    }
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    setMessage(error ? error.message : "You have signed out.");
  }

  return (
    <main>
      <nav className="nav"><a className="brand" href="#"><span>♞</span> CHESS LEGENDS</a><a className="nav-link" href="#account">{user ? "MY ACCOUNT" : "PLAYER ACCOUNT"}</a></nav>
      <section className="hero">
        <div className="eyebrow"><span className="dot" /> THE NEXT MOVE IS YOURS</div>
        <h1>PLAY WITH <em>PURPOSE.</em><br />RISE TO LEGEND.</h1>
        <p className="intro">Your arena for brilliant moves, fierce rivalries, and legendary communities. First, create your player identity and make it yours.</p>
        <div className="hero-actions"><a className="primary" href="#account"> {user ? "View my account" : "Create your account"} <span>↗</span></a><a className="secondary" href="#features">Discover the community</a></div>
        <div className="stats"><div><strong>01</strong><span>CREATE YOUR IDENTITY</span></div><div><strong>02</strong><span>BUILD YOUR PROFILE</span></div><div><strong>03</strong><span>JOIN THE COMMUNITY</span></div></div>
      </section>
      <section className="features" id="features">
        <div className="section-kicker">YOUR PLAYER IDENTITY</div><h2>YOUR ACCOUNT.<br /><em>YOUR LEGACY.</em></h2>
        <div className="feature-grid">
          <article><b>♟</b><h3>Player Profile</h3><p>Choose your username, display name, and tell the community about yourself.</p></article>
          <article><b>✦</b><h3>Your Progress</h3><p>Your future rating, match record, and achievements will live on your player profile.</p></article>
          <article><b>⌘</b><h3>Account Control</h3><p>Sign in securely, update your details, and manage your player identity.</p></article>
        </div>
      </section>
      <section className="account" id="account">
        <div><div className="section-kicker">PLAYER ACCOUNT CENTER</div><h2>{user ? <>WELCOME<br /><em>BACK, PLAYER.</em></> : <>TAKE YOUR<br /><em>SEAT AT THE BOARD.</em></>}</h2><p>{user ? "Your Chess Legends identity is ready. Keep your player details up to date." : "Create your player identity first. Your account will be the foundation for profiles, clans, and future matches."}</p></div>
        <div className="account-panel">
          {checking ? <p>Checking your account…</p> : user ? (
            <div>
              <div className="profile-heading"><div className="avatar">{(profile?.username ?? user.email ?? "P").slice(0,1).toUpperCase()}</div><div><strong>{profile?.display_name || profile?.username || "Chess Player"}</strong><small>@{profile?.username ?? "loading"} · PLAYER</small></div></div>
              <div className="account-meta"><span>EMAIL</span><strong>{user.email}</strong><span>PLAYER ID</span><strong className="id-value">{user.id}</strong><span>MEMBER SINCE</span><strong>{profile?.created_at ? new Date(profile.created_at).toLocaleDateString() : "Just joined"}</strong></div>
              <form onSubmit={saveProfile}>
                <label>Display name<input value={displayName} onChange={e => setDisplayName(e.target.value)} maxLength={40} placeholder="Your display name" /></label>
                <label>About you<textarea value={bio} onChange={e => setBio(e.target.value)} maxLength={240} rows={3} placeholder="Tell other players a little about yourself…" /></label>
                <button className="submit" disabled={busy || !profile}>{busy ? "Saving…" : "Save profile changes ↗"}</button>
              </form>
              <button className="secondary-button" onClick={signOut}>Sign out</button>
            </div>
          ) : (
            <>
              <div className="tabs"><button type="button" className={mode === "signup" ? "active" : ""} onClick={() => {setMode("signup");setMessage("");}}>Create account</button><button type="button" className={mode === "signin" ? "active" : ""} onClick={() => {setMode("signin");setMessage("");}}>Sign in</button></div>
              <form onSubmit={handleAuth}>
                {mode === "signup" && <label>Player username<input value={username} onChange={e => setUsername(e.target.value)} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" title="Use 3–20 letters, numbers, or underscores." placeholder="Choose a username" /></label>}
                <label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" /></label>
                <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters" /></label>
                <button className="submit" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create player account ↗" : "Sign in ↗"}</button>
              </form>
            </>
          )}
          {message && <p className="message" role="status">{message}</p>}
          <small className="security-note">Secure authentication powered by Supabase.</small>
        </div>
      </section>
      <footer><a className="brand" href="#"><span>♞</span> CHESS LEGENDS</a><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}