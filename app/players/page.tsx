"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
type Player={id:string;username:string;display_name:string|null;avatar_url:string|null;bio:string|null;created_at:string};
export default function Players(){
 const [players,setPlayers]=useState<Player[]>([]);
 const [query,setQuery]=useState("");
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!supabase){setError("Player directory is unavailable.");setLoading(false);return;}
  let active=true;
  supabase.from("profiles").select("id,username,display_name,avatar_url,bio,created_at").order("created_at",{ascending:false}).limit(100).then(({data,error})=>{
   if(!active)return;
   if(error)setError(error.message);else setPlayers((data??[]) as Player[]);
   setLoading(false);
  });
  return ()=>{active=false;};
 },[]);
 const filtered=players.filter(p=>(p.username+" "+(p.display_name??"")+" "+(p.bio??"")).toLowerCase().includes(query.toLowerCase()));
 return <main><nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/dashboard">DASHBOARD</Link><Link className="nav-link" href="/friends">FRIENDS</Link><Link className="nav-link" href="/">HOME</Link></div></nav><section className="directory"><div className="section-kicker">MEET THE COMMUNITY</div><h1>PLAYER <em>DIRECTORY.</em></h1><p className="directory-intro">Discover the players building their legacy in Chess Legends.</p><input aria-label="Search players" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by username or name…"/>{loading?<p>Loading players…</p>:error?<p>{error}</p>:filtered.length===0?<p>No players found.</p>:<div className="directory-grid">{filtered.map(p=><Link className="player-card" href={`/players/${encodeURIComponent(p.username)}`} key={p.id}>{p.avatar_url?<img className="directory-avatar" src={p.avatar_url} alt=""/>:<div className="avatar">{(p.display_name||p.username).charAt(0).toUpperCase()}</div>}<h2>{p.display_name||p.username}</h2><span>@{p.username}</span><p>{p.bio||"Chess Legends player"}</p><small>Joined {new Date(p.created_at).toLocaleDateString()}</small><span className="player-card-link">VIEW PROFILE ↗</span></Link>)}</div>}</section><footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer></main>;
}
