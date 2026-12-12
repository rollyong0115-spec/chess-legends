"use client";
import Link from "next/link";
import { useEffect,useState,type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

export default function ResetPassword(){
 const [password,setPassword]=useState("");
 const [ready,setReady]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("Checking your secure reset link…");
 useEffect(()=>{
  if(!supabase){setMessage("Authentication is not configured.");return;}
  const check=async()=>{
   const {data:{session}}=await supabase!.auth.getSession();
   if(session){setReady(true);setMessage("Choose a new password for your account.");}
   else setMessage("This reset link is invalid or expired. Request a new password reset email and open the newest link.");
  };
  void check();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==="PASSWORD_RECOVERY"&&session){setReady(true);setMessage("Choose a new password for your account.");}
  });
  return ()=>subscription.unsubscribe();
 },[]);
 async function update(e:FormEvent){
  e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");
  const {error}=await supabase.auth.updateUser({password});
  setBusy(false);
  if(error){setMessage(error.message);return;}
  setPassword("");setMessage("Your password has been changed. You can now sign in with your new password.");
  await supabase.auth.signOut();
  setReady(false);
 }
 return <main className="reset-page"><nav className="nav"><Link className="brand" href="/">♞ CHESS LEGENDS</Link><Link className="nav-link" href="/">BACK TO HOME</Link></nav><section className="reset-card"><div className="section-kicker">ACCOUNT SECURITY</div><h1>RESET YOUR <em>PASSWORD.</em></h1><p>{message}</p>{ready&&<form onSubmit={update}><label>New password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} autoComplete="new-password" placeholder="At least 8 characters"/></label><button className="submit" disabled={busy}>{busy?"Updating…":"Save new password ↗"}</button></form>}<Link className="back-link" href="/">Return to Chess Legends</Link></section></main>;
}
