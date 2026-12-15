"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import type {User} from "@supabase/supabase-js";
import {supabase} from "@/lib/supabase";
type Dashboard={registered_players:number;online_players:number;active_players:number;playing_players:number;watching_players:number;total_games:number;completed_games:number;recent_players:{id:string;username:string;display_name:string|null;created_at:string}[]};
const zero:Dashboard={registered_players:0,online_players:0,active_players:0,playing_players:0,watching_players:0,total_games:0,completed_games:0,recent_players:[]};
export default function AdminDashboard(){
 const [user,setUser]=useState<User|null>(null);
 const [data,setData]=useState<Dashboard>(zero);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}
  let alive=true;
  const load=async()=>{
   const {data:{user}}=await supabase!.auth.getUser();
   if(!alive)return;
   setUser(user);
   if(!user){setError("Sign in with your administrator account to continue.");setLoading(false);return;}
   const {data,error}=await supabase!.rpc("get_admin_dashboard");
   if(!alive)return;
   if(error)setError(error.code==="42501"||error.message.toLowerCase().includes("not authorized")?"This account is not yet authorized as a Chess Legends administrator.":"Unable to load dashboard: "+error.message);
   else if(data)setData(data as Dashboard);
   setLoading(false);
  };
  void load();
  const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{void load();});
  return ()=>{alive=false;subscription.unsubscribe();};
 },[]);
 const metrics=[["REGISTERED PLAYERS",data.registered_players],["ONLINE NOW",data.online_players],["ACTIVE",data.active_players],["PLAYING",data.playing_players],["WATCHING",data.watching_players],["TOTAL GAMES",data.total_games],["COMPLETED GAMES",data.completed_games]];
 return <main><nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/admin/feedback">FEEDBACK INBOX</Link><Link className="nav-link" href="/">BACK TO SITE</Link></div></nav><section className="admin-wrap"><div className="section-kicker">CHESS LEGENDS · CONTROL CENTER</div><h1>ADMIN <em>DASHBOARD.</em></h1><p className="directory-intro">Private community overview and platform activity.</p>{loading?<p>Verifying administrator access…</p>:error?<div className="admin-lock"><h2>ADMIN ACCESS REQUIRED</h2><p>{error}</p>{!user&&<Link className="primary" href="/#account">Go to sign in ↗</Link>}<p className="admin-hint">Administrator access is granted manually in the database. Regular player accounts cannot grant themselves access.</p></div>:<><div className="admin-metrics">{metrics.map(([label,value])=><article key={label as string}><span>{label}</span><strong>{value}</strong></article>)}</div><section className="admin-recent"><h2>RECENT <em>REGISTRATIONS</em></h2>{data.recent_players.length===0?<p>No registered players yet.</p>:<div className="admin-table"><div className="admin-row admin-head"><span>PLAYER</span><span>USERNAME</span><span>JOINED</span></div>{data.recent_players.map(p=><div className="admin-row" key={p.id}><span>{p.display_name||p.username}</span><span>@{p.username}</span><span>{new Date(p.created_at).toLocaleDateString()}</span></div>)}</div>}</section></>}</section><footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PRIVATE ADMIN AREA</span><span>© 2026 CHESS LEGENDS</span></footer></main>;
}
