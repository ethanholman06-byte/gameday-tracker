"use client";

import { useCallback, useEffect, useState } from "react";
import type { GameSummary, StatTable, TeamBox } from "@/lib/espn";
import { useNow } from "./useNow";
import OddsLine from "./OddsLine";
import WinProbChart from "./WinProbChart";

const REFRESH_MS = 30_000;
const MAIN_TABLES = ["passing", "rushing", "receiving"];

export default function GameView({ initial }: { initial: GameSummary }) {
  const [game, setGame] = useState(initial);
  const [side, setSide] = useState<"away" | "home">("away");
  const [refreshError, setRefreshError] = useState(false);
  const [timeZone, setTimeZone] = useState("America/New_York");
  useEffect(() => setTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone), []);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/game/${game.id}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setGame(await res.json());
      setRefreshError(false);
    } catch {
      setRefreshError(true);
    }
  }, [game.id]);

  // While the game is live (or about to start), refresh every 30 seconds.
  const now = useNow();
  const live = game.state === "in" || (game.state === "pre" && new Date(game.date).getTime() - now < 10 * 60_000);
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => document.visibilityState === "visible" && refresh(), REFRESH_MS);
    return () => clearInterval(id);
  }, [live, refresh]);

  const { away, home } = game;
  const box = side === "away" ? away : home;
  const kickoff = new Intl.DateTimeFormat("en-US", {
    weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", timeZone,
  }).format(new Date(game.date));

  return (
    <div className="stack">
      <section className={`card game-hero ${game.state === "in" ? "is-live" : ""}`}>
        <HeroTeam box={away} state={game.state} />
        <div className="hero-mid">
          {game.state === "in" ? (
            <span className="status live"><span className="live-dot" /> {game.statusText}</span>
          ) : game.state === "post" ? (
            <span className="status final">{game.statusText}</span>
          ) : (
            <span className="status">{kickoff}</span>
          )}
          <span className="muted small">{[game.broadcast, game.venue].filter(Boolean).join(" · ")}</span>
          <OddsLine odds={game.odds} showProvider />
          {refreshError && <span className="muted small">Couldn&apos;t update — showing last stats</span>}
        </div>
        <HeroTeam box={home} state={game.state} />
      </section>

      {game.state === "pre" ? (
        <div className="card">The box score will appear here at kickoff, {kickoff}.</div>
      ) : (
        <>
          <LineScore away={away} home={home} />
          <WinProbChart game={game} />

          <div className="seg" role="tablist" aria-label="Choose team">
            {(["away", "home"] as const).map((s) => (
              <button key={s} role="tab" aria-selected={side === s} className={side === s ? "on" : ""} onClick={() => setSide(s)}>
                {game[s].team.name}
              </button>
            ))}
          </div>

          {box.tables.length === 0 && <div className="card">No player stats yet.</div>}
          {box.tables.filter((t) => MAIN_TABLES.includes(t.key)).map((t) => (
            <StatTableView key={t.key} table={t} />
          ))}
          {box.tables.some((t) => !MAIN_TABLES.includes(t.key)) && (
            <details className="more">
              <summary>Defense, kicking &amp; returns</summary>
              <div className="stack">
                {box.tables.filter((t) => !MAIN_TABLES.includes(t.key)).map((t) => (
                  <StatTableView key={t.key} table={t} />
                ))}
              </div>
            </details>
          )}

          {game.scoringPlays.length > 0 && (
            <section className="card">
              <h2 className="section-title">Scoring plays</h2>
              <ol className="plays">
                {game.scoringPlays.map((p) => {
                  const team = p.teamId === home.team.id ? home.team : away.team;
                  return (
                    <li key={p.id}>
                      <span className="play-team">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {team.logo && <img src={team.logo} alt={team.abbr} width={22} height={22} />}
                      </span>
                      <span className="play-text">
                        <span className="muted small">Q{p.quarter} {p.clock} · {p.type}</span>
                        {p.text}
                      </span>
                      <span className="play-score">{p.awayScore}–{p.homeScore}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {game.teamStats.length > 0 && (
            <section className="card">
              <h2 className="section-title">Team stats</h2>
              <table className="compare">
                <thead>
                  <tr><th>{away.team.abbr}</th><th /><th>{home.team.abbr}</th></tr>
                </thead>
                <tbody>
                  {game.teamStats.map((s) => (
                    <tr key={s.label}><td>{s.away}</td><th scope="row">{s.label}</th><td>{s.home}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function HeroTeam({ box, state }: { box: TeamBox; state: GameSummary["state"] }) {
  const t = box.team;
  return (
    <div className={`hero-team ${state === "post" && !t.winner ? "lost" : ""}`}>
      <span className="team-chip big" style={{ "--team": `#${t.color}` } as React.CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {t.logo && <img src={t.logo} alt="" width={44} height={44} />}
      </span>
      <strong>{t.name}</strong>
      {t.record && <span className="muted small">{t.record}</span>}
      <span className="hero-score">{t.score ?? ""}</span>
    </div>
  );
}

function LineScore({ away, home }: { away: TeamBox; home: TeamBox }) {
  const n = Math.max(4, away.quarters.length, home.quarters.length);
  const heads = Array.from({ length: n }, (_, i) => (i < 4 ? String(i + 1) : n === 5 ? "OT" : `OT${i - 3}`));
  return (
    <div className="card table-wrap">
      <table className="stats line">
        <thead>
          <tr><th scope="col">Team</th>{heads.map((h) => <th key={h} scope="col">{h}</th>)}<th scope="col">T</th></tr>
        </thead>
        <tbody>
          {[away, home].map((b) => (
            <tr key={b.team.id}>
              <th scope="row">{b.team.abbr}</th>
              {heads.map((h, i) => <td key={h}>{b.quarters[i] ?? "–"}</td>)}
              <td className="total">{b.team.score ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatTableView({ table }: { table: StatTable }) {
  return (
    <section className="card table-wrap">
      <h2 className="section-title">{table.title}</h2>
      <table className="stats">
        <thead>
          <tr>
            <th scope="col">Player</th>
            {table.labels.map((l) => <th key={l} scope="col">{l}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r) => (
            <tr key={r.playerId}>
              <th scope="row">{r.name}</th>
              {r.stats.map((s, i) => <td key={i}>{s}</td>)}
            </tr>
          ))}
        </tbody>
        {table.totals.length > 0 && table.rows.length > 1 && (
          <tfoot>
            <tr><th scope="row">Team</th>{table.totals.map((s, i) => <td key={i}>{s}</td>)}</tr>
          </tfoot>
        )}
      </table>
    </section>
  );
}
