"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Profile = { id: string; username: string; display_name: string | null; avatar_url: string | null; bio?: string | null };
type RequestRow = { id: string; sender_id: string; recipient_id: string; status: "pending" | "accepted" | "declined"; created_at: string };
type RequestView = RequestRow & { other: Profile };

export default function FriendsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [requests, setRequests] = useState<RequestView[]>([]);
  const [players, setPlayers] = useState<Profile[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (currentUser: User) => {
    if (!supabase) return;
    const { data: rows, error: requestError } = await supabase.from("friend_requests")
      .select("id,sender_id,recipient_id,status,created_at")
      .or("sender_id.eq." + currentUser.id + ",recipient_id.eq." + currentUser.id)
      .in("status", ["pending", "accepted"])
      .order("created_at", { ascending: false });
    if (requestError) { setError(requestError.message); return; }
    const ids = [...new Set((rows ?? []).map((row) => row.sender_id === currentUser.id ? row.recipient_id : row.sender_id))];
    const { data: people, error: peopleError } = ids.length
      ? await supabase.from("profiles").select("id,username,display_name,avatar_url,bio").in("id", ids)
      : { data: [], error: null };
    if (peopleError) { setError(peopleError.message); return; }
    const profileMap = new Map((people ?? []).map((person) => [person.id, person as Profile]));
    setRequests((rows ?? []).flatMap((row) => {
      const otherId = row.sender_id === currentUser.id ? row.recipient_id : row.sender_id;
      const other = profileMap.get(otherId);
      return other ? [{ ...row, other } as RequestView] : [];
    }));
  }, []);

  useEffect(() => {
    if (!supabase) { setError("Database connection unavailable."); setLoading(false); return; }
    let active = true;
    const init = async () => {
      const { data } = await supabase!.auth.getUser();
      if (!active) return;
      setUser(data.user);
      if (data.user) await load(data.user);
      if (active) setLoading(false);
    };
    void init();
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) void load(session.user);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, [load]);

  useEffect(() => {
    if (!supabase || !user) { setPlayers([]); return; }
    let active = true;
    const timer = window.setTimeout(async () => {
      let request = supabase!.from("profiles").select("id,username,display_name,avatar_url,bio").neq("id", user.id).limit(20);
      if (query.trim()) request = request.or("username.ilike.%" + query.trim().replace(/[%_,]/g, "") + "%,display_name.ilike.%" + query.trim().replace(/[%_,]/g, "") + "%");
      const { data, error: searchError } = await request.order("username", { ascending: true });
      if (!active) return;
      if (searchError) setError(searchError.message);
      else setPlayers((data ?? []) as Profile[]);
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query, user]);

  async function sendRequest(player: Profile) {
    if (!supabase || !user) return;
    setBusy(player.id); setError(""); setMessage("");
    const { error: sendError } = await supabase.from("friend_requests").insert({ sender_id: user.id, recipient_id: player.id });
    if (sendError) setError(sendError.code === "23505" ? "You already have an active request or friendship with this player." : sendError.message);
    else { setMessage("Friend request sent to @" + player.username + "."); await load(user); }
    setBusy("");
  }

  async function respond(row: RequestView, status: "accepted" | "declined") {
    if (!supabase || !user) return;
    setBusy(row.id); setError(""); setMessage("");
    const { error: actionError } = await supabase.from("friend_requests").update({ status, updated_at: new Date().toISOString() }).eq("id", row.id).eq("recipient_id", user.id).eq("status", "pending");
    if (actionError) setError(actionError.message);
    else { setMessage(status === "accepted" ? "You're now friends with @" + row.other.username + "." : "Request declined."); await load(user); }
    setBusy("");
  }

  async function remove(row: RequestView) {
    if (!supabase || !user) return;
    setBusy(row.id); setError(""); setMessage("");
    const { error: actionError } = await supabase.from("friend_requests").delete().eq("id", row.id);
    if (actionError) setError(actionError.message);
    else { setMessage(row.status === "accepted" ? "Friend removed." : "Friend request cancelled."); await load(user); }
    setBusy("");
  }

  const incoming = requests.filter((row) => row.status === "pending" && row.recipient_id === user?.id);
  const outgoing = requests.filter((row) => row.status === "pending" && row.sender_id === user?.id);
  const friends = requests.filter((row) => row.status === "accepted");
  const known = new Set(requests.map((row) => row.other.id));

  if (loading) return <main className="friends-shell"><div className="dashboard-loading">Opening your community…</div></main>;
  if (!user) return <main className="friends-shell"><nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link></nav><section className="friends-empty"><h1>YOUR PEOPLE <em>AWAIT.</em></h1><p>Sign in to send friend requests and build your chess circle.</p><Link className="primary" href="/#account">SIGN IN ↗</Link></section></main>;

  return (
    <main className="friends-shell">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/dashboard">DASHBOARD</Link><Link className="nav-link" href="/players">PLAYERS</Link></div></nav>
      <header className="friends-hero"><div className="section-kicker">YOUR CHESS CIRCLE</div><h1>FRIENDS & <em>RIVALS.</em></h1><p>Connect with players, accept challenges and grow your Chess Legends network.</p><div className="friends-counts"><span><strong>{friends.length}</strong> FRIENDS</span><span><strong>{incoming.length}</strong> REQUESTS TO YOU</span><span><strong>{outgoing.length}</strong> SENT REQUESTS</span></div></header>
      <section className="friends-content">
        {message && <p className="friends-feedback">{message}</p>}
        {error && <p className="friends-error">{error}</p>}
        <div className="friends-panel"><div className="section-kicker">DISCOVER THE COMMUNITY</div><h2>FIND YOUR <em>NEXT RIVAL.</em></h2><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search username or display name…" aria-label="Search players to add" /><div className="friends-list">
          {players.filter((player) => !known.has(player.id)).map((player) => <article className="friend-row" key={player.id}><div className="friend-identity">{player.avatar_url ? <img src={player.avatar_url} alt="" /> : <div className="friend-avatar">{(player.display_name || player.username).charAt(0).toUpperCase()}</div>}<div><strong>{player.display_name || player.username}</strong><small>@{player.username}</small></div></div><button className="friend-button" disabled={busy === player.id} onClick={() => void sendRequest(player)}>{busy === player.id ? "SENDING…" : "ADD FRIEND +"}</button></article>)}
          {players.filter((player) => !known.has(player.id)).length === 0 && <p className="friends-muted">No new players found. Try another search.</p>}
        </div></div>
        <div className="friends-columns">
          <div className="friends-panel"><div className="section-kicker">AWAITING YOUR RESPONSE</div><h2>INCOMING <em>REQUESTS.</em></h2>
            {incoming.length ? incoming.map((row) => <article className="friend-row" key={row.id}><div className="friend-identity"><div className="friend-avatar">{(row.other.display_name || row.other.username).charAt(0).toUpperCase()}</div><div><strong>{row.other.display_name || row.other.username}</strong><small>@{row.other.username}</small></div></div><div className="friend-controls"><button className="friend-button" disabled={!!busy} onClick={() => void respond(row, "accepted")}>ACCEPT</button><button className="friend-quiet" disabled={!!busy} onClick={() => void respond(row, "declined")}>DECLINE</button></div></article>) : <p className="friends-muted">No incoming requests right now.</p>}
          </div>
          <div className="friends-panel"><div className="section-kicker">YOUR NETWORK</div><h2>MY <em>FRIENDS.</em></h2>
            {friends.length ? friends.map((row) => <article className="friend-row" key={row.id}><div className="friend-identity"><div className="friend-avatar">{(row.other.display_name || row.other.username).charAt(0).toUpperCase()}</div><div><strong>{row.other.display_name || row.other.username}</strong><small>@{row.other.username}</small></div></div><button className="friend-quiet" disabled={!!busy} onClick={() => void remove(row)}>REMOVE</button></article>) : <p className="friends-muted">Your friends list is empty. Find a player above to get started.</p>}
          </div>
        </div>
        <div className="friends-panel"><div className="section-kicker">OUTBOUND</div><h2>SENT <em>REQUESTS.</em></h2>
          {outgoing.length ? outgoing.map((row) => <article className="friend-row" key={row.id}><div className="friend-identity"><div className="friend-avatar">{(row.other.display_name || row.other.username).charAt(0).toUpperCase()}</div><div><strong>{row.other.display_name || row.other.username}</strong><small>@{row.other.username}</small></div></div><button className="friend-quiet" disabled={!!busy} onClick={() => void remove(row)}>CANCEL</button></article>) : <p className="friends-muted">No pending requests sent.</p>}
        </div>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
