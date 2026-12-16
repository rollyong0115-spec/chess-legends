"use client";

import { Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Friend = { id: string; username: string; display_name: string | null; avatar_url: string | null };
type Message = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string; read_at: string | null };

function MessagesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedRecipient = searchParams.get("to") || "";
  const [user, setUser] = useState<User | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  const [selected, setSelected] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const loadThread = useCallback(async (uid: string, friendId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.from("direct_messages")
      .select("id,sender_id,recipient_id,body,created_at,read_at")
      .or(`and(sender_id.eq.${uid},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${uid})`)
      .order("created_at", { ascending: true }).limit(100);
    if (error) { setNotice(error.message); return; }
    setMessages((data ?? []) as Message[]);
    const unreadIds = (data ?? []).filter((m: Message) => m.recipient_id === uid && !m.read_at).map((m: Message) => m.id);
    if (unreadIds.length) {
      await supabase.from("direct_messages").update({ read_at: new Date().toISOString() }).in("id", unreadIds);
    }
  }, []);

  useEffect(() => {
    if (!supabase) { setNotice("Database connection is unavailable."); setLoading(false); return; }
    let alive = true;
    const init = async () => {
      const { data: auth } = await supabase!.auth.getUser();
      if (!alive) return;
      if (!auth.user) { setLoading(false); router.push("/"); return; }
      setUser(auth.user);
      const { data: requests, error } = await supabase!.from("friend_requests")
        .select("sender_id,recipient_id").eq("status", "accepted");
      if (error) { setNotice(error.message); setLoading(false); return; }
      const ids = [...new Set((requests ?? []).map((r: {sender_id:string;recipient_id:string}) => r.sender_id === auth.user!.id ? r.recipient_id : r.sender_id).filter((id: string) => id !== auth.user!.id))];
      if (ids.length) {
        const { data: profiles, error: profileError } = await supabase!.from("profiles").select("id,username,display_name,avatar_url").in("id", ids).order("username");
        if (profileError) setNotice(profileError.message);
        if (alive && profiles) {
          setFriends(profiles as Friend[]);
          setSelected((current) => (requestedRecipient && ids.includes(requestedRecipient) ? requestedRecipient : current || profiles[0]?.id || ""));
        }
      }
      if (alive) setLoading(false);
    };
    void init();
    return () => { alive = false; };
  }, [router, requestedRecipient]);

  useEffect(() => {
    if (!supabase || !user || !selected) { setMessages([]); return; }
    void loadThread(user.id, selected);
    const channel = supabase.channel("direct-messages-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "direct_messages" }, (payload) => {
        const row = (payload.new ?? payload.old) as Message;
        if (row && (row.sender_id === user.id || row.recipient_id === user.id)) void loadThread(user.id, selected);
      }).subscribe();
    return () => { void supabase!.removeChannel(channel); };
  }, [user, selected, loadThread]);

  const selectedFriend = useMemo(() => friends.find((friend) => friend.id === selected) ?? null, [friends, selected]);

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const body = draft.trim();
    if (!supabase || !user || !selected || !body || busy) return;
    setBusy(true); setNotice("");
    const { error } = await supabase.from("direct_messages").insert({ sender_id: user.id, recipient_id: selected, body });
    if (error) setNotice(error.message);
    else { setDraft(""); await loadThread(user.id, selected); }
    setBusy(false);
  }

  return (
    <main className="messages-page">
      <section className="messages-wrap">
        <div className="section-kicker">PLAYER COMMUNICATION</div>
        <h1>YOUR <em>INBOX.</em></h1>
        <p className="messages-intro">Private conversations with players who are already your friends. Add friends from the player directory to start chatting.</p>
        <div className="messages-shell">
          <aside className="messages-friends">
            <div className="messages-list-title">FRIENDS <span>{friends.length}</span></div>
            {loading ? <p className="messages-empty">Loading your inbox…</p> : friends.length === 0 ? <p className="messages-empty">No accepted friends yet. Find a player and send a friend request first.</p> : friends.map((friend) => (
              <button key={friend.id} className={selected === friend.id ? "message-friend active" : "message-friend"} onClick={() => setSelected(friend.id)}>
                <span className="message-avatar">{friend.avatar_url ? <img src={friend.avatar_url} alt=""/> : (friend.display_name || friend.username).charAt(0).toUpperCase()}</span>
                <span><strong>{friend.display_name || friend.username}</strong><small>@{friend.username}</small></span>
              </button>
            ))}
            <Link className="messages-find-link" href="/players">Find players ↗</Link>
          </aside>
          <section className="messages-thread">
            {selectedFriend ? <>
              <header className="messages-thread-head"><div><strong>{selectedFriend.display_name || selectedFriend.username}</strong><small>@{selectedFriend.username}</small></div><Link href={`/players/${encodeURIComponent(selectedFriend.username)}`}>View profile ↗</Link></header>
              <div className="messages-history">
                {messages.length === 0 ? <p className="messages-empty">No messages yet. Say hello and start the conversation.</p> : messages.map((message) => <article key={message.id} className={message.sender_id === user?.id ? "chat-bubble mine" : "chat-bubble"}><p>{message.body}</p><time>{new Date(message.created_at).toLocaleString()}</time></article>)}
              </div>
              <form className="messages-compose" onSubmit={sendMessage}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} rows={2} placeholder="Write a message…" required/><button className="submit" disabled={busy || !draft.trim()}>{busy ? "Sending…" : "Send ↗"}</button></form>
            </> : <div className="messages-no-selection"><span>✉</span><h2>Your conversations start here.</h2><p>Select a friend or find someone to play with.</p><Link className="primary" href="/players">Find players ↗</Link></div>}
          </section>
        </div>
        {notice && <p className="message">{notice}</p>}
        <p className="messages-safety">Be respectful. Never share passwords, OTPs, financial details, or other sensitive information in chat. Messages are visible only to their sender and recipient.</p>
        <Link className="feedback-back" href="/dashboard">← Back to dashboard</Link>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}

export default function MessagesPage() {
  return <Suspense fallback={<main className="messages-page"><div className="messages-wrap">Loading inbox…</div></main>}><MessagesPageContent /></Suspense>;
}
