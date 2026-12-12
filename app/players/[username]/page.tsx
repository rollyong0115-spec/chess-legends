"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useParams} from "next/navigation";
import {supabase} from "@/lib/supabase";

type Profile={id:string;username:string;display_name:string|null;avatar_url:string|null;bio:string|null;country:string|null;website_url:string|null;favorite_opening:string|null;chess_title:string|null;created_at:string};
type Game={id:string;white_player_id:string;black_player_id:string;result:string|null;completed_at:string|null;time_control:string};
export default function PublicPlayerProfile(){
 const params=useParams<{username:string}>();
 const username=decodeURIComponent(params.username);
 const [profile,setProfile]=useState<Profile|null>(null);
 const [games,setGames]=useState<Game[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 useEffect(()=>{
  if(!supabase)return;
  let alive=true;
  const load=async()=>{
   const {data,error}=await supabase.from("profiles").select("id,username,display_name,avatar_url,bio,country,website_url,favorite_opening,chess_title,created_at").ilike("username",username).maybeSingle();
   if(!alive)return;
   if(error||!data){setError("We couldn't find that player.");setLoading(false);return;}
   setProfile(data as Profile);
   const history=await supabase.from("games").select("id,white_player_id,black_player_id,result,completed_at,time_control").eq("status","completed").or("white_player_id.eq."+data.id+",black_player_id.eq."+data.id).order("completed_at",{ascending:false}).limit(100);
   if(alive&&history.data)setGames(history.data as Game[]);
   if(alive)setLoading(false);
  };
  void load();
  return ()=>{alive=false;};
 },[username]);
 const wins=games.filter(g=>(g.white_player_id===profile?.id&&g.result==="1-0")||(g.black_player_id===profile?.id&&g.result==="0-1")).length;
 const losses=games.filter(g=>(g.white_player_id===profile?.id&&g.result==="0-1")||(g.black_player_id===profile?.id&&g.result==="1-0")).length;
 const draws=games.filter(g=>g.result==="1/2-1/2").length;
 const winRate=games.length?Math.round(wins/games.length*100):0;
 return <main><nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><div className="nav-links"><Link className="nav-link" href="/players">PLAYER DIRECTORY</Link><Link className="nav-link" href="/">HOME</Link></div></nav>
 <section className="public-profile">{loading?<p>Loading player profile…</p>:error?<div className="profile-not-found"><h1>PLAYER <em>NOT FOUND.</em></h1><p>{error}</p><Link className="primary" href="/players">Back to player directory</Link></div>:profile&&<>
  <div className="profile-cover"><div className="section-kicker">CHESS LEGENDS PLAYER</div><div className="public-profile-heading">{profile.avatar_url?<img className="public-avatar" src={profile.avatar_url} alt={profile.display_name||profile.username}/>:<div className="public-avatar avatar-fallback">{(profile.display_name||profile.username).charAt(0).toUpperCase()}</div>}<div><div className="public-name">{profile.display_name||profile.username} {profile.chess_title&&<span className="chess-title">{profile.chess_title}</span>}</div><div className="public-handle">@{profile.username}</div>{profile.country&&<div className="public-country">♟ {profile.country}</div>}</div></div>
  <p className="public-bio">{profile.bio||"This player is building their Chess Legends story."}</p>
  <div className="profile-details">{profile.favorite_opening&&<div><small>FAVORITE OPENING</small><strong>{profile.favorite_opening}</strong></div>}{profile.website_url&&<div><small>WEBSITE</small><strong><a href={profile.website_url} target="_blank" rel="noreferrer">{profile.website_url.replace(/^https?:\/\//,"")}</a></strong></div>}<div><small>MEMBER SINCE</small><strong>{new Date(profile.created_at).toLocaleDateString(undefined,{year:"numeric",month:"long"})}</strong></div></div>
  <div className="public-stats"><article><strong>{games.length}</strong><span>RECENT GAMES</span></article><article><strong>{wins}</strong><span>WINS</span></article><article><strong>{losses}</strong><span>LOSSES</span></article><article><strong>{draws}</strong><span>DRAWS</span></article><article><strong>{winRate}%</strong><span>WIN RATE</span></article></div>
  <div className="profile-history"><h2>RECENT <em>MATCHES.</em></h2>{games.length===0?<p>No completed matches yet. Their game record will appear here once they start playing.</p>:games.slice(0,10).map(g=>{const isWhite=g.white_player_id===profile.id;const won=(isWhite&&g.result==="1-0")||(!isWhite&&g.result==="0-1");const drawn=g.result==="1/2-1/2";return <article className="history-row" key={g.id}><div><strong>{won?"Victory":drawn?"Draw":"Defeat"}</strong><small>{g.time_control} · {g.completed_at?new Date(g.completed_at).toLocaleDateString():"Completed"}</small></div><span>{g.result}</span></article>;})}</div>
 </>}</section><footer><Link className="brand" href="/">♞ CHESS LEGENDS</Link><span>PLAY. COMPETE. RISE.</span><span>© 2026 CHESS LEGENDS</span></footer></main>;
}
