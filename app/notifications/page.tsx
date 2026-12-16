"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  created_at: string;
  read_at: string | null;
};

export default function NotificationsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const load = useCallback(async (uid: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.from("notifications")
      .select("id,type,title,body,href,created_at,read_at")
      .eq("recipient_id", uid)
      .order("created_at", { ascending: false }).limit(100);
    if (error) setNotice(error.message);
    else setItems((data ?? []) as Notification[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) { setNotice("Database connection unavailable."); setLoading(false); return; }
    let active = true;
    const init = async () => {
      const { data } = await supabase!.auth.getUser();
      if (!active) return;
      setUser(data.user);
      if (data.user) await load(data.user.id);
      else setLoading(false);
    };
    void init();
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    if (!supabase || !user) return;
    const channel = supabase.channel("notifications-" + user.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: "recipient_id=eq." + user.id }, () => {
        void load(user.id);
      }).subscribe();
    return () => { void supabase!.removeChannel(channel); };
  }, [user, load]);

  async function markRead(id: string) {
    if (!supabase || !user) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from("notifications").update({ read_at: now }).eq("id", id).eq("recipient_id", user.id);
    if (error) setNotice(error.message);
    else setItems((rows) => rows.map((row) => row.id === id ? { ...row, read_at: now } : row));
  }

  async function markAllRead() {
    if (!supabase || !user) return;
    const now = new Date().toISOString();
    const { error } = await supabase.from("notifications").update({ read_at: now }).eq("recipient_id", user.id).is("read_at", null);
    if (error) setNotice(error.message);
    else setItems((rows) => rows.map((row) => ({ ...row, read_at: row.read_at || now })));
  }

  const unread = items.filter((item) => !item.read_at).length;
  return (
    <main className="friends-shell">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/dashboard">DASHBOARD</Link><Link className="nav-link" href="/friends">FRIENDS</Link></div></nav>
      <section className="friends-wrap">
        <header className="friends-hero"><div className="section-kicker">YOUR COMMUNITY UPDATES</div><h1>NOTIFI<em>CATIONS.</em></h1><p>Friend requests, clan invitations, chess challenges and private messages.</p></header>
        {!user && !loading ? <div className="friends-empty"><p>Sign in to view your notifications.</p><Link className="primary" href="/#account">SIGN IN ↗</Link></div> : null}
        {user ? <section className="clan-invites-panel">
          <div className="clan-list-heading"><div className="section-kicker">{unread} UNREAD</div><button className="secondary-button" onClick={() => void markAllRead()} disabled={unread===0}>MARK ALL READ</button></div>
          {loading ? <p>Loading notifications…</p> : items.length === 0 ? <p className="messages-empty">You are all caught up. New activity will appear here.</p> : items.map((item) => (
            <article className="clan-invite-row" key={item.id} style={{ opacity: item.read_at ? 0.65 : 1 }}>
              <div><strong>{item.title}</strong><small>{item.body} · {new Date(item.created_at).toLocaleString()}</small></div>
              <div className="clan-invite-actions"><button className="secondary-button" onClick={() => void markRead(item.id)} disabled={Boolean(item.read_at)}>MARK READ</button><Link className="primary" href={item.href} onClick={() => void markRead(item.id)}>OPEN ↗</Link></div>
            </article>
          ))}
        </section> : null}
        {notice && <p role="status">{notice}</p>}
      </section>
    </main>
  );
}
