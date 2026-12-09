"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FANTASY_POSITIONS, type Player, type TeamInfo } from "@/lib/espn";
import { useAuth } from "@/components/AuthProvider";
import { useFollows } from "@/components/useFollows";
import PlayerAvatar from "@/components/PlayerAvatar";

type Result = { total: number; players: Player[] };

export default function PlayerSearch({ teams }: { teams: TeamInfo[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const { session } = useAuth();
  const { follows, error: followError, follow, unfollow } = useFollows();

  const [q, setQ] = useState("");
  const [team, setTeam] = useState("");
  const [position, setPosition] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  // Search as you type, waiting 250 ms after the last keystroke.
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2 && !team) {
      setResult(null);
      setError(null);
      return;
    }
    const id = ++requestId.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        if (query) params.set("q", query);
        if (team) params.set("team", team);
        if (position) params.set("position", position);
        const res = await fetch(`/api/players?${params}`);
        const data = await res.json();
        if (id !== requestId.current) return; // a newer search already started
        if (!res.ok) throw new Error(data.error);
        setResult(data);
        setError(null);
      } catch (e) {
        if (id === requestId.current) setError(e instanceof Error && e.message ? e.message : "Search failed. Try again.");
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, team, position]);

  const followed = new Set(follows?.map((f) => f.player_id));
  const count = follows?.length ?? 0;

  return (
    <div className="stack">
      <div className="search-box">
        <input
          type="search"
          inputMode="search"
          placeholder="Search players, e.g. Mahomes"
          aria-label="Search players by name"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus
        />
        {teams.length > 0 && (
          <select aria-label="Filter by team" value={team} onChange={(e) => setTeam(e.target.value)}>
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t.id} value={t.abbr}>{t.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="chips" role="group" aria-label="Filter by position">
        {["", ...FANTASY_POSITIONS].map((p) => (
          <button key={p || "all"} className={`chip ${position === p ? "on" : ""}`} aria-pressed={position === p} onClick={() => setPosition(p)}>
            {p || "All"}
          </button>
        ))}
      </div>

      {session && count > 0 && (
        <Link href="/my-players" className="following-bar">
          Following {count} player{count === 1 ? "" : "s"} <span aria-hidden="true">→ My Players</span>
        </Link>
      )}
      {followError && <p className="form-error" role="alert">{followError}</p>}

      <div aria-live="polite" className="muted small">
        {loading
          ? "Searching…"
          : error
            ? null
            : result
              ? result.total === 0
                ? "No players found. Check the spelling or try a last name."
                : result.total > result.players.length
                  ? `Showing ${result.players.length} of ${result.total}. Type more to narrow it down.`
                  : `${result.total} player${result.total === 1 ? "" : "s"}`
              : "Type at least 2 letters, or pick a team."}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}

      {result && result.players.length > 0 && (
        <ul className="player-list">
          {result.players.map((p) => {
            const isFollowing = followed.has(p.id);
            return (
              <li key={p.id} className="player-row">
                <PlayerAvatar name={p.name} headshot={p.headshot} />
                <div className="player-info">
                  <strong>{p.name}</strong>
                  <span className="muted small">
                    <span className="pos-tag">{p.position}</span> {p.teamName}
                    {p.jersey && ` · #${p.jersey}`}
                  </span>
                  {p.injury && <span className="injury">{p.injury}</span>}
                </div>
                <button
                  className={`follow-btn ${isFollowing ? "on" : ""}`}
                  aria-pressed={isFollowing}
                  aria-label={`${isFollowing ? "Unfollow" : "Follow"} ${p.name}`}
                  disabled={session === undefined || (!!session && follows === null)}
                  onClick={() => {
                    if (!session) return router.push(`/login?next=${encodeURIComponent(pathname)}`);
                    if (isFollowing) unfollow(p.id);
                    else follow(p);
                  }}
                >
                  {isFollowing ? "✓ Following" : "+ Follow"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
