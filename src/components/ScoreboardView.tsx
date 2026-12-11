"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Game, Scoreboard, TeamSide } from "@/lib/espn";
import { useNow } from "./useNow";
import OddsLine from "./OddsLine";

const REFRESH_MS = 30_000;

/** True when scores could change soon: a game is live, or one is about to kick off. */
function needsRefresh(games: Game[], now: number) {
  return games.some(
    (g) => g.state === "in" || (g.state === "pre" && new Date(g.date).getTime() - now < 10 * 60_000),
  );
}

export default function ScoreboardView({ initial }: { initial: Scoreboard }) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  // Server renders in Eastern time; after the page loads we switch to the viewer's own time zone.
  const [timeZone, setTimeZone] = useState("America/New_York");

  useEffect(() => {
    setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    setUpdatedAt(new Date());
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/scoreboard?week=${data.week}&seasontype=${data.seasonType}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setUpdatedAt(new Date());
      setRefreshError(false);
    } catch {
      setRefreshError(true); // keep showing the last scores we had
    } finally {
      setRefreshing(false);
    }
  }, [data.week, data.seasonType]);

  const now = useNow();
  const live = needsRefresh(data.games, now);

  // Auto-refresh every 30s while games are live (and the tab is visible).
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [live, refresh]);

  const weekIndex = data.weeks.findIndex((w) => w.seasonType === data.seasonType && w.week === data.week);
  const goToWeek = (i: number) => {
    const w = data.weeks[i];
    if (w) router.push(`/?seasontype=${w.seasonType}&week=${w.week}`, { scroll: false });
  };

  // Group games by day, e.g. "Sunday, Dec 14".
  const days = useMemo(() => {
    const fmt = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone });
    const groups: { label: string; games: Game[] }[] = [];
    for (const g of data.games) {
      const label = fmt.format(new Date(g.date));
      const last = groups[groups.length - 1];
      if (last?.label === label) last.games.push(g);
      else groups.push({ label, games: [g] });
    }
    return groups;
  }, [data.games, timeZone]);

  const liveCount = data.games.filter((g) => g.state === "in").length;

  return (
    <div className="stack">
      <div className="week-bar">
        <button className="icon-btn" onClick={() => goToWeek(weekIndex - 1)} disabled={weekIndex <= 0} aria-label="Previous week">
          ‹
        </button>
        <label className="week-select">
          <span className="sr-only">Choose a week</span>
          <select value={weekIndex} onChange={(e) => goToWeek(Number(e.target.value))}>
            {weekIndex === -1 && <option value={-1}>{data.weekLabel}</option>}
            {data.weeks.map((w, i) => (
              <option key={`${w.seasonType}-${w.week}`} value={i}>
                {w.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="icon-btn"
          onClick={() => goToWeek(weekIndex + 1)}
          disabled={weekIndex === -1 || weekIndex >= data.weeks.length - 1}
          aria-label="Next week"
        >
          ›
        </button>
      </div>

      <div className="refresh-row" aria-live="polite">
        {liveCount > 0 ? (
          <span className="live-pill"><span className="live-dot" /> {liveCount} live</span>
        ) : (
          <span>{data.games.length} games</span>
        )}
        <span className="muted">
          {refreshError
            ? "Couldn't update — showing last scores"
            : updatedAt && `Updated ${updatedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })}`}
          {live && !refreshError && " · auto-updating"}
        </span>
        <button className="text-btn" onClick={refresh} disabled={refreshing}>
          {refreshing ? "Updating…" : "Refresh"}
        </button>
      </div>

      {data.games.length === 0 && <div className="card">No games scheduled this week.</div>}

      {days.map((day) => (
        <section key={day.label} className="day">
          <h2 className="day-label">{day.label}</h2>
          <div className="game-grid">
            {day.games.map((g) => (
              <GameCard key={g.id} game={g} timeZone={timeZone} />
            ))}
          </div>
        </section>
      ))}

      {data.byeTeams.length > 0 && (
        <p className="muted bye">
          <strong>On bye:</strong> {data.byeTeams.map((t) => t.name).join(", ")}
        </p>
      )}
    </div>
  );
}

function GameCard({ game, timeZone }: { game: Game; timeZone: string }) {
  const { state, situation } = game;
  let status: React.ReactNode;
  if (state === "in") {
    status = (
      <span className="status live">
        <span className="live-dot" /> {game.statusText}
      </span>
    );
  } else if (state === "pre") {
    const time = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone }).format(
      new Date(game.date),
    );
    status = <span className="status">{time}</span>;
  } else {
    status = <span className="status final">{game.statusText}</span>;
  }

  return (
    <Link href={`/game/${game.id}`} className={`game-card ${state === "in" ? "is-live" : ""}`}>
      <div className="game-top">
        {status}
        {game.broadcast && <span className="muted small">{game.broadcast}</span>}
      </div>
      <TeamRow team={game.away} state={state} hasBall={situation?.possessionTeamId === game.away.id} />
      <TeamRow team={game.home} state={state} hasBall={situation?.possessionTeamId === game.home.id} />
      {situation?.downDistance && (
        <div className={`situation ${situation.isRedZone ? "red-zone" : ""}`}>
          {situation.downDistance}
          {situation.isRedZone && <span className="rz">Red zone</span>}
        </div>
      )}
      {game.odds && (
        <div className="card-odds">
          <OddsLine odds={game.odds} />
        </div>
      )}
    </Link>
  );
}

function TeamRow({ team, state, hasBall }: { team: TeamSide; state: Game["state"]; hasBall: boolean }) {
  const lost = state === "post" && !team.winner;
  return (
    <div className={`team-row ${lost ? "lost" : ""}`}>
      <span className="team-chip" style={{ "--team": `#${team.color}` } as React.CSSProperties}>
        {team.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={team.logo} alt="" width={28} height={28} loading="lazy" />
        )}
      </span>
      <span className="team-name">
        <strong>{team.name}</strong>
        {team.record && <span className="muted small"> {team.record}</span>}
        {hasBall && <span className="ball" aria-label="has the ball" title="Has the ball">●</span>}
      </span>
      <span className="score">{team.score ?? ""}</span>
    </div>
  );
}
