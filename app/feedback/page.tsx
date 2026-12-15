"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

const categories = [
  { value: "feature_suggestion", label: "Feature suggestion" },
  { value: "bug_report", label: "Bug report" },
  { value: "general_experience", label: "General experience" },
  { value: "design_improvement", label: "Design improvement" },
];

export default function FeedbackPage() {
  const [category, setCategory] = useState("feature_suggestion");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [success, setSuccess] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setNotice("Feedback is temporarily unavailable. Please try again later.");
      return;
    }
    const clean = message.trim();
    if (clean.length < 20 || clean.length > 2000) {
      setNotice("Please write between 20 and 2,000 characters.");
      return;
    }
    setBusy(true);
    setNotice("");
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from("community_feedback").insert({
      user_id: auth.user?.id ?? null,
      category,
      message: clean,
    });
    setBusy(false);
    if (error) {
      setNotice("We couldn't send that feedback: " + error.message);
      return;
    }
    setSuccess(true);
    setMessage("");
    setNotice("Thanks for helping Chess Legends improve. Your feedback has been sent.");
  }

  return (
    <main className="feedback-page">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><Link className="nav-link" href="/dashboard">DASHBOARD</Link></nav>
      <section className="feedback-wrap">
        <div className="section-kicker">HELP SHAPE THE NEXT MOVE</div>
        <h1>YOUR VOICE.<br /><em>OUR NEXT MOVE.</em></h1>
        <p className="feedback-intro">Tell us what is working, what is broken, or what you would love to see next. You can submit feedback with or without an account.</p>
        <form className="feedback-panel" onSubmit={submit}>
          <label>WHAT IS THIS ABOUT?
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {categories.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label>YOUR FEEDBACK
            <textarea value={message} onChange={(event) => setMessage(event.target.value)} minLength={20} maxLength={2000} rows={7} required placeholder="Share the details. If it's a bug, tell us what you expected and what happened." />
            <small className="field-note">{message.length}/2,000 characters · At least 20 characters</small>
          </label>
          <button className="submit" type="submit" disabled={busy || success}>{busy ? "SENDING…" : success ? "SENT ✓" : "SEND FEEDBACK ↗"}</button>
          {notice && <p className={success ? "feedback-success" : "feedback-notice"} role="status">{notice}</p>}
        </form>
        <p className="feedback-privacy">Please avoid including passwords, payment details, or other sensitive personal information.</p>
        <Link className="feedback-back" href="/">← Back to Chess Legends</Link>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
