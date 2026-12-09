"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { Player } from "@/lib/espn";
import { useAuth } from "./AuthProvider";

export type Follow = {
  id: string;
  player_id: string;
  name: string;
  team: string | null;
  position: string | null;
  headshot: string | null;
  created_at: string;
};

/**
 * The logged-in user's followed players, plus follow/unfollow.
 * Buttons update instantly ("optimistic"), then undo themselves if the save fails.
 */
export function useFollows() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [follows, setFollows] = useState<Follow[] | null>(null); // null = still loading
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!supabase || !userId) {
      setFollows(userId === undefined ? null : []);
      return;
    }
    const { data, error } = await supabase
      .from("follows")
      .select("id, player_id, name, team, position, headshot, created_at")
      .order("created_at", { ascending: true });
    if (error) setError("Couldn't load the players you follow.");
    setFollows((data as Follow[]) ?? []);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  const follow = useCallback(
    async (p: Player) => {
      if (!supabase || !userId) return;
      const temp: Follow = {
        id: `temp-${p.id}`,
        player_id: p.id,
        name: p.name,
        team: p.teamAbbr,
        position: p.position,
        headshot: p.headshot,
        created_at: new Date().toISOString(),
      };
      setFollows((f) => (f?.some((x) => x.player_id === p.id) ? f : [...(f ?? []), temp]));
      setError(null);
      const { data, error } = await supabase
        .from("follows")
        .insert({ player_id: p.id, name: p.name, team: p.teamAbbr, position: p.position, headshot: p.headshot })
        .select("id, player_id, name, team, position, headshot, created_at")
        .single();
      if (error) {
        // 23505 = "already exists": they already follow this player (e.g. from another tab). That's fine.
        if (error.code === "23505") return load();
        setFollows((f) => f?.filter((x) => x.id !== temp.id) ?? null);
        setError(`Couldn't follow ${p.name}. Try again.`);
        return;
      }
      setFollows((f) => f?.map((x) => (x.id === temp.id ? (data as Follow) : x)) ?? null);
    },
    [userId, load],
  );

  const unfollow = useCallback(
    async (playerId: string) => {
      if (!supabase || !userId) return;
      const before = follows;
      setFollows((f) => f?.filter((x) => x.player_id !== playerId) ?? null);
      setError(null);
      const { error } = await supabase.from("follows").delete().eq("player_id", playerId);
      if (error) {
        setFollows(before);
        setError("Couldn't unfollow. Try again.");
      }
    },
    [userId, follows],
  );

  return { follows, error, follow, unfollow, reload: load };
}
