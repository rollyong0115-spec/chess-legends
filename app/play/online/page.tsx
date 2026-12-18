"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type Challenge = {
  id: string; challenger_id: string; challenged_id: string; status: string; game_id: string | null;
  time_control: string; rated: boolean; created_at: string; expires_at: string; incoming: boolean;
  opponent: { id: string; username: string; display_name: string | null; avatar_url: string | null } | null;
};

export default function OnlineLobbyPage() {
  const [username, setUsername] = useState("");
  const [timeControl, setTimeControl] = useState("5+0");
  const [rated, setRated] = useState(false);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("Challenge a friend or invite any Chess Legends player by username.");

  const load = useCallback(async () => {
    const response = await fetch("/api/pvp?view=challenges", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok) { setNotice(payload.error || "Sign in to access online play."); return; }
    setChallenges(payload.challenges || []);
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 8000);
    return () => window.clearInterval(timer);
  }, [load]);

  async function sendChallenge(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("Sending your challenge…");
    try {
      const response = await fetch("/api/pvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "challenge", username, time_control: timeControl, rated }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not send challenge.");
      setUsername("");
      setNotice("Challenge sent! It will expire in 10 minutes if not answered.");
      await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  async function cancel(challenge: Challenge) {
    setBusy(true);
    try {
      const response = await fetch("/api/pvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "cancel", challenge_id: challenge.id }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not cancel challenge.");
      setNotice("Challenge canceled.");
      await load();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  async function respond(challenge: Challenge, accept: boolean) {
    setBusy(true);
    try {
      const response = await fetch("/api/pvp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "respond", challenge_id: challenge.id, accept }) });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Could not answer challenge.");
      if (accept) {
        if (typeof payload.game_id === "string" && /^[0-9a-f-]{36}$/i.test(payload.game_id)) {
          window.location.assign("/play/online/" + encodeURIComponent(payload.game_id));
          return;
        }
        setNotice(payload.error || "Challenge accepted, but the match link is missing. Refresh your invitations.");
        await load();
      } else {
        setNotice("Challenge declined.");
        await load();
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  return (
    <main className="page-shell online-lobby">
      <section className="page-hero">
        <div className="section-kicker">CHESS LEGENDS · LIVE MATCHMAKING</div>
        <h1>PLAY <em>ONLINE.</em></h1>
        <p>Challenge another player, accept an invitation, and play a real-time match. Every move is checked by the server.</p>
      </section>
      <div className="online-lobby-grid">
        <section className="surface-card online-challenge-card">
          <div className="section-kicker">NEW MATCH</div>
          <h2>CHALLENGE A <em>PLAYER.</em></h2>
          <form onSubmit={sendChallenge} className="online-challenge-form">
            <label>PLAYER USERNAME<input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Enter their username" minLength={3} maxLength={24} required /></label>
            <label>TIME CONTROL<select value={timeControl} onChange={(event) => setTimeControl(event.target.value)}><option value="1+0">Bullet · 1+0</option><option value="3+0">Blitz · 3+0</option><option value="3+2">Blitz · 3+2</option><option value="5+0">Blitz · 5+0</option><option value="10+0">Rapid · 10+0</option><option value="15+10">Rapid · 15+10</option></select></label>
            <label className="online-rated-choice"><input type="checkbox" checked={rated} onChange={(event) => setRated(event.target.checked)} /> RATED MATCH <small>Rating changes only after a completed game.</small></label>\n            <button className="button primary" type="submit" disabled={busy}>{busy ? "PLEASE WAIT…" : "SEND CHALLENGE ↗"}</button>
          </form>
          <p className="online-note">Friendly matches are unrated by default. Opt in to a rated match when you and your opponent want ELO on the line.</p>
        </section>
        <section className="surface-card online-inbox">
          <div className="section-kicker">CHALLENGE INBOX</div>
          <h2>YOUR <em>INVITATIONS.</em></h2>
          {challenges.length === 0 ? <p className="online-empty">No pending challenges. When someone invites you, it will appear here.</p> : (
            <div className="online-challenge-list">{challenges.map((challenge) => (
              <article className="online-challenge-row" key={challenge.id}>
                <div><strong>{challenge.opponent?.display_name || challenge.opponent?.username || "Chess player"}</strong><span>@{challenge.opponent?.username || "player"} · {challenge.time_control} · {challenge.rated ? "RATED" : "FRIENDLY"}</span><small>{challenge.incoming ? "INCOMING INVITATION" : "WAITING FOR THEIR RESPONSE"}</small></div>
                {challenge.status === "accepted" && challenge.game_id ? <Link className="button primary" href={"/play/online/" + challenge.game_id}>OPEN MATCH ↗</Link> : challenge.incoming ? <div className="online-challenge-actions"><button className="button primary" disabled={busy} onClick={() => void respond(challenge, true)}>ACCEPT</button><button className="button secondary" disabled={busy} onClick={() => void respond(challenge, false)}>DECLINE</button></div> : challenge.status === "pending" ? <div className="online-challenge-actions"><span className="online-pending">WAITING</span><button className="button secondary" disabled={busy} onClick={() => void cancel(challenge)}>CANCEL</button></div> : <span className="online-pending">ACCEPTED</span>}
              </article>
            ))}</div>
          )}
          <button className="button secondary online-refresh" onClick={() => void load()}>REFRESH INVITATIONS</button>
        </section>
      </div>
      <p className="online-feedback" aria-live="polite">{notice}</p>
      <p className="online-back"><Link href="/dashboard">← Back to dashboard</Link> · <Link href="/friends">Find friends</Link></p>
    </main>
  );
}
