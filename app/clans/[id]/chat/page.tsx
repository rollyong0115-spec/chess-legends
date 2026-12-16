"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Clan = { id: string; name: string; tag: string; chat_history_policy: "full" | "7_days" | "30_days" | "since_joining" };
type Member = { user_id: string; role: "leader" | "vice_leader" | "officer" | "member"; joined_at: string; username: string; display_name: string | null };
type ChatMessage = { id: string; clan_id: string; sender_id: string; body: string; created_at: string };

const historyOptions = [
  { value: "since_joining", label: "From joining date" },
  { value: "7_days", label: "Last 7 days" },
  { value: "30_days", label: "Last 30 days" },
  { value: "full", label: "Full history" },
] as const;

export default function ClanChatPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const clanId = params.id;
  const [user, setUser] = useState<User | null>(null);
  const [clan, setClan] = useState<Clan | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [historyStart, setHistoryStart] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");

  const myMembership = useMemo(() => members.find((member) => member.user_id === user?.id), [members, user]);
  const canManage = myMembership?.role === "leader" || myMembership?.role === "vice_leader" || myMembership?.role === "officer";
  const isLeader = myMembership?.role === "leader";

  const loadChat = useCallback(async (uid: string) => {
    if (!supabase) return;
    const [{ data: rows, error }, { data: access }] = await Promise.all([
      supabase.from("clan_chat_messages").select("id,clan_id,sender_id,body,created_at")
        .eq("clan_id", clanId).order("created_at", { ascending: true }).limit(250),
      supabase.from("clan_chat_access").select("history_start_at").eq("clan_id", clanId).eq("user_id", uid).maybeSingle(),
    ]);
    if (error) { setNotice(error.message); return; }
    setMessages((rows ?? []) as ChatMessage[]);
    setHistoryStart(access?.history_start_at ?? "");
  }, [clanId]);

  const loadPage = useCallback(async () => {
    if (!supabase) { setNotice("Database connection is unavailable."); setLoading(false); return; }
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) { router.push("/"); setLoading(false); return; }
    setUser(auth.user);
    const [{ data: clanRow, error: clanError }, { data: memberRows, error: memberError }] = await Promise.all([
      supabase.from("clans").select("id,name,tag,chat_history_policy").eq("id", clanId).maybeSingle(),
      supabase.from("clan_members").select("user_id,role,joined_at").eq("clan_id", clanId).order("joined_at"),
    ]);
    if (clanError || memberError) setNotice(clanError?.message || memberError?.message || "Unable to load clan.");
    if (!clanRow) { setNotice("Clan not found."); setLoading(false); return; }
    if (!memberRows?.some((member) => member.user_id === auth.user!.id)) {
      setNotice("You must be a current clan member to view this chat.");
      setLoading(false);
      return;
    }
    setClan(clanRow as Clan);
    const ids = (memberRows ?? []).map((member) => member.user_id);
    const { data: profiles } = ids.length
      ? await supabase.from("profiles").select("id,username,display_name").in("id", ids)
      : { data: [] };
    const profileMap = new Map((profiles ?? []).map((profile) => [profile.id, profile]));
    setMembers((memberRows ?? []).map((member) => ({
      ...member,
      username: profileMap.get(member.user_id)?.username ?? "player",
      display_name: profileMap.get(member.user_id)?.display_name ?? null,
    })) as Member[]);
    await loadChat(auth.user.id);
    setLoading(false);
  }, [clanId, loadChat, router]);

  useEffect(() => { void loadPage(); }, [loadPage]);

  useEffect(() => {
    if (!supabase || !user) return;
    const channel = supabase.channel("clan-chat-" + clanId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "clan_chat_messages", filter: "clan_id=eq." + clanId }, () => {
        void loadChat(user.id);
      }).subscribe();
    return () => { void supabase!.removeChannel(channel); };
  }, [clanId, user, loadChat]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!supabase || !user || !body || busy) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.from("clan_chat_messages").insert({ clan_id: clanId, sender_id: user.id, body });
    if (error) setNotice(error.message);
    else { setDraft(""); await loadChat(user.id); }
    setBusy(false);
  }

  async function changeHistory(value: string) {
    if (!supabase || !canManage || !historyOptions.some((option) => option.value === value)) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.from("clans").update({ chat_history_policy: value }).eq("id", clanId);
    if (error) setNotice(error.message);
    else {
      setClan((current) => current ? { ...current, chat_history_policy: value as Clan["chat_history_policy"] } : current);
      setNotice("History setting saved. It applies only to members who join from now on.");
    }
    setBusy(false);
  }

  async function changeRole(member: Member, role: "member" | "officer" | "vice_leader") {
    if (!supabase || !isLeader || member.role === "leader") return;
    setBusy(true); setNotice("");
    const { error } = await supabase.from("clan_members").update({ role }).eq("clan_id", clanId).eq("user_id", member.user_id);
    if (error) setNotice(error.message);
    else {
      setMembers((current) => current.map((item) => item.user_id === member.user_id ? { ...item, role } : item));
      setNotice("Clan role updated.");
    }
    setBusy(false);
  }

  async function sendInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const username = inviteUsername.trim().replace(/^@/, "");
    if (!supabase || !user || !canManage || !username || busy) return;
    setBusy(true); setNotice("");
    const { data: target, error: lookupError } = await supabase.from("profiles").select("id,username").ilike("username", username).maybeSingle();
    if (lookupError || !target) { setNotice("We couldn’t find that username."); setBusy(false); return; }
    if (target.id === user.id) { setNotice("You can’t invite yourself."); setBusy(false); return; }
    const { data: existingMembership } = await supabase.from("clan_members").select("clan_id").eq("user_id", target.id).maybeSingle();
    if (existingMembership) { setNotice("That player is already in a clan and must leave it before joining yours."); setBusy(false); return; }
    const { error } = await supabase.from("clan_invites").insert({ clan_id: clanId, invited_user_id: target.id, invited_by: user.id });
    setBusy(false);
    if (error) setNotice(error.code === "23505" ? "There is already a pending invitation for this player." : error.message);
    else { setInviteUsername(""); setNotice("Invitation sent to @" + target.username + "."); }
  }

  if (loading) return <main className="clan-chat-page"><div className="clan-chat-wrap">Loading clan chat…</div></main>;

  return (
    <main className="clan-chat-page">
      <section className="clan-chat-wrap">
        <Link className="feedback-back" href="/clans">← All clans</Link>
        {clan ? <>
          <div className="section-kicker">[{clan.tag}] CLAN COMMUNICATION</div>
          <h1>{clan.name}<br/><em>CHAT ROOM.</em></h1>
          <p className="clan-chat-intro">A private room for current clan members. Removed members lose access immediately.</p>
          {notice && <p className="message" role="status">{notice}</p>}
          <div className="clan-chat-layout">
            <section className="clan-chat-panel">
              <header className="clan-chat-header"><strong>♜ {clan.name}</strong><span>{members.length} MEMBERS</span></header>
              <div className="clan-chat-history">
                {messages.length === 0 ? <p className="messages-empty">No messages in your available history yet. Start the conversation!</p> : messages.map((message) => {
                  const sender = members.find((member) => member.user_id === message.sender_id);
                  return <article key={message.id} className={message.sender_id === user?.id ? "chat-bubble mine" : "chat-bubble"}>
                    <strong className="clan-chat-sender">{sender?.display_name || sender?.username || "Clan member"}</strong>
                    <p>{message.body}</p><time>{new Date(message.created_at).toLocaleString()}</time>
                  </article>;
                })}
              </div>
              <form className="messages-compose" onSubmit={sendMessage}>
                <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={2} placeholder="Message your clan…" required/>
                <button className="submit" disabled={busy || !draft.trim()}>{busy ? "Sending…" : "Send ↗"}</button>
              </form>
            </section>
            <aside className="clan-chat-side">
              <h2>MEMBERS <span>{members.length}</span></h2>
              {members.map((member) => <div className="clan-chat-member" key={member.user_id}>
                <div><strong>{member.display_name || member.username}</strong><small>@{member.username} · {member.role.toUpperCase()}</small></div>
                {isLeader && member.role !== "leader" && <select aria-label={"Role for " + member.username} value={member.role} disabled={busy} onChange={(event) => void changeRole(member, event.target.value as "member" | "officer" | "vice_leader")}>
                  <option value="member">Member</option><option value="officer">Officer</option><option value="vice_leader">Vice Leader</option>
                </select>}
              </div>)}
              {canManage && <form className="clan-invite-form" onSubmit={sendInvite}><div className="section-kicker">GROW YOUR TEAM</div><label>INVITE BY USERNAME<input value={inviteUsername} onChange={(event) => setInviteUsername(event.target.value)} maxLength={30} placeholder="@playername" required /></label><button className="submit" disabled={busy || !inviteUsername.trim()}>SEND CLAN INVITE ↗</button><p>Only players who are not already in a clan can accept.</p></form>}
              {canManage && <div className="clan-chat-settings">
                <div className="section-kicker">NEW MEMBER HISTORY</div>
                <label>WHAT CAN NEW MEMBERS READ?
                  <select value={clan.chat_history_policy} disabled={busy} onChange={(event) => void changeHistory(event.target.value)}>
                    {historyOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
                  </select>
                </label>
                <p>Only affects people who join after the setting is saved. Existing members keep their original access.</p>
                {isLeader && <small>As leader, you can appoint or remove officers.</small>}
              </div>}
              {historyStart && <p className="clan-chat-access-note">Your history access: {historyStart === "-infinity" ? "Full conversation history" : new Date(historyStart).toLocaleString()}</p>}
            </aside>
          </div>
          <p className="messages-safety">Keep your clan welcoming. Do not share passwords, OTPs, or private financial information in chat.</p>
        </> : <div className="admin-lock"><h2>CLAN CHAT UNAVAILABLE</h2><p>{notice || "You may not be a member of this clan."}</p><Link className="primary" href="/clans">Back to clans</Link></div>}
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
