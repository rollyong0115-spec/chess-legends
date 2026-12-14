"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const lessons = [
  { id: "pieces", level: "01", title: "Meet the pieces", time: "5 MIN", summary: "Learn the names, values and jobs of all six chess pieces.", task: "Point out the king, queen, rooks, bishops, knights and pawns on the practice board.", tip: "Remember: the king is precious. Protect it above everything else." },
  { id: "movement", level: "02", title: "How pieces move", time: "8 MIN", summary: "Understand how every piece travels and captures.", task: "In an untimed practice game, move each type of piece at least once.", tip: "The knight is the only piece that can jump over other pieces." },
  { id: "check", level: "03", title: "Check & checkmate", time: "7 MIN", summary: "Learn what check means, how to escape it and how games end.", task: "When your king is in check, find a legal move that blocks, captures the attacker or moves the king.", tip: "You may never make a move that leaves your own king in check." },
  { id: "opening", level: "04", title: "Your first opening", time: "8 MIN", summary: "Develop pieces, contest the center and get your king safe.", task: "Try moving a central pawn, developing a knight and developing a bishop.", tip: "Do not bring your queen out too early or move the same piece repeatedly without a reason." },
  { id: "tactics", level: "05", title: "Spot simple tactics", time: "10 MIN", summary: "Look for free pieces, forks, pins and checks before every move.", task: "Before making a move, ask: what is my opponent attacking, and what can I capture?", tip: "A knight fork attacks two or more enemy pieces at once." },
  { id: "first-game", level: "06", title: "Play your first full game", time: "15 MIN", summary: "Put the basics together in a complete game against the computer.", task: "Start an untimed beginner game, take your time and try to finish the game.", tip: "You do not need to win. Finishing a game and learning from it is the achievement." },
];

type Progress = { completed: string[]; unlockedAll: boolean };

export default function AcademyPage() {
  const [progress, setProgress] = useState<Progress>({ completed: [], unlockedAll: false });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("chess-legends-academy-progress");
      if (saved) {
        const parsed = JSON.parse(saved) as Progress;
        setProgress({ completed: Array.isArray(parsed.completed) ? parsed.completed.filter((id) => lessons.some((lesson) => lesson.id === id)) : [], unlockedAll: Boolean(parsed.unlockedAll) });
      }
    } catch {
      setProgress({ completed: [], unlockedAll: false });
    }
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) window.localStorage.setItem("chess-legends-academy-progress", JSON.stringify(progress));
  }, [progress, ready]);

  const xp = progress.completed.length * 50;
  const nextLesson = lessons.findIndex((lesson) => !progress.completed.includes(lesson.id));
  const badge = progress.completed.length >= 6 ? "Chess Foundations Graduate" : progress.completed.length >= 4 ? "Tactical Thinker" : progress.completed.length >= 2 ? "Piece Explorer" : progress.completed.length >= 1 ? "First Steps" : "Your first badge is waiting";
  const unlocked = useMemo(() => lessons.map((lesson, index) => progress.unlockedAll || index === 0 || progress.completed.includes(lessons[index - 1]?.id)), [progress]);

  function completeLesson(id: string) {
    setProgress((current) => current.completed.includes(id) ? current : { ...current, completed: [...current.completed, id] });
  }

  function unlockAll() {
    setProgress((current) => ({ ...current, unlockedAll: true }));
  }

  function resetProgress() {
    setProgress({ completed: [], unlockedAll: false });
  }

  return (
    <main className="academy-shell">
      <nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/learn">PIECE GUIDE</Link><Link className="nav-link" href="/practice">PRACTICE</Link><Link className="nav-link" href="/dashboard">DASHBOARD</Link></div></nav>
      <header className="academy-hero">
        <div className="section-kicker">CHESS LEGENDS · YOUR LEARNING PATH</div>
        <h1>FROM YOUR FIRST MOVE<br/><em>TO YOUR FIRST CHECKMATE.</em></h1>
        <p>Short lessons, simple missions and small wins. Learn chess at your own pace—no experience required.</p>
        <div className="academy-progress"><div><span>YOUR PROGRESS</span><strong>{progress.completed.length} / 6 lessons</strong></div><div className="academy-progress-track"><i style={{ width: (progress.completed.length / 6 * 100) + "%" }} /></div><div className="academy-rewards"><strong>{xp} XP</strong><span>{badge}</span></div></div>
        <div className="academy-actions"><Link className="primary" href="/practice">OPEN PRACTICE BOARD ↗</Link><button type="button" onClick={unlockAll}>I ALREADY KNOW THE BASICS · UNLOCK ALL</button></div>
      </header>
      <section className="academy-content">
        <div className="academy-section-heading"><div><div className="section-kicker">THE BEGINNER JOURNEY</div><h2>ONE LEVEL <em>AT A TIME.</em></h2></div><span>50 XP PER LESSON</span></div>
        <div className="academy-lessons">
          {lessons.map((lesson, index) => {
            const done = progress.completed.includes(lesson.id);
            const open = unlocked[index];
            return <article className={"academy-lesson" + (done ? " is-complete" : "") + (!open ? " is-locked" : "")} key={lesson.id}>
              <div className="academy-lesson-number">{done ? "✓" : open ? lesson.level : "🔒"}</div>
              <div className="academy-lesson-body"><div className="academy-lesson-meta"><span>LEVEL {lesson.level}</span><span>{lesson.time}</span>{done && <b>COMPLETED · +50 XP</b>}</div><h3>{lesson.title}</h3><p>{lesson.summary}</p><div className="academy-mission"><strong>YOUR MISSION</strong><span>{lesson.task}</span><small>COACH TIP · {lesson.tip}</small></div>
                {open ? <button type="button" onClick={() => completeLesson(lesson.id)} disabled={done}>{done ? "LESSON COMPLETED" : "MARK LESSON COMPLETE · +50 XP"}</button> : <span className="academy-locked-note">Complete the previous lesson to unlock this level.</span>}
              </div>
            </article>;
          })}
        </div>
        {progress.completed.length === 6 && <div className="academy-graduate"><div className="section-kicker">ACHIEVEMENT UNLOCKED</div><h2>CHESS FOUNDATIONS <em>GRADUATE.</em></h2><p>You completed the beginner journey. Keep practicing, then challenge yourself with harder AI levels.</p><Link className="primary" href="/practice">PLAY A STRONGER OPPONENT ↗</Link></div>}
        <div className="academy-footer-actions"><span>{nextLesson < 0 ? "All beginner lessons completed." : "Next up: " + lessons[nextLesson].title}</span><button type="button" onClick={resetProgress}>RESET MY PROGRESS</button></div>
      </section>
      <footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
    </main>
  );
}
