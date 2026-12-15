"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Feedback = {
  id: string;
  user_id: string | null;
  category: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
};

const statuses = ["new", "reviewing", "planned", "in_progress", "completed"];
const categoryNames: Record<string, string> = {
  feature_suggestion: "Feature suggestion",
  bug_report: "Bug report",
  general_experience: "General experience",
  design_improvement: "Design improvement",
};

export default function AdminFeedbackPage() {
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState("");

  async function load() {
    if (!supabase) {
      setError("Supabase is not configured.");
      setLoading(false);
      return;
    }
    const { data: auth } = await supabase.auth.getUser();
    setUser(auth.user);
    if (!auth.user) {
      setError("Sign in with your administrator account.");
      setLoading(false);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("community_feedback")
      .select("id,user_id,category,message,status,admin_reply,created_at")
      .order("created_at", { ascending: false })
      .limit(100);
    if (queryError) setError(queryError.code === "42501" ? "Administrator access is required." : queryError.message);
    else setItems((data ?? []) as Feedback[]);
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  async function update(item: Feedback, status: string, reply: string) {
    if (!supabase) return;
    setSaving(item.id);
    const { error: updateError } = await supabase.from("community_feedback")
      .update({ status, admin_reply: reply.trim() || null, updated_at: new Date().toISOString() })
      .eq("id", item.id);
    setSaving("");
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, status, admin_reply: reply.trim() || null } : entry));
  }

  return (
    <main>
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><Link className="nav-link" href="/admin">ADMIN DASHBOARD</Link></nav>
      <section className="admin-wrap">
        <div className="section-kicker">PRIVATE COMMUNITY INBOX</div>
        <h1>PLAYER <em>FEEDBACK.</em></h1>
        <p className="directory-intro">Review suggestions and bug reports. Only manually authorized administrators can access this queue.</p>
        {loading ? <p>Loading feedback…</p> : error ? <div className="admin-lock"><h2>ACCESS CHECK</h2><p>{error}</p>{!user && <Link className="primary" href="/#account">Sign in ↗</Link>}</div> : items.length === 0 ? <div className="admin-lock"><h2>ALL CAUGHT UP.</h2><p>No feedback has been submitted yet.</p></div> : <div className="feedback-admin-list">
          {items.map((item) => <article className="feedback-admin-card" key={item.id}>
            <div className="feedback-admin-meta"><span>{categoryNames[item.category] || item.category}</span><time>{new Date(item.created_at).toLocaleString()}</time></div>
            <p>{item.message}</p>
            <label>STATUS
              <select value={item.status} onChange={(event) => void update(item, event.target.value, item.admin_reply || "")}>
                {statuses.map((status) => <option key={status} value={status}>{status.replace("_", " ")}</option>)}
              </select>
            </label>
            <label>ADMIN REPLY (OPTIONAL)
              <textarea rows={3} maxLength={2000} defaultValue={item.admin_reply || ""} id={"reply-" + item.id} placeholder="Internal note or response draft…" />
            </label>
            <button className="secondary-button" disabled={saving === item.id} onClick={() => {
              const field = document.getElementById("reply-" + item.id) as HTMLTextAreaElement | null;
              void update(item, item.status, field?.value || "");
            }}>{saving === item.id ? "SAVING…" : "SAVE REPLY"}</button>
          </article>)}
        </div>}
      </section>
    </main>
  );
}
