"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import RequireLogin from "@/components/RequireLogin";
import PlayerAvatar from "@/components/PlayerAvatar";
import { useAuth } from "@/components/AuthProvider";
import { useFollows, type Follow } from "@/components/useFollows";
import { useNow } from "@/components/useNow";
import OddsLine from "@/components/OddsLine";
import { supabase } from "@/lib/supabase";
import { SCORING_FORMATS, type ScoringFormat } from "@/lib/profile";
import { fantasyPoints, playPoints, pointsBreakdown, statSummary } from "@/lib/fantasy";
import type { FeedItem, MyPlayerResult, MyPlayersResponse } from "@/lib/espn";

const REFRESH_MS = 30_000;
type SortBy = "position" | "points" | "status";
const SORT_KEY = "gameday-sort";
// Lineup order, like a fantasy roster.
const POSITIONS = ["QB", "RB", "WR", "TE", "K"] as const;
const POSITION_NAMES: Record<string, string> = { QB: "Quarterbacks", RB: "Running backs", WR: "Wide receivers", TE: "Tight ends", K: "Kickers" };
const STATUS_ORDER = { in: 0, post: 1, pre: 2, bye: 3 } as const;

export default function MyPlayersView() {
  return (
    <RequireLogin message="Make an account to follow players and see their fantasy points live.">
      {() => <Dashboard />}
    </RequireLogin>
  );
}

function Dashboard() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { session, profile, refreshProfile } = useAuth();
  const { follows, error: followError, unfollow } = useFollows();
  const format: ScoringFormat = profile?.scoring_format ?? "ppr";

  const week = Number(params.get("week")) || undefined;
  const seasonType = Number(params.get("seasontype")) || undefined;

  const [data, setData] = useState<MyPlayersResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [sortBy, setSortBy] = useState<SortBy>("position");
  // Remember the sort choice on this device.
  useEffect(() => {
    const saved = localStorage.getItem(SORT_KEY);
    if (saved === "position" || saved === "points" || saved === "status") setSortBy(saved);
  }, []);
  const changeSort = (v: SortBy) => {
    setSortBy(v);
    localStorage.setItem(SORT_KEY, v);
  };
  const [timeZone, setTimeZone] = useState("America/New_York");
  useEffect(() => setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  // e.g. "3139477:KC,4362628:CIN" — changes only when follows change
  const playersParam = useMemo(
    () => follows?.filter((f) => !f.id.startsWith("temp-")).map((f) => `${f.player_id}:${f.team ?? ""}`).join(",") ?? null,
    [follows],
  );

  const load = useCallback(async () => {
    if (playersParam === null) return;
    try {
      const qs = new URLSearchParams({ players: playersParam });
      if (week) qs.set("week", String(week));
      if (seasonType) qs.set("seasontype", String(seasonType));
      const res = await fetch(`/api/my-players?${qs}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
      setUpdatedAt(new Date());
      setError(null);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "Couldn't load live stats.");
    }
  }, [playersParam, week, seasonType]);

  useEffect(() => {
    load();
  }, [load]);

  const now = useNow();
  const live =
    data?.players.some(
      (p) => p.game && (p.game.state === "in" || (p.game.state === "pre" && new Date(p.game.date).getTime() - now < 10 * 60_000)),
    ) ?? false;
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => document.visibilityState === "visible" && load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [live, load]);

  async function changeFormat(f: ScoringFormat) {
    if (!supabase || !session || f === format) return;
    await supabase.from("profiles").upsert({ id: session.user.id, scoring_format: f, updated_at: new Date().toISOString() });
    await refreshProfile();
  }

  const goToWeek = (i: number) => {
    const w = data?.weeks[i];
    if (w) router.replace(`${pathname}?seasontype=${w.seasonType}&week=${w.week}`, { scroll: false });
  };

  if (follows === null) return <div className="card muted">Loading your players…</div>;

  if (follows.length === 0) {
    return (
      <div className="card empty">
        <strong>You aren&apos;t following anyone yet.</strong>
        <p className="muted">Follow a few players and their live stats and fantasy points will show up here.</p>
        <Link className="btn" href="/players">Find players</Link>
      </div>
    );
  }

  // Combine each follow with its live result.
  const resultById = new Map(data?.players.map((p) => [p.playerId, p]));
  const rows = follows.map((f) => {
    const r = resultById.get(f.player_id);
    const pts = r?.stats ? fantasyPoints(r.stats, format) : 0;
    return { f, r, pts };
  });
  const statusKey = (r?: MyPlayerResult) => (r?.game ? r.game.state : "bye");
  rows.sort((a, b) =>
    sortBy === "status"
      ? STATUS_ORDER[statusKey(a.r)] - STATUS_ORDER[statusKey(b.r)] || b.pts - a.pts
      : b.pts - a.pts || a.f.name.localeCompare(b.f.name),
  );
  // "By position": one group per position (QB, RB, WR, TE, K), best scorer first inside each.
  const posIndex = (pos: string) => {
    const i = POSITIONS.indexOf(pos as (typeof POSITIONS)[number]);
    return i === -1 ? POSITIONS.length : i;
  };
  const groups =
    sortBy === "position"
      ? [...new Set(rows.map((x) => x.f.position ?? "Other"))]
          .sort((a, b) => posIndex(a) - posIndex(b))
          .map((pos) => {
            const items = rows.filter((x) => (x.f.position ?? "Other") === pos);
            return { key: pos, title: POSITION_NAMES[pos] ?? pos, items, pts: items.reduce((t, x) => t + x.pts, 0) };
          })
      : [{ key: "all", title: "", items: rows, pts: 0 }];

  const total = Math.round(rows.reduce((s, x) => s + x.pts, 0) * 100) / 100;
  const liveCount = rows.filter((x) => x.r?.game?.state === "in").length;
  const weekIndex = data ? data.weeks.findIndex((w) => w.seasonType === data.seasonType && w.week === data.week) : -1;

  return (
    <div className="stack">
      <section className="card total-card">
        <div>
          <span className="muted small">{data ? data.weekLabel : "This week"} · {SCORING_FORMATS.find((f) => f.value === format)?.label}</span>
          <div className="total-points">
            {data ? total.toFixed(1) : "–"} <span className="muted">pts</span>
          </div>
          <span className="muted small">
            {liveCount > 0 ? (
              <span className="live-pill"><span className="live-dot" /> {liveCount} playing now</span>
            ) : (
              `${follows.length} player${follows.length === 1 ? "" : "s"}`
            )}
            {updatedAt && ` · updated ${updatedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`}
            {live && " · auto-updating"}
          </span>
        </div>
        {data && (
          <div className="week-bar compact">
            <button className="icon-btn" onClick={() => goToWeek(weekIndex - 1)} disabled={weekIndex <= 0} aria-label="Previous week">‹</button>
            <label className="week-select">
              <span className="sr-only">Choose a week</span>
              <select value={weekIndex} onChange={(e) => goToWeek(Number(e.target.value))}>
                {weekIndex === -1 && <option value={-1}>{data.weekLabel}</option>}
                {data.weeks.map((w, i) => <option key={`${w.seasonType}-${w.week}`} value={i}>{w.label}</option>)}
              </select>
            </label>
            <button className="icon-btn" onClick={() => goToWeek(weekIndex + 1)} disabled={weekIndex === -1 || weekIndex >= data.weeks.length - 1} aria-label="Next week">›</button>
          </div>
        )}
      </section>

      <div className="toolbar">
        <div className="seg small-seg" role="group" aria-label="Scoring format">
          {SCORING_FORMATS.map((f) => (
            <button key={f.value} className={format === f.value ? "on" : ""} aria-pressed={format === f.value} onClick={() => changeFormat(f.value)}>
              {f.label}
            </button>
          ))}
        </div>
        <label className="sort">
          <span className="muted small">Sort</span>
          <select value={sortBy} onChange={(e) => changeSort(e.target.value as SortBy)}>
            <option value="position">By position</option>
            <option value="points">Most points</option>
            <option value="status">Game status</option>
          </select>
        </label>
      </div>

      {data && <LiveFeed feed={data.feed} follows={follows} format={format} anyStarted={rows.some((x) => x.r?.game && x.r.game.state !== "pre")} anyLive={liveCount > 0} />}

      {error && <p className="form-error" role="alert">{error}{data ? " Showing the last stats we had." : ""}</p>}
      {followError && <p className="form-error" role="alert">{followError}</p>}

      {groups.map((g) => (
        <section key={g.key} className="pos-group" aria-label={g.title || undefined}>
          {g.title && (
            <h2 className="pos-heading">
              <span>{g.title} <span className="muted">({g.items.length})</span></span>
              {data && <span className="muted small">{g.pts.toFixed(1)} pts</span>}
            </h2>
          )}
          <ul className="player-list">
            {g.items.map(({ f, r, pts }) => (
              <PlayerCard key={f.player_id} follow={f} result={r} points={pts} format={format} loading={!data} timeZone={timeZone} onUnfollow={() => unfollow(f.player_id)} />
            ))}
          </ul>
        </section>
      ))}

      <Link href="/players" className="text-btn link-btn add-more">+ Follow more players</Link>
    </div>
  );
}

function PlayerCard({
  follow: f,
  result: r,
  points,
  format,
  loading,
  timeZone,
  onUnfollow,
}: {
  follow: Follow;
  result?: MyPlayerResult;
  points: number;
  format: ScoringFormat;
  loading: boolean;
  timeZone: string;
  onUnfollow: () => void;
}) {
  const g = r?.game;
  const team = r?.teamAbbr ?? f.team;
  let gameLine: React.ReactNode = loading ? "Loading…" : "Bye week";
  if (g) {
    const opp = `${g.homeAway === "home" ? "vs" : "@"} ${g.opponent.abbr}`;
    const score = g.teamScore != null && g.oppScore != null ? `${g.teamScore}–${g.oppScore}` : "";
    if (g.state === "in") {
      gameLine = <><span className="status live"><span className="live-dot" /> {g.statusText}</span> {opp} · {score}</>;
    } else if (g.state === "post") {
      const result = g.teamScore! > g.oppScore! ? "W" : g.teamScore! < g.oppScore! ? "L" : "T";
      gameLine = `Final · ${result} ${score} ${opp}`;
    } else {
      const when = new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(g.date));
      gameLine = `${when} ${opp}`;
    }
  }
  const started = g && g.state !== "pre";
  const breakdown = r?.stats ? pointsBreakdown(r.stats, format) : [];

  return (
    <li className={`player-row my-player ${g?.state === "in" ? "is-live" : ""}`}>
      <PlayerAvatar name={f.name} headshot={f.headshot} />
      <div className="player-info">
        <strong>{f.name}</strong>
        <span className="muted small">
          <span className="pos-tag">{f.position}</span> {team}
          {r?.injury && <span className="injury inline">{r.injury}</span>}
        </span>
        <span className="small game-line">
          {g ? <Link href={`/game/${g.id}`}>{gameLine}</Link> : gameLine}
        </span>
        {g?.odds && g.state !== "post" && <span className="small"><OddsLine odds={g.odds} /></span>}
        {started && (
          <span className="small stat-line">{r?.stats ? statSummary(r.stats) : "No stats yet"}</span>
        )}
        {breakdown.length > 0 && (
          <details className="breakdown">
            <summary>How it adds up</summary>
            <ul>
              {breakdown.map((b) => (
                <li key={b.label}><span>{b.label}</span><span>{b.pts > 0 ? "+" : ""}{Math.round(b.pts * 100) / 100}</span></li>
              ))}
            </ul>
          </details>
        )}
      </div>
      <div className="points-col">
        <span className={`points ${started ? "" : "muted"}`}>{points.toFixed(1)}</span>
        <span className="muted small">pts</span>
        <button className="unfollow" onClick={onUnfollow} aria-label={`Unfollow ${f.name}`} title="Unfollow">Unfollow</button>
      </div>
    </li>
  );
}

const FEED_SHOWN = 5;

/** "Live feed": the latest plays by the players you follow, with the points each one earned. */
function LiveFeed({ feed, follows, format, anyStarted, anyLive }: { feed: FeedItem[]; follows: Follow[]; format: ScoringFormat; anyStarted: boolean; anyLive: boolean }) {
  const [showAll, setShowAll] = useState(false);
  // Remember which plays we've already shown, so new ones can flash when they arrive.
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    const ids = new Set(feed.map((f) => f.id));
    setSeen((prev) => {
      if (prev) setFresh(new Set([...ids].filter((id) => !prev.has(id))));
      return ids;
    });
  }, [feed]);

  if (!anyStarted) return null;
  const byId = new Map(follows.map((f) => [f.player_id, f]));
  const items = showAll ? feed : feed.slice(0, FEED_SHOWN);

  return (
    <section className="card feed" aria-label="Live feed">
      <h2 className="section-title feed-title">{anyLive ? <><span className="live-dot" /> Live feed</> : "Play feed"}</h2>
      {feed.length === 0 ? (
        <p className="muted small feed-empty">Plays by your players will show up here as they happen.</p>
      ) : (
        <ol className="feed-list">
          {items.map((item) => {
            const f = byId.get(item.playerId);
            const pts = playPoints(item, format);
            const big = item.touchdown || item.yards >= 20;
            return (
              <li key={item.id} className={`feed-item ${big ? "big" : ""} ${fresh.has(item.id) && seen ? "fresh" : ""}`}>
                <PlayerAvatar name={f?.name ?? "?"} headshot={f?.headshot ?? null} size={34} />
                <div className="feed-body">
                  <div className="feed-top">
                    <strong>{f?.name ?? "Player"}</strong>
                    {item.touchdown && <span className="td-tag">TD</span>}
                    <span className="muted small">{item.teamAbbr} · Q{item.quarter} {item.clock}</span>
                  </div>
                  <Link href={`/game/${item.gameId}`} className="feed-text">{item.text}</Link>
                </div>
                <span className={`feed-pts ${pts < 0 ? "neg" : pts === 0 ? "zero" : ""}`}>{pts > 0 ? "+" : ""}{pts.toFixed(1)}</span>
              </li>
            );
          })}
        </ol>
      )}
      {feed.length > FEED_SHOWN && (
        <button className="text-btn feed-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "Show less" : `Show all ${feed.length} plays`}
        </button>
      )}
    </section>
  );
}
