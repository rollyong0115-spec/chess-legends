"use client";
import { useEffect,useState,type FormEvent } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

type Game = {id:string;status:string;result:string|null;started_at:string|null;completed_at:string|null;time_control:string|null;white_player_id:string;black_player_id:string};
type Counts = {active:number;playing:number;watching:number;total_online:number};
const emptyCounts:Counts={active:0,playing:0,watching:0,total_online:0};

export default function Home(){
 const [user,setUser]=useState<User|null>(null);
 const [mode,setMode]=useState<"signup"|"signin"|"reset">("signup");
 const [username,setUsername]=useState("");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [display,setDisplay]=useState("");
 const [bio,setBio]=useState("");
 const [country,setCountry]=useState("");
 const [website,setWebsite]=useState("");
 const [opening,setOpening]=useState("");
 const [chessTitle,setChessTitle]=useState("");
 const [avatarUrl,setAvatarUrl]=useState("");
 const [avatarFile,setAvatarFile]=useState<File|null>(null);
 const [avatarPreview,setAvatarPreview]=useState("");
 const [savedUsername,setSavedUsername]=useState("");
 const [message,setMessage]=useState("");
 const [busy,setBusy]=useState(false);
 const [games,setGames]=useState<Game[]>([]);
 const [counts,setCounts]=useState<Counts>(emptyCounts);
 useEffect(()=>{
  if(!supabase)return;
  let alive=true;
  const refresh=async()=>{const {data}=await supabase!.rpc("get_live_player_counts");if(alive&&data?.[0])setCounts(data[0] as Counts);};
  void refresh();
  const timer=setInterval(()=>void refresh(),30000);
  return ()=>{alive=false;clearInterval(timer);};
 },[]);
 useEffect(()=>{
  if(!supabase){setMessage("Supabase is not configured. Add your project URL and publishable key in Vercel, then redeploy.");return;}
  supabase.auth.getUser().then(({data})=>setUser(data.user));
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,s)=>setUser(s?.user??null));
  return ()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{
  if(!supabase||!user)return;
  let alive=true;
  const loadProfile=async()=>{
   const {data}=await supabase!.from("profiles").select("username,display_name,bio,country,website_url,favorite_opening,chess_title,avatar_url").eq("id",user.id).maybeSingle();
   if(alive&&data){setUsername(data.username??"");setSavedUsername(data.username??"");setDisplay(data.display_name??"");setBio(data.bio??"");setCountry(data.country??"");setWebsite(data.website_url??"");setOpening(data.favorite_opening??"");setChessTitle(data.chess_title??"");setAvatarUrl(data.avatar_url??"");}
  };
  void loadProfile();
  return ()=>{alive=false;};
 },[user]);
 useEffect(()=>{
  if(!supabase||!user)return;
  let alive=true;
  const heartbeat=async()=>{await supabase!.from("player_presence").upsert({user_id:user.id,status:"active",last_seen:new Date().toISOString()},{onConflict:"user_id"});};
  const refreshCounts=async()=>{const {data}=await supabase!.rpc("get_live_player_counts");if(alive&&data?.[0])setCounts(data[0] as Counts);};
  const loadHistory=async()=>{const {data}=await supabase!.from("games").select("id,status,result,started_at,completed_at,time_control,white_player_id,black_player_id").or("white_player_id.eq."+user.id+",black_player_id.eq."+user.id).order("started_at",{ascending:false}).limit(12);if(alive&&data)setGames(data as Game[]);};
  void heartbeat();void refreshCounts();void loadHistory();
  const beat=setInterval(()=>{void heartbeat();void refreshCounts();},30000);
  const onVisibility=()=>{if(document.visibilityState==="visible")void heartbeat();};
  document.addEventListener("visibilitychange",onVisibility);
  return ()=>{alive=false;clearInterval(beat);document.removeEventListener("visibilitychange",onVisibility);void supabase!.from("player_presence").delete().eq("user_id",user.id);};
 },[user]);
 async function auth(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");
  if(mode==="signup"){
   const clean=username.trim();
   const available=await supabase.rpc("is_username_available",{candidate:clean});
   if(available.error||available.data!==true){setBusy(false);setMessage(available.error?.message??"That username is already taken. Please choose another.");return;}
  }
  const r=mode==="signup"?await supabase.auth.signUp({email,password,options:{emailRedirectTo:"https://chess-legends-eta.vercel.app",data:{username:username.trim(),display_name:username.trim()}}}):await supabase.auth.signInWithPassword({email,password});
  setBusy(false);setMessage(r.error?.message??(mode==="signup"?"Account created. Check your email if confirmation is enabled.":"Signed in successfully."));
 }
 async function sendReset(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");
  const r=await supabase.auth.resetPasswordForEmail(email.trim(),{redirectTo:"https://chess-legends-eta.vercel.app/reset-password"});
  setBusy(false);setMessage(r.error?.message?.toLowerCase().includes("rate limit")?"Supabase has temporarily limited password-reset emails because too many were requested. Please wait before trying again, then check Inbox and Spam.":r.error?.message??"Password reset email sent. Check Inbox and Spam.");
 }
 async function save(e:FormEvent){
  e.preventDefault();if(!supabase||!user)return;setBusy(true);setMessage("");
  const cleanUsername=username.trim();
  if(!/^[A-Za-z0-9_]{3,20}$/.test(cleanUsername)){setBusy(false);setMessage("Username must be 3–20 characters using letters, numbers, or underscores.");return;}
  if(cleanUsername.toLowerCase()!==savedUsername.trim().toLowerCase()){
   const availability=await supabase.rpc("is_username_available",{candidate:cleanUsername});
   if(availability.error){setBusy(false);setMessage("Could not verify username availability: "+availability.error.message);return;}
   if(availability.data!==true){setBusy(false);setMessage("That username is already taken. Please choose another.");return;}
  }
  const name=display.trim()||cleanUsername||user.email?.split("@")[0]||"player";
  let nextAvatar=avatarUrl;
  if(avatarFile){
   if(avatarFile.size>2*1024*1024){setBusy(false);setMessage("Please choose an image smaller than 2 MB.");return;}
   if(!["image/jpeg","image/png","image/webp"].includes(avatarFile.type)){setBusy(false);setMessage("Use a JPG, PNG, or WebP image.");return;}
   const ext=avatarFile.type==="image/png"?"png":avatarFile.type==="image/webp"?"webp":"jpg";
   const path=`${user.id}/${crypto.randomUUID()}.${ext}`;
   const upload=await supabase.storage.from("avatars").upload(path,avatarFile,{contentType:avatarFile.type,cacheControl:"3600",upsert:false});
   if(upload.error){setBusy(false);setMessage(upload.error.message);return;}
   nextAvatar=supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  }
  const r=await supabase.from("profiles").upsert({id:user.id,username:cleanUsername,display_name:name,bio:bio.trim(),country:country.trim()||null,website_url:website.trim()||null,favorite_opening:opening.trim()||null,chess_title:chessTitle||null,avatar_url:nextAvatar||null},{onConflict:"id"}).select("id").single();
  if(!r.error){setAvatarUrl(nextAvatar);setAvatarFile(null);setAvatarPreview("");setUsername(cleanUsername);setSavedUsername(cleanUsername);setMessage("Profile saved successfully.");}
  else setMessage(r.error.code==="23505"?"That username is already taken. Please choose another.":r.error.message);
  setBusy(false);
 }
 async function logout(){if(supabase){await supabase.from("player_presence").delete().eq("user_id",user?.id);await supabase.auth.signOut();}}
 return <main>
  <section className="hero hero-showcase">
   <div className="hero-copy">
    <div className="eyebrow">✦ THE NEXT MOVE IS YOURS</div>
    <h1>PLAY WITH <em>PURPOSE.</em><br/>RISE TO LEGEND.</h1>
    <p className="intro">A new home for brilliant moves, fierce rivalries, and legendary communities. Build your identity, challenge the arena, and write your own chess story.</p>
    <div className="hero-actions"><a className="primary" href="#account">Create your identity <span>↗</span></a><Link className="hero-explore" href="/bots">Explore Bot Arena <span>→</span></Link></div>
    <div className="stats"><div><strong>01</strong><span>CREATE YOUR IDENTITY</span></div><div><strong>02</strong><span>BUILD YOUR PROFILE</span></div><div><strong>03</strong><span>JOIN THE COMMUNITY</span></div></div>
   </div>
   <div className="hero-art" aria-hidden="true">
    <div className="hero-art-halo"></div><div className="hero-art-ring hero-art-ring-one"></div><div className="hero-art-ring hero-art-ring-two"></div>
    <div className="hero-art-grid"></div><div className="hero-king">♚</div>
    <div className="hero-art-caption"><span>THE ROYAL STANDARD</span><b>STRATEGY · HONOUR · LEGACY</b></div>
    <div className="hero-art-mark hero-art-mark-top">CHESS / 001</div><div className="hero-art-mark hero-art-mark-bottom">EST. FOR THE NEXT GENERATION</div>
   </div>
  </section>
  <section className="features"><div className="section-kicker">YOUR PLAYER IDENTITY</div><h2>YOUR ACCOUNT.<br/><em>YOUR LEGACY.</em></h2><div className="feature-grid"><article><b>♟</b><h3>Player Profile</h3><p>Choose a username and introduce yourself.</p></article><article><b>✦</b><h3>Your Progress</h3><p>Your future rating and achievements will live here.</p></article><article><b>⌘</b><h3>Account Control</h3><p>Securely sign in and manage your identity.</p></article></div></section>
  <section className="live-section"><div className="section-kicker">THE COMMUNITY RIGHT NOW</div><h2>THE ARENA IS <em>ALIVE.</em></h2><div className="live-grid"><article><strong>{counts.total_online}</strong><span>ONLINE NOW</span></article><article><strong>{counts.active}</strong><span>ACTIVE</span></article><article><strong>{counts.playing}</strong><span>PLAYING</span></article><article><strong>{counts.watching}</strong><span>WATCHING</span></article></div><p className="live-note">Live counts refresh automatically. Playing and watching counts will populate when game and spectator modes are enabled.</p></section>
  <section className="account" id="account">
   <div><div className="section-kicker">PLAYER ACCOUNT CENTER</div><h2>{user?"WELCOME BACK.":"TAKE YOUR"}<br/><em>{user?"PLAYER.":"SEAT AT THE BOARD."}</em></h2><p>{user?"Manage your Chess Legends profile and review your match history.":"Create your player identity to get started."}</p></div>
   <div className="account-panel">
    {user ? (
     <div>
      <div className="profile-heading">{(avatarPreview||avatarUrl)?<img className="avatar avatar-image" src={avatarPreview||avatarUrl} alt="Your profile avatar"/>:<div className="avatar">{(display||username||user.email||"P").charAt(0).toUpperCase()}</div>}<div><strong>{display||username||"Chess Player"}</strong><small>@{username||"player"}</small></div></div><p className="profile-public-link"><a href={`/players/${encodeURIComponent(username)}`}>View your public player profile ↗</a></p>
      <form className="profile-edit-form" onSubmit={save}>
       <label>Username<input value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" autoComplete="username"/><small className="field-note">3–20 characters. Letters, numbers and underscores only. Must be unique.</small></label><label>Display name<input value={display} onChange={e=>setDisplay(e.target.value)} maxLength={40} placeholder="Your display name"/></label>
       <label>Profile photo<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const file=e.target.files?.[0]??null;setAvatarFile(file);setAvatarPreview(file?URL.createObjectURL(file):"");}}/><small className="field-note">JPG, PNG or WebP · maximum 2 MB.</small></label>
       <label>About you<textarea value={bio} onChange={e=>setBio(e.target.value)} maxLength={240} rows={3} placeholder="Tell players about yourself"/></label>
       <label>Country or region<input value={country} onChange={e=>setCountry(e.target.value)} maxLength={80} placeholder="e.g. Philippines"/></label>
       <label>Website<input type="url" value={website} onChange={e=>setWebsite(e.target.value)} maxLength={200} placeholder="https://yourwebsite.com"/></label>
       <label>Favorite opening<input value={opening} onChange={e=>setOpening(e.target.value)} maxLength={80} placeholder="e.g. Sicilian Defense"/></label>
       <label>Chess title<select value={chessTitle} onChange={e=>setChessTitle(e.target.value)}><option value="">No title / not listed</option>{["GM","IM","FM","CM","WGM","WIM","WFM","WCM"].map(t=><option key={t} value={t}>{t}</option>)}</select></label>
       <button className="submit" disabled={busy}>{busy?"Saving…":"Save profile ↗"}</button>
      </form>
      <button className="secondary-button" onClick={logout}>Sign out</button>
      <div className="history"><h3>YOUR MATCH HISTORY</h3>
       {games.length===0 ? <p>No games recorded yet. Your recent games will appear here.</p> : games.map(g=>(
        <article className="history-row" key={g.id}><div><strong>{g.status==="completed"?"Completed match":"Game in progress"}</strong><small>{g.time_control||"Standard"} · {g.started_at?new Date(g.started_at).toLocaleString():"Date pending"}</small></div><span>{g.result||g.status}</span></article>
       ))}
      </div>
     </div>
    ) : mode==="reset" ? (
     <div><h3>Reset your password</h3><p>Enter your account email and we will send you a secure reset link.</p>
      <form onSubmit={sendReset}><label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label><button className="submit" disabled={busy}>{busy?"Sending…":"Send reset link ↗"}</button></form>
      <button type="button" className="secondary-button" onClick={()=>{setMode("signin");setMessage("");}}>Back to sign in</button>
     </div>
    ) : (
     <div>
      <div className="tabs"><button type="button" className={mode==="signup"?"active":""} onClick={()=>{setMode("signup");setMessage("");}}>Create account</button><button type="button" className={mode==="signin"?"active":""} onClick={()=>{setMode("signin");setMessage("");}}>Sign in</button></div>
      <form onSubmit={auth}>
       {mode==="signup"&&<label>Player username<input value={username} onChange={e=>setUsername(e.target.value)} required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]+" placeholder="Choose a username"/></label>}
       <label>Email address<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="you@example.com"/></label>
       <label>Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters"/></label>
       <button className="submit" disabled={busy}>{busy?"Please wait…":mode==="signup"?"Create player account ↗":"Sign in ↗"}</button>
      </form>
      {mode==="signin"&&<button type="button" className="text-button" onClick={()=>{setMode("reset");setMessage("");}}>Forgot password?</button>}
     </div>
    )}
    {message&&<p className="message">{message}</p>}
    <small className="security-note">Secure authentication powered by Supabase.</small>
   </div>
  </section>
  <footer><a className="brand" href="#">♞ CHESS LEGENDS</a><span><Link href="/clans">CLANS</Link> · <Link href="/donate">SUPPORT</Link> · <Link href="/feedback">FEEDBACK</Link></span><span>© 2026 CHESS LEGENDS</span></footer>
 </main>;
}
