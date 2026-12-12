"use client";
import { useEffect,useState,type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export default function Home(){
 const [user,setUser]=useState<User|null>(null);
 const [mode,setMode]=useState<"signup"|"signin"|"reset"|"newpassword">("signup");
 const [username,setUsername]=useState("");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [newPassword,setNewPassword]=useState("");
 const [display,setDisplay]=useState("");
 const [bio,setBio]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!supabase){setMessage("Supabase is not configured. Add your project URL and publishable key in Vercel, then redeploy.");return;}
  supabase.auth.getUser().then(({data})=>setUser(data.user));
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,s)=>{setUser(s?.user??null);if(event==="PASSWORD_RECOVERY")setMode("newpassword");});
  return ()=>subscription.unsubscribe();
 },[]);
 async function auth(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");
  if(mode==="signup"){
   const clean=username.trim();
   const available=await supabase.rpc("is_username_available",{candidate:clean});
   if(available.error||available.data!==true){setBusy(false);setMessage(available.error?.message??"That username is already taken. Please choose another.");return;}
  }
  const r=mode==="signup"?await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin,data:{username:username.trim(),display_name:username.trim()}}}):await supabase.auth.signInWithPassword({email,password});
  setBusy(false);setMessage(r.error?.message??(mode==="signup"?"Account created. Check your email if confirmation is enabled.":"Signed in successfully."));
 }
 async function sendReset(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");
  const r=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:window.location.origin});
  setBusy(false);setMessage(r.error?.message??"Password reset email sent. Check your inbox.");
 }
 async function updatePassword(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");
  const r=await supabase.auth.updateUser({password:newPassword});
  setBusy(false);setMessage(r.error?.message??"Password updated successfully.");
  if(!r.error){setNewPassword("");setMode("signin");}
 }
 async function save(e:FormEvent){
  e.preventDefault();if(!supabase||!user)return;setBusy(true);setMessage("");
  const name=display.trim()||username||user.email?.split("@")[0]||"player";
  const r=await supabase.from("profiles").update({display_name:name,bio:bio.trim()}).eq("id",user.id);
  setBusy(false);setMessage(r.error?.message??"Profile updated.");
 }
 async function logout(){if(supabase)await supabase.auth.signOut();}
 return <main>
  <nav className="nav"><a className="brand" href="#">♞ CHESS LEGENDS</a><a className="nav-link" href="#account">PLAYER ACCOUNT</a></nav>
  <section className="hero"><div className="eyebrow">✦ THE NEXT MOVE IS YOURS</div><h1>PLAY WITH <em>PURPOSE.</em><br/>RISE TO LEGEND.</h1><p className="intro">Your arena for brilliant moves, fierce rivalries, and legendary communities. First, create your player identity.</p><div className="hero-actions"><a className="primary" href="#account">Enter the arena ↗</a></div><div className="stats"><div><strong>01</strong><span>CREATE YOUR IDENTITY</span></div><div><strong>02</strong><span>BUILD YOUR PROFILE</span></div><div><strong>03</strong><span>JOIN THE COMMUNITY</span></div></div></section>
  <section className="features"><div className="section-kicker">YOUR PLAYER IDENTITY</div><h2>YOUR ACCOUNT.<br/><em>YOUR LEGACY.</em></h2><div className="feature-grid"><article><b>♟</b><h3>Player Profile</h3><p>Choose a username and introduce yourself.</p></article><article><b>✦</b><h3>Your Progress</h3><p>Your future rating and achievements will live here.</p></article><article><b>⌘</b><h3>Account Control</h3><p>Securely sign in and manage your identity.</p></article></div></section>
  <section className="account" id="account"><div><div className="section-kicker">PLAYER ACCOUNT CENTER</div><h2>{user?"WELCOME BACK.":"TAKE YOUR"}<br/><em>{user?"PLAYER.":"SEAT AT THE BOARD."}</em></h2><p>{user?"Manage your Chess Legends profile.":"Create your player identity to get started."}</p></div>
   <div className="account-panel">{user?<><h3>{user.email}</h3><p>Player ID: {user.id}</p><form onSubmit={save}><label>Display name<input value={display} onChange={e=>setDisplay(e.target.value)} maxLength={40} placeholder="Your display name"/></label><label>About you<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={3} placeholder="Tell players about yourself"/></label><button className="submit" disabled={busy}>{busy?"Saving…":"Save profile ↗"}</button></form><button className="secondary-button" onClick={logout}>Sign out</button></>:<>{mode==="reset"?<><h3>Reset your password</h3><p>Enter your account email and we will send you a secure reset link.</p><form onSubmit={sendReset}><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label><button className="submit" disabled={busy}>{busy?"Sending…":"Send reset link ↗"}</button></form><button type="button" className="secondary-button" onClick={()=>{setMode("signin");setMessage("");}}>Back to sign in</button></>:mode==="newpassword"?<><h3>Choose a new password</h3><form onSubmit={updatePassword}><label>New password<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters"/></label><button className="submit" disabled={busy}>{busy?"Updating…":"Update password ↗"}</button></form></>:<><div className="tabs"><button type="button" className={mode==="signup"?"active":""} onClick={()=>{setMode("signup");setMessage("");}}>Create account</button><button type="button" className={mode==="signin"?"active":""} onClick={()=>{setMode("signin");setMessage("");}}>Sign in</button></div><form onSubmit={auth}>{mode==="signup"&&<label>Player username<input value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" placeholder="Choose a username"/></label>}<label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label><label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters"/></label><button className="submit" disabled={busy}>{busy?"Please wait…":mode==="signup"?"Create player account ↗":"Sign in ↗"}</button></form>{mode==="signin"&&<button type="button" className="text-button" onClick={()=>{setMode("reset");setMessage("");}}>Forgot password?</button>}</>}</>}{message&&<p className="message">{message}</p>}<small className="security-note">Secure authentication powered by Supabase.</small></div>
  </section><footer><a className="brand" href="#">♞ CHESS LEGENDS</a><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer>
 </main>;
}