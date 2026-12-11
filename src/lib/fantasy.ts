import type { ScoringFormat } from "./profile";

/** One player's counting stats for one game (zeros if they didn't do it). */
export type StatLine = {
  passCmp: number;
  passAtt: number;
  passYds: number;
  passTD: number;
  int: number;
  rushAtt: number;
  rushYds: number;
  rushTD: number;
  rec: number;
  targets: number;
  recYds: number;
  recTD: number;
  fumLost: number;
  fgMade: number;
  fgAtt: number;
  xpMade: number;
};

export const EMPTY_LINE: StatLine = {
  passCmp: 0, passAtt: 0, passYds: 0, passTD: 0, int: 0,
  rushAtt: 0, rushYds: 0, rushTD: 0,
  rec: 0, targets: 0, recYds: 0, recTD: 0,
  fumLost: 0, fgMade: 0, fgAtt: 0, xpMade: 0,
};

/** Points per catch for each format. Everything else is the same in all three. */
export const PER_RECEPTION: Record<ScoringFormat, number> = { standard: 0, half_ppr: 0.5, ppr: 1 };

/** Each piece of the score, so the card can show where the points came from. */
export function pointsBreakdown(s: StatLine, format: ScoringFormat) {
  return [
    { label: "Pass yds", pts: s.passYds * 0.04 },
    { label: "Pass TD", pts: s.passTD * 4 },
    { label: "INT", pts: s.int * -2 },
    { label: "Rush yds", pts: s.rushYds * 0.1 },
    { label: "Rush TD", pts: s.rushTD * 6 },
    { label: "Catches", pts: s.rec * PER_RECEPTION[format] },
    { label: "Rec yds", pts: s.recYds * 0.1 },
    { label: "Rec TD", pts: s.recTD * 6 },
    { label: "Fumbles lost", pts: s.fumLost * -2 },
    { label: "FG", pts: s.fgMade * 3 },
    { label: "XP", pts: s.xpMade * 1 },
  ].filter((p) => p.pts !== 0);
}

/** Rough fantasy points for one play in the live feed (the box score total is the official number). */
export function playPoints(
  play: { role: "pass" | "catch" | "rush" | "fg"; yards: number; touchdown: boolean; interception: boolean },
  format: ScoringFormat,
): number {
  let pts = 0;
  if (play.role === "pass") pts = play.interception ? -2 : play.yards * 0.04 + (play.touchdown ? 4 : 0);
  if (play.role === "catch") pts = PER_RECEPTION[format] + play.yards * 0.1 + (play.touchdown ? 6 : 0);
  if (play.role === "rush") pts = play.yards * 0.1 + (play.touchdown ? 6 : 0);
  if (play.role === "fg") pts = 3;
  return Math.round(pts * 10) / 10;
}

export function fantasyPoints(s: StatLine, format: ScoringFormat): number {
  const total = pointsBreakdown(s, format).reduce((sum, p) => sum + p.pts, 0);
  return Math.round(total * 100) / 100; // avoid 12.000000001
}

/** Short summary like "24/35, 286 YDS, 2 TD, 1 INT · 4-18 RUSH". */
export function statSummary(s: StatLine): string {
  const parts: string[] = [];
  if (s.passAtt > 0) {
    let p = `${s.passCmp}/${s.passAtt}, ${s.passYds} YDS`;
    if (s.passTD) p += `, ${s.passTD} TD`;
    if (s.int) p += `, ${s.int} INT`;
    parts.push(p);
  }
  if (s.rushAtt > 0) parts.push(`${s.rushAtt} CAR, ${s.rushYds} YDS${s.rushTD ? `, ${s.rushTD} TD` : ""}`);
  if (s.rec > 0 || s.targets > 0) parts.push(`${s.rec} REC, ${s.recYds} YDS${s.recTD ? `, ${s.recTD} TD` : ""}`);
  if (s.fgAtt > 0 || s.xpMade > 0) parts.push(`${s.fgMade}/${s.fgAtt} FG, ${s.xpMade} XP`);
  if (s.fumLost) parts.push(`${s.fumLost} FUM LOST`);
  return parts.join(" · ") || "No stats yet";
}
