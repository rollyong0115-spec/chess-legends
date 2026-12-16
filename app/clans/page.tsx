"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Clan = { id: string; name: string; tag: string; description: string | null; creator_id: string; created_at: string };
type Membership = { clan_id: string; user_id: string; role: "leader" | "vice_leader" | "officer" | "member" };
type Invite = { id: string; clan_id: string; invited_by: string; created_at: string; clans: { name: string; tag: string } | null };

export default function ClansPage() {
  const [user, setUser] = useState<User | null>(null);
  const [clans, setClans] = useState<Clan[]>([]);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [showSupport, setShowSupport] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);

  async function load() {
    if (!supabase) return;
    const { data: auth } = await supabase.auth.getUser();
    setUser(auth.user);
    const [{ data: clanRows }, { data: memberRows }] = await Promise.all([
      supabase.from("clans").select("id,name,tag,description,creator_id,created_at").order("created_at", { ascending: false }),
      supabase.from("clan_members").select("clan_id,user_id,role"),
    ]);
    setClans((clanRows ?? []) as Clan[]);
    setMemberships((memberRows ?? []) as Membership[]);
    if (auth.user) {
      const { data: inviteRows } = await supabase.from("clan_invites")
        .select("id,clan_id,invited_by,created_at,clans(name,tag)")
        .eq("invited_user_id", auth.user.id).eq("status", "pending").order("created_at", { ascending: false });
      setInvites((inviteRows ?? []) as unknown as Invite[]);
    } else setInvites([]);
  }

  useEffect(() => { void load(); }, []);

  async function createClan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !user) return;
    if (myMemberships.length) { setNotice("You already belong to a clan. Leave your current clan before creating another."); return; }
    const cleanName = name.trim();
    const cleanTag = tag.trim().toUpperCase();
    if (cleanName.length < 3 || cleanName.length > 30 || !/^[A-Z0-9]{2,6}$/.test(cleanTag)) {
      setNotice("Use a clan name of 3–30 characters and a tag of 2–6 letters or numbers.");
      return;
    }
    setBusy(true);
    setNotice("");
    const { error } = await supabase.from("clans").insert({
      name: cleanName,
      tag: cleanTag,
      description: description.trim() || null,
      creator_id: user.id,
    });
    setBusy(false);
    if (error) {
      setNotice(error.code === "23505" ? "That clan name or tag is already taken." : error.message);
      return;
    }
    setName(""); setTag(""); setDescription("");
    setNotice("Your clan has been created. You are its leader. Creation is free!");
    setShowSupport(true);
    await load();
  }

  async function joinClan(clanId: string) {
    if (!supabase || !user) return;
    if (myMemberships.length) {
      setNotice("You can only belong to one clan at a time. Leave your current clan before joining another.");
      return;
    }
    setBusy(true); setNotice("");
    const { error } = await supabase.from("clan_members").insert({ clan_id: clanId, user_id: user.id, role: "member" });
    setBusy(false);
    if (error) setNotice(error.code === "23505" ? "You are already in a clan. Leave it before joining another." : error.message);
    else { setNotice("You joined the clan. Welcome aboard!"); await load(); }
  }

  async function respondToInvite(inviteId: string, accept: boolean) {
    if (!supabase || !user || busy) return;
    setBusy(true); setNotice("");
    const result = accept
      ? await supabase.rpc("accept_clan_invite", { p_invite_id: inviteId })
      : await supabase.from("clan_invites").update({ status: "declined", responded_at: new Date().toISOString() }).eq("id", inviteId);
    setBusy(false);
    if (result.error) setNotice(result.error.message);
    else { setNotice(accept ? "Welcome to your new clan!" : "Invitation declined."); await load(); }
  }

  async function leaveClan(clanId: string) {
    if (!supabase || !user) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.from("clan_members").delete().eq("clan_id", clanId).eq("user_id", user.id);
    setBusy(false);
    if (error) setNotice(error.message);
    else { setNotice("You left the clan."); await load(); }
  }

  const myMemberships = memberships.filter((membership) => membership.user_id === user?.id);

  return (
    <main className="clans-page">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/dashboard">DASHBOARD</Link><Link className="nav-link" href="/players">PLAYERS</Link></div></nav>
      <section className="clans-wrap">
        <div className="section-kicker">FIND YOUR PEOPLE</div>
        <h1>YOUR CLAN.<br /><em>YOUR LEGACY.</em></h1>
        <p className="clans-intro">Create a team, find fellow players, and build a name together. Creating and joining a clan is free for everyone.</p>
        {!user ? <div className="admin-lock"><h2>PLAYER SIGN-IN REQUIRED</h2><p>Sign in to create a clan or join an existing one.</p><Link className="primary" href="/#account">Sign in ↗</Link></div> : <>
          <form className="clan-create-panel" onSubmit={createClan}>
            <div className="section-kicker">START A NEW TEAM · FREE</div>
            <h2>CREATE A <em>CLAN.</em></h2>
            <label>CLAN NAME<input value={name} onChange={(event) => setName(event.target.value)} minLength={3} maxLength={30} required placeholder="e.g. Knights of Manila" /></label>
            <label>CLAN TAG<input value={tag} onChange={(event) => setTag(event.target.value.toUpperCase())} minLength={2} maxLength={6} required placeholder="e.g. KNGHT" /></label>
            <label>DESCRIPTION (OPTIONAL)<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={240} rows={3} placeholder="What is your clan about?" /></label>
            <button className="submit" type="submit" disabled={busy || myMemberships.length > 0}> {myMemberships.length > 0 ? "YOU ALREADY HAVE A CLAN" : busy ? "PLEASE WAIT…" : "CREATE CLAN — FREE ↗"} </button>
            <p className="clan-note">After creation, you may see an optional way to support Chess Legends. No donation is required to create or join a clan.</p>
          </form>
          {notice && <p className="feedback-success" role="status">{notice}</p>}
          {showSupport && <div className="clan-support-prompt"><div><strong>Enjoying your new clan?</strong><p>You can optionally help keep Chess Legends growing. No pressure — your clan is already yours.</p></div><div className="clan-support-actions"><Link className="primary" href="/donate">SUPPORT CHESS LEGENDS ↗</Link><button type="button" className="text-button" onClick={() => setShowSupport(false)}>Maybe later</button></div></div>}
        </>}
        {invites.length > 0 && <section className="clan-invites-panel"><div className="section-kicker">YOU HAVE BEEN INVITED</div><h2>CLAN <em>INVITATIONS.</em></h2>{invites.map((invite) => <article className="clan-invite-row" key={invite.id}><div><strong>{invite.clans?.name || "Chess Legends clan"}</strong><small>[{invite.clans?.tag || "CLAN"}] · Invitation pending</small></div><div className="clan-invite-actions"><button className="submit" disabled={busy || myMemberships.length > 0} onClick={() => void respondToInvite(invite.id, true)}>ACCEPT</button><button className="secondary-button" disabled={busy} onClick={() => void respondToInvite(invite.id, false)}>DECLINE</button></div></article>)}{myMemberships.length > 0 && <p className="clan-note">Leave your current clan before accepting another invitation.</p>}</section>}
        <div className="clan-list-heading"><div className="section-kicker">COMMUNITY TEAMS</div><h2>FIND YOUR <em>CLAN.</em></h2></div>
        {clans.length === 0 ? <div className="admin-lock"><h2>THE FIRST CLAN STARTS HERE.</h2><p>No clans have been created yet. Be the first to build one.</p></div> : <div className="clan-grid">
          {clans.map((clan) => {
            const count = memberships.filter((membership) => membership.clan_id === clan.id).length;
            const mine = myMemberships.find((membership) => membership.clan_id === clan.id);
            return <article className="clan-card" key={clan.id}>
              <div className="clan-emblem">♜</div><span className="clan-tag">[{clan.tag}]</span>
              <h3>{clan.name}</h3><p>{clan.description || "A Chess Legends community clan."}</p>
              <div className="clan-card-meta"><span>{count} {count === 1 ? "PLAYER" : "PLAYERS"}</span><span>{mine?.role === "leader" ? "CLAN LEADER" : mine?.role === "officer" ? "OFFICER" : mine ? "MEMBER" : "OPEN"}</span></div>
              {user && (mine ? <div className="clan-card-actions"><Link className="primary" href={`/clans/${clan.id}/chat`}>OPEN CLAN CHAT ↗</Link>{mine.role === "leader" ? <span className="clan-leader-note">You lead this clan</span> : <button className="secondary-button" disabled={busy} onClick={() => void leaveClan(clan.id)}>LEAVE CLAN</button>}</div> : <button className="submit" disabled={busy || myMemberships.length > 0} onClick={() => void joinClan(clan.id)}>{myMemberships.length > 0 ? "ALREADY IN A CLAN" : "JOIN CLAN ↗"}</button>)}
            </article>;
          })}
        </div>}
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
