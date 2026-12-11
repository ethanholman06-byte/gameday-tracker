"use client";

import { useState } from "react";
import type { GameSummary, WinPoint } from "@/lib/espn";

const W = 600;
const H = 180;
const PAD_L = 34; // room for team labels
const MID = H / 2;

/** Team colors can be very dark (navy on our navy page), so lighten dark ones. */
function visibleColor(hex: string) {
  const n = parseInt(hex.replace("#", "").padEnd(6, "0").slice(0, 6), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum < 0.35) {
    const t = (0.35 - lum) / 0.35 * 0.65 + 0.15; // mix toward white
    r = Math.round(r + (255 - r) * t); g = Math.round(g + (255 - g) * t); b = Math.round(b + (255 - b) * t);
  }
  return `rgb(${r}, ${g}, ${b})`;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Line chart of each team's chance to win, play by play.
 * Above the middle line = away team favored, below = home team favored.
 */
export default function WinProbChart({ game }: { game: GameSummary }) {
  const points = game.winProbability;
  const [hover, setHover] = useState<number | null>(null);
  if (points.length < 2) return null;

  const away = game.away.team;
  const home = game.home.team;
  const awayColor = visibleColor(away.color);
  const homeColor = visibleColor(home.color);

  const last = points[points.length - 1];
  const lastQuarter = Math.max(4, last.quarter);
  const end = game.state === "post" ? last.elapsed : Math.max(3600, last.elapsed); // live: show the whole game ahead
  const total = lastQuarter > 4 ? Math.max(end, 3600 + (lastQuarter - 4) * 600) : 3600;
  const x = (t: number) => PAD_L + (t / total) * (W - PAD_L);
  const y = (homeWin: number) => homeWin * H; // home 100% = bottom

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.elapsed).toFixed(1)},${y(p.home).toFixed(1)}`).join(" ");
  const area = `${line} L${x(last.elapsed).toFixed(1)},${MID} L${x(points[0].elapsed).toFixed(1)},${MID} Z`;

  const shown: WinPoint = hover != null ? points[hover] : last;
  const quarterLines = [900, 1800, 2700, 3600, ...(lastQuarter > 4 ? [3600 + 600 * (lastQuarter - 4)] : [])].filter((t) => t < total);
  const quarterLabels = Array.from({ length: lastQuarter }, (_, i) => {
    const start = i < 4 ? i * 900 : 3600 + (i - 4) * 600;
    const len = i < 4 ? 900 : 600;
    return { label: i < 4 ? `Q${i + 1}` : "OT", at: start + len / 2 };
  });

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - box.left) / box.width * W - PAD_L) / (W - PAD_L) * total;
    let best = 0;
    for (let i = 1; i < points.length; i++) {
      if (Math.abs(points[i].elapsed - t) < Math.abs(points[best].elapsed - t)) best = i;
    }
    setHover(best);
  }

  return (
    <section className="card winprob">
      <div className="winprob-head">
        <h2 className="section-title">Win probability</h2>
        <div className="winprob-now">
          <span style={{ color: awayColor }}>{away.abbr} {pct(1 - shown.home)}</span>
          <span style={{ color: homeColor }}>{home.abbr} {pct(shown.home)}</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H + 18}`}
        className="winprob-svg"
        role="img"
        aria-label={`Win probability: ${away.abbr} ${pct(1 - last.home)}, ${home.abbr} ${pct(last.home)}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <defs>
          <clipPath id="wp-top"><rect x="0" y="0" width={W} height={MID} /></clipPath>
          <clipPath id="wp-bottom"><rect x="0" y={MID} width={W} height={MID} /></clipPath>
        </defs>
        {quarterLines.map((t) => (
          <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={H} className="wp-grid" />
        ))}
        <line x1={PAD_L} x2={W} y1={MID} y2={MID} className="wp-mid" />
        <text x={2} y={14} className="wp-team" fill={awayColor}>{away.abbr}</text>
        <text x={2} y={H - 4} className="wp-team" fill={homeColor}>{home.abbr}</text>
        <path d={area} fill={awayColor} opacity={0.28} clipPath="url(#wp-top)" />
        <path d={area} fill={homeColor} opacity={0.28} clipPath="url(#wp-bottom)" />
        <path d={line} fill="none" stroke="var(--text)" strokeWidth={2} strokeLinejoin="round" />
        {quarterLabels.map((q) => (
          <text key={q.label} x={x(q.at)} y={H + 14} textAnchor="middle" className="wp-axis">{q.label}</text>
        ))}
        <circle cx={x(shown.elapsed)} cy={y(shown.home)} r={4.5} fill="var(--gold)" stroke="var(--bg)" strokeWidth={2} />
        {hover != null && <line x1={x(shown.elapsed)} x2={x(shown.elapsed)} y1={0} y2={H} className="wp-cursor" />}
      </svg>
      <p className="winprob-play">
        <span className="muted small">{hover != null ? `Q${shown.quarter} ${shown.clock}` : game.state === "post" ? "Final" : "Latest play"} · </span>
        {shown.text || "—"}
      </p>
    </section>
  );
}

