"use client";

import { FormEvent, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
};

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [bio, setBio] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  async function loadProfile(currentUser: User) {
    if (!supabase) return;
    const { data: existing, error: readError } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url, bio, created_at")
      .eq("id", currentUser.id)
      .maybeSingle();

    if (readError) {
      setMessage("Your account is signed in, but your player profile could not load: " + readError.message);
      return;
    }

    if (existing) {
      setProfile(existing as Profile);
      setProfileUsername(existing.username);
      setDisplayName(existing.display_name ?? "");
      setBio(existing.bio ?? "");
      return;
    }

    const fallbackUsername =
      (currentUser.user_metadata?.username as string | undefined) ||
      currentUser.email?.split("@")[0] ||
      "player";
    const { data: created, error: createError } = await supabase
      .from("profiles")
      .insert({
        id: currentUser.id,
        username: fallbackUsername,
        display_name:
          (currentUser.user_metadata?.display_name as string | undefined) ||
          fallbackUsername,
      })
      .select("id, username, display_name, avatar_url, bio, created_at")
      .single();

    if (createError) {
      setMessage("Your account is signed in, but profile setup needs attention: " + createError.message);
      return;
    }
    setProfile(created as Profile);
    setProfileUsername(created.username);
    setDisplayName(created.display_name ?? "");
    setBio(created.bio ?? "");
  }}