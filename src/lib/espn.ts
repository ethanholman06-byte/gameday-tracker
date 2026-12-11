/**
 * Everything that talks to ESPN lives in this file.
 * ESPN's public feeds are unofficial and can change, so the rest of the app only
 * uses the clean types below. If ESPN changes, this is the only file to fix.
 */

import { EMPTY_LINE, type StatLine } from "./fantasy";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/football/nfl";

// ---------- Types the app uses ----------

export type GameState = "pre" | "in" | "post";

export type TeamSide = {
  id: string;
  abbr: string;
  name: string; // "Patriots"
  fullName: string; // "New England Patriots"
  logo: string;
  color: string; // hex without '#'
  score: number | null;
  record: string | null; // "7-5"
  winner: boolean;
};

export type Situation = {
  downDistance: string | null; // "2nd & 7 at KC 35"
  possessionTeamId: string | null;
  isRedZone: boolean;
  lastPlay: string | null;
};

/** Betting line from ESPN (DraftKings). Only available before / around kickoff. */
export type Odds = {
  spread: string; // "MIN -4.5" or "EVEN"
  overUnder: number | null; // 39.5
  provider: string | null; // "DraftKings"
};

export type Game = {
  id: string;
  date: string; // ISO kickoff time
  state: GameState;
  statusText: string; // "Q3 - 5:12", "Halftime", "Final", "12/10 - 8:15 PM EST"
  away: TeamSide;
  home: TeamSide;
  broadcast: string | null;
  venue: string | null;
  situation: Situation | null;
  odds: Odds | null;
};

export type WeekOption = { seasonType: number; week: number; label: string };

export type Scoreboard = {
  season: number;
  seasonType: number; // 1 preseason, 2 regular season, 3 postseason
  week: number;
  weekLabel: string;
  weeks: WeekOption[];
  byeTeams: { abbr: string; name: string; logo: string }[];
  games: Game[];
};

// ---------- Raw ESPN shapes (only the fields we read) ----------

type RawTeam = {
  id: string;
  abbreviation: string;
  displayName: string;
  shortDisplayName: string;
  color?: string;
  logo?: string;
  logoDark?: string;
};

type RawCompetitor = {
  homeAway: "home" | "away";
  team: RawTeam;
  score?: string;
  winner?: boolean;
  records?: { type: string; summary: string }[];
};

type RawEvent = {
  id: string;
  date: string;
  status: { type: { state: GameState; shortDetail: string; detail: string } };
  competitions: {
    competitors: RawCompetitor[];
    venue?: { fullName?: string };
    broadcast?: string;
    broadcasts?: { names?: string[] }[];
    odds?: RawOdds[];
    situation?: {
      downDistanceText?: string;
      possession?: string;
      isRedZone?: boolean;
      lastPlay?: { text?: string };
    };
  }[];
};

type RawOdds = { details?: string; overUnder?: number; provider?: { name?: string; displayName?: string } };

function toOdds(o: RawOdds | undefined): Odds | null {
  if (!o?.details) return null;
  const provider = o.provider?.displayName ?? o.provider?.name ?? null;
  return {
    spread: o.details,
    overUnder: typeof o.overUnder === "number" ? o.overUnder : null,
    provider: provider === "Draft Kings" ? "DraftKings" : provider,
  };
}

type RawScoreboard = {
  season: { year: number; type: number };
  week: { number: number; teamsOnBye?: RawTeam[] };
  leagues: {
    calendar?: { label: string; value: string; entries?: { label: string; value: string }[] }[];
  }[];
  events: RawEvent[];
};

// ---------- Fetching ----------

export class EspnError extends Error {}

async function espnFetch<T>(path: string, revalidateSeconds: number): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { Accept: "application/json" },
      // 0 = live data: always ask ESPN fresh (never hand out an old copy).
      ...(revalidateSeconds > 0 ? { next: { revalidate: revalidateSeconds } } : { cache: "no-store" as const }),
    });
  } catch {
    throw new EspnError("Couldn't reach ESPN. Check your connection and try again.");
  }
  if (!res.ok) throw new EspnError(`ESPN returned an error (${res.status}). Try again in a minute.`);
  return (await res.json()) as T;
}

function toTeamSide(c: RawCompetitor | undefined, state: GameState): TeamSide {
  const t = c?.team;
  return {
    id: t?.id ?? "",
    abbr: t?.abbreviation ?? "TBD",
    name: t?.shortDisplayName ?? "TBD",
    fullName: t?.displayName ?? "To be determined",
    logo: t?.logoDark ?? t?.logo ?? "", // dark-background version reads better on our dark cards
    color: t?.color ?? "333333",
    score: state === "pre" || c?.score == null ? null : Number(c.score),
    record: c?.records?.find((r) => r.type === "total")?.summary ?? null,
    winner: Boolean(c?.winner),
  };
}

function toGame(e: RawEvent): Game {
  const comp = e.competitions[0];
  const state = e.status.type.state;
  const s = comp.situation;
  return {
    id: e.id,
    date: e.date,
    state,
    statusText: e.status.type.shortDetail,
    away: toTeamSide(comp.competitors.find((c) => c.homeAway === "away"), state),
    home: toTeamSide(comp.competitors.find((c) => c.homeAway === "home"), state),
    broadcast: comp.broadcast || comp.broadcasts?.[0]?.names?.[0] || null,
    venue: comp.venue?.fullName ?? null,
    situation:
      state === "in" && s
        ? {
            downDistance: s.downDistanceText ?? null,
            possessionTeamId: s.possession ?? null,
            isRedZone: Boolean(s.isRedZone),
            lastPlay: s.lastPlay?.text ?? null,
          }
        : null,
    odds: toOdds(comp.odds?.[0]),
  };
}

/**
 * This week's (or a chosen week's) games.
 * Leave week/seasonType empty to get the current week.
 */
export async function getScoreboard(opts: { week?: number; seasonType?: number } = {}): Promise<Scoreboard> {
  const params = new URLSearchParams();
  if (opts.week) params.set("week", String(opts.week));
  if (opts.seasonType) params.set("seasontype", String(opts.seasonType));
  const qs = params.toString();
  // Live data: always fresh. (Our API routes let Vercel share one copy for up to 10 s.)
  const raw = await espnFetch<RawScoreboard>(`/scoreboard${qs ? `?${qs}` : ""}`, 0);

  const calendar = raw.leagues?.[0]?.calendar ?? [];
  const weeks: WeekOption[] = calendar
    .filter((c) => c.value === "2" || c.value === "3") // regular season + playoffs
    .flatMap((c) =>
      (c.entries ?? []).map((w) => ({ seasonType: Number(c.value), week: Number(w.value), label: w.label })),
    );

  const seasonType = raw.season.type;
  const week = raw.week.number;
  const weekLabel =
    weeks.find((w) => w.seasonType === seasonType && w.week === week)?.label ?? `Week ${week}`;

  const games = raw.events.map(toGame).sort((a, b) => a.date.localeCompare(b.date));

  return {
    season: raw.season.year,
    seasonType,
    week,
    weekLabel,
    weeks,
    byeTeams: (raw.week.teamsOnBye ?? []).map((t) => ({
      abbr: t.abbreviation,
      name: t.shortDisplayName,
      logo: t.logoDark ?? t.logo ?? "",
    })),
    games,
  };
}

// ---------- Box score (one game) ----------

export type StatRow = {
  playerId: string;
  name: string;
  jersey: string | null;
  headshot: string | null;
  stats: string[]; // same order as the table's labels
};

export type StatTable = {
  key: string; // "passing", "rushing", ...
  title: string; // "Passing"
  labels: string[]; // ["C/ATT", "YDS", ...]
  rows: StatRow[];
  totals: string[];
};

export type TeamBox = {
  team: TeamSide;
  quarters: string[]; // points per quarter (and OT)
  tables: StatTable[];
};

export type GameSummary = {
  id: string;
  date: string;
  state: GameState;
  statusText: string;
  venue: string | null;
  broadcast: string | null;
  away: TeamBox;
  home: TeamBox;
  teamStats: { label: string; away: string; home: string }[];
  odds: Odds | null;
  /** Every play so far, oldest first (used for the win-probability chart and the My Players feed). */
  plays: Play[];
  /** Home team's chance to win after each play (0–1). */
  winProbability: WinPoint[];
  scoringPlays: {
    id: string;
    teamId: string;
    quarter: number;
    clock: string;
    type: string; // "TD", "FG", ...
    text: string;
    awayScore: number;
    homeScore: number;
  }[];
};

type RawAthleteGroup = {
  name: string;
  labels?: string[];
  totals?: string[];
  athletes: {
    athlete: { id: string; displayName: string; jersey?: string; headshot?: { href?: string } };
    stats: string[];
  }[];
};

type RawSummary = {
  header: {
    competitions: {
      date: string;
      status: { type: { state: GameState; shortDetail: string } };
      broadcasts?: { media?: { shortName?: string } }[];
      competitors: {
        homeAway: "home" | "away";
        winner?: boolean;
        score?: string;
        linescores?: { displayValue: string }[];
        record?: { type: string; summary: string }[];
        team: {
          id: string;
          abbreviation: string;
          displayName: string;
          name?: string;
          color?: string;
          logos?: { href: string; rel: string[] }[];
        };
      }[];
    }[];
  };
  gameInfo?: { venue?: { fullName?: string } };
  pickcenter?: RawOdds[];
  drives?: { previous?: { plays?: RawPlay[] }[]; current?: { plays?: RawPlay[] } };
  winprobability?: { playId: string; homeWinPercentage: number }[];
  boxscore?: {
    teams?: { team: { id: string }; statistics?: { label: string; displayValue: string }[] }[];
    players?: { team: { id: string }; statistics: RawAthleteGroup[] }[];
  };
  scoringPlays?: {
    id: string;
    text: string;
    awayScore: number;
    homeScore: number;
    period: { number: number };
    clock?: { displayValue?: string };
    type?: { abbreviation?: string };
    team?: { id: string };
  }[];
};

const TABLE_TITLES: Record<string, string> = {
  passing: "Passing",
  rushing: "Rushing",
  receiving: "Receiving",
  fumbles: "Fumbles",
  defensive: "Defense",
  interceptions: "Interceptions",
  kickReturns: "Kick returns",
  puntReturns: "Punt returns",
  kicking: "Kicking",
  punting: "Punting",
};

// Team stats worth comparing side by side (ESPN sends ~25).
const TEAM_STAT_LABELS = [
  "Total Yards",
  "Passing",
  "Rushing",
  "1st Downs",
  "3rd down efficiency",
  "Red Zone (Made-Att)",
  "Turnovers",
  "Penalties",
  "Possession",
];

/** Full box score for one game. Returns null if ESPN has no game with that id. */
export type Play = {
  id: string;
  quarter: number;
  clock: string; // "8:46"
  elapsed: number; // seconds of game time gone when the play started
  type: string; // "Pass Reception", "Rush", "Passing Touchdown"...
  text: string;
  teamId: string; // team with the ball
  yards: number;
  touchdown: boolean;
  awayScore: number;
  homeScore: number;
  wallclock: string | null; // real-world time of the play
};

export type WinPoint = { playId: string; elapsed: number; home: number; quarter: number; clock: string; text: string };

type RawPlay = {
  id: string;
  type?: { text?: string };
  text?: string;
  period?: { number?: number };
  clock?: { displayValue?: string };
  statYardage?: number;
  awayScore?: number;
  homeScore?: number;
  wallclock?: string;
  start?: { team?: { id?: string } };
};

/** Seconds of game time gone at this quarter + clock (quarters are 15 min, overtime 10). */
function elapsedSeconds(quarter: number, clock: string) {
  const [m, sec] = clock.split(":").map(Number);
  const left = (m || 0) * 60 + (sec || 0);
  return quarter <= 4 ? (quarter - 1) * 900 + (900 - left) : 3600 + (quarter - 5) * 600 + (600 - left);
}

function toPlays(raw: RawSummary): Play[] {
  const drives = [...(raw.drives?.previous ?? []), ...(raw.drives?.current ? [raw.drives.current] : [])];
  const seen = new Set<string>();
  const plays: Play[] = [];
  for (const d of drives) {
    for (const p of d.plays ?? []) {
      if (seen.has(p.id)) continue; // the current drive repeats plays from "previous"
      seen.add(p.id);
      const quarter = p.period?.number ?? 1;
      const clock = p.clock?.displayValue ?? "15:00";
      const type = p.type?.text ?? "";
      plays.push({
        id: p.id,
        quarter,
        clock,
        elapsed: elapsedSeconds(quarter, clock),
        type,
        text: (p.text ?? "").trim(),
        teamId: p.start?.team?.id ?? "",
        yards: p.statYardage ?? 0,
        touchdown: /touchdown/i.test(type),
        awayScore: p.awayScore ?? 0,
        homeScore: p.homeScore ?? 0,
        wallclock: p.wallclock ?? null,
      });
    }
  }
  return plays;
}

export async function getGameSummary(eventId: string): Promise<GameSummary | null> {
  if (!/^\d+$/.test(eventId)) return null;
  let raw: RawSummary;
  try {
    raw = await espnFetch<RawSummary>(`/summary?event=${eventId}`, 0);
  } catch (e) {
    if (e instanceof EspnError && /\((400|404)\)/.test(e.message)) return null;
    throw e;
  }
  const comp = raw.header?.competitions?.[0];
  if (!comp) return null;
  const state = comp.status.type.state;

  const boxFor = (side: "home" | "away"): TeamBox => {
    const c = comp.competitors.find((x) => x.homeAway === side);
    const t = c?.team;
    const team: TeamSide = {
      id: t?.id ?? "",
      abbr: t?.abbreviation ?? "TBD",
      name: t?.name ?? t?.abbreviation ?? "TBD",
      fullName: t?.displayName ?? "To be determined",
      logo: t?.logos?.find((l) => l.rel.includes("dark"))?.href ?? t?.logos?.[0]?.href ?? "",
      color: t?.color ?? "333333",
      score: state === "pre" || c?.score == null ? null : Number(c.score),
      record: c?.record?.find((r) => r.type === "total")?.summary ?? null,
      winner: Boolean(c?.winner),
    };
    const groups = raw.boxscore?.players?.find((p) => p.team.id === team.id)?.statistics ?? [];
    const tables: StatTable[] = groups
      .filter((g) => g.athletes.length > 0)
      .map((g) => ({
        key: g.name,
        title: TABLE_TITLES[g.name] ?? g.name,
        labels: g.labels ?? [],
        totals: g.totals ?? [],
        rows: g.athletes.map((a) => ({
          playerId: a.athlete.id,
          name: a.athlete.displayName,
          jersey: a.athlete.jersey ?? null,
          headshot: a.athlete.headshot?.href ?? null,
          stats: a.stats,
        })),
      }));
    return { team, quarters: (c?.linescores ?? []).map((l) => l.displayValue), tables };
  };

  const away = boxFor("away");
  const home = boxFor("home");

  const statsFor = (teamId: string) =>
    raw.boxscore?.teams?.find((t) => t.team.id === teamId)?.statistics ?? [];
  const awayStats = statsFor(away.team.id);
  const homeStats = statsFor(home.team.id);
  const teamStats =
    state === "pre"
      ? [] // before kickoff ESPN sends season averages here, not game stats
      : TEAM_STAT_LABELS.flatMap((label) => {
          const a = awayStats.find((s) => s.label === label)?.displayValue;
          const h = homeStats.find((s) => s.label === label)?.displayValue;
          return a != null && h != null ? [{ label, away: a, home: h }] : [];
        });

  const plays = toPlays(raw);
  const playById = new Map(plays.map((p) => [p.id, p]));
  const winProbability: WinPoint[] = (raw.winprobability ?? []).flatMap((w) => {
    const p = playById.get(w.playId);
    if (p && /timeout|end period|end of|two-minute/i.test(p.type)) return []; // not real plays
    return p ? [{ playId: p.id, elapsed: p.elapsed, home: w.homeWinPercentage, quarter: p.quarter, clock: p.clock, text: p.text }] : [];
  });

  return {
    id: eventId,
    date: comp.date,
    state,
    statusText: comp.status.type.shortDetail,
    venue: raw.gameInfo?.venue?.fullName ?? null,
    broadcast: comp.broadcasts?.[0]?.media?.shortName ?? null,
    away,
    home,
    teamStats,
    odds: toOdds(raw.pickcenter?.[0]),
    plays,
    winProbability,
    scoringPlays: (raw.scoringPlays ?? []).map((p) => ({
      id: p.id,
      teamId: p.team?.id ?? "",
      quarter: p.period.number,
      clock: p.clock?.displayValue ?? "",
      type: p.type?.abbreviation ?? "",
      text: p.text,
      awayScore: p.awayScore,
      homeScore: p.homeScore,
    })),
  };
}

// ---------- Players (for search & follow) ----------

export type FantasyPosition = "QB" | "RB" | "WR" | "TE" | "K";
export const FANTASY_POSITIONS: FantasyPosition[] = ["QB", "RB", "WR", "TE", "K"];

export type Player = {
  id: string;
  name: string;
  position: FantasyPosition;
  jersey: string | null;
  headshot: string | null;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamLogo: string;
  injury: string | null; // "Questionable", "Out", "Injured Reserve"...
};

export type TeamInfo = { id: string; abbr: string; name: string; logo: string };

type RawTeamsList = {
  sports: { leagues: { teams: { team: { id: string; abbreviation: string; displayName: string; logos?: { href: string; rel: string[] }[] } }[] }[] }[];
};

type RawRoster = {
  athletes: {
    position: string; // "offense", "defense", "specialTeam", "injuredReserveOrOut", ...
    items: {
      id: string;
      displayName: string;
      jersey?: string;
      headshot?: { href?: string };
      position?: { abbreviation?: string };
      injuries?: { status?: string }[];
    }[];
  }[];
};

const ROSTER_GROUPS = ["offense", "specialTeam", "injuredReserveOrOut"];
const SIX_HOURS = 6 * 60 * 60;

export async function getTeams(): Promise<TeamInfo[]> {
  const raw = await espnFetch<RawTeamsList>("/teams", SIX_HOURS);
  return raw.sports[0].leagues[0].teams
    .map(({ team: t }) => ({
      id: t.id,
      abbr: t.abbreviation,
      name: t.displayName,
      logo: t.logos?.find((l) => l.rel.includes("dark"))?.href ?? t.logos?.[0]?.href ?? "",
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Every fantasy-relevant player (QB/RB/WR/TE/K) on all 32 rosters.
 * Rosters barely change during the day, so ESPN is asked at most every 6 hours.
 */
let playerCache: { at: number; players: Player[] } | null = null;

export async function getAllPlayers(): Promise<Player[]> {
  if (playerCache && Date.now() - playerCache.at < SIX_HOURS * 1000) return playerCache.players;

  const teams = await getTeams();
  const rosters = await Promise.all(
    teams.map((t) =>
      espnFetch<RawRoster>(`/teams/${t.id}/roster`, SIX_HOURS)
        .then((r) => ({ team: t, roster: r }))
        .catch(() => null), // one team failing shouldn't break search for everyone
    ),
  );

  const players: Player[] = [];
  const seen = new Set<string>();
  for (const entry of rosters) {
    if (!entry) continue;
    for (const group of entry.roster.athletes) {
      if (!ROSTER_GROUPS.includes(group.position)) continue;
      for (const a of group.items) {
        let pos = a.position?.abbreviation;
        if (pos === "PK") pos = "K";
        if (pos === "FB") pos = "RB";
        if (!pos || !FANTASY_POSITIONS.includes(pos as FantasyPosition) || seen.has(a.id)) continue;
        seen.add(a.id);
        const injury = a.injuries?.[0]?.status ?? (group.position === "injuredReserveOrOut" ? "Out" : null);
        players.push({
          id: a.id,
          name: a.displayName,
          position: pos as FantasyPosition,
          jersey: a.jersey ?? null,
          headshot: a.headshot?.href ?? null,
          teamId: entry.team.id,
          teamAbbr: entry.team.abbr,
          teamName: entry.team.name,
          teamLogo: entry.team.logo,
          injury,
        });
      }
    }
  }
  if (players.length > 0) playerCache = { at: Date.now(), players };
  return players;
}

/** Lowercase and strip accents/punctuation so "Ja'Marr" matches "jamarr". */
function simplify(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, "");
}

const POSITION_ORDER: Record<FantasyPosition, number> = { QB: 0, RB: 1, WR: 2, TE: 3, K: 4 };

export async function searchPlayers(opts: { q?: string; team?: string; position?: string; limit?: number }) {
  const all = await getAllPlayers();
  const q = simplify(opts.q ?? "").trim();
  const team = opts.team?.toUpperCase();
  const pos = opts.position?.toUpperCase();

  const scored = all.flatMap((p) => {
    if (team && p.teamAbbr !== team) return [];
    if (pos && p.position !== pos) return [];
    if (!q) return [{ p, score: 0 }];
    const name = simplify(p.name);
    // Best: name starts with it; then last name starts with it; then contains it.
    const score = name.startsWith(q) ? 0 : name.split(" ").some((w) => w.startsWith(q)) ? 1 : name.includes(q) ? 2 : -1;
    return score < 0 ? [] : [{ p, score }];
  });

  scored.sort(
    (a, b) =>
      a.score - b.score ||
      POSITION_ORDER[a.p.position] - POSITION_ORDER[b.p.position] ||
      a.p.name.localeCompare(b.p.name),
  );
  return { total: scored.length, players: scored.slice(0, opts.limit ?? 40).map((s) => s.p) };
}

// ---------- My Players: each followed player's game + stats this week ----------

export type MyPlayerGame = {
  id: string;
  state: GameState;
  statusText: string;
  date: string;
  homeAway: "home" | "away";
  opponent: { abbr: string; logo: string };
  teamScore: number | null;
  oppScore: number | null;
  odds: Odds | null;
};

export type MyPlayerResult = {
  playerId: string;
  teamAbbr: string | null; // their team right now (follows the player if traded)
  injury: string | null;
  game: MyPlayerGame | null; // null = no game this week (bye)
  stats: StatLine | null; // null = game hasn't started, or they haven't recorded a stat
};

/** One play by a followed player, for the My Players feed. */
export type FeedItem = {
  id: string;
  playerId: string;
  gameId: string;
  teamAbbr: string;
  quarter: number;
  clock: string;
  text: string;
  role: "pass" | "catch" | "rush" | "fg";
  yards: number;
  touchdown: boolean;
  interception: boolean;
  wallclock: string | null;
};

export type MyPlayersResponse = {
  season: number;
  seasonType: number;
  week: number;
  weekLabel: string;
  weeks: WeekOption[];
  players: MyPlayerResult[];
  feed: FeedItem[]; // newest first
};

const SUFFIXES = new Set(["jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "v"]);
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * ESPN's play text writes players as "J.Jefferson" or "Ja.Chase".
 * Build a pattern that finds a player's name in that style.
 */
function namePattern(fullName: string): string | null {
  const parts = fullName.split(/\s+/).filter((w) => !SUFFIXES.has(w.toLowerCase()));
  if (parts.length < 2) return null;
  const first = parts[0][0];
  const last = parts.slice(1).join(" ");
  return `(?<![A-Za-z.])${escapeRe(first)}[A-Za-z]?\\.\\s?${escapeRe(last)}(?![A-Za-z])`;
}

/** Which plays a player was involved in, and how (passer, catcher, runner, kicker). */
function feedFor(
  plays: Play[],
  player: { id: string; name: string; teamId: string; teamAbbr: string },
  gameId: string,
): FeedItem[] {
  const pat = namePattern(player.name);
  if (!pat) return [];
  const items: FeedItem[] = [];
  for (const p of plays) {
    if (p.teamId !== player.teamId) continue; // only plays where their team had the ball
    if (/no play|two-point/i.test(p.text)) continue; // wiped out by a penalty, or a 2-pt try
    // Drop "(tackled by ...)", "[sacked by ...]" and "X reported in as eligible." notes.
    const clean = p.text
      .replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
      .replace(/[A-Za-z.'\- ]+ reported in as eligible\.?/g, " ")
      .trim();
    let role: FeedItem["role"] | null = null;
    if (/^Pass Reception|^Passing Touchdown|Interception/i.test(p.type)) {
      if (new RegExp(`^${pat} pass`).test(clean)) role = "pass";
      else if (!/interception/i.test(p.type) && new RegExp(`pass\\b[^.]*?\\bto ${pat}`).test(clean)) role = "catch";
    } else if (/^Rush/i.test(p.type)) {
      if (new RegExp(`^${pat}\\b`).test(clean)) role = "rush";
    } else if (/^Field Goal Good/i.test(p.type)) {
      if (new RegExp(`^${pat}\\b`).test(clean)) role = "fg";
    }
    if (!role) continue;
    items.push({
      id: `${p.id}-${player.id}`,
      playerId: player.id,
      gameId,
      teamAbbr: player.teamAbbr,
      quarter: p.quarter,
      clock: p.clock,
      text: p.text.replace(/^\([^)]*\)\s*/, ""),
      role,
      yards: p.yards,
      touchdown: p.touchdown,
      interception: /interception/i.test(p.type),
      wallclock: p.wallclock,
    });
  }
  return items;
}

const toNum = (v: string | undefined) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const splitMadeAtt = (v: string | undefined) => {
  const [made, att] = (v ?? "").split("/").map(toNum);
  return [made ?? 0, att ?? 0];
};

/** Pull one player's numbers out of a team's box score tables. */
function statLineFor(box: TeamBox, playerId: string): StatLine | null {
  const line: StatLine = { ...EMPTY_LINE };
  let found = false;
  for (const table of box.tables) {
    const row = table.rows.find((r) => r.playerId === playerId);
    if (!row) continue;
    found = true;
    const col = (label: string) => row.stats[table.labels.indexOf(label)];
    switch (table.key) {
      case "passing":
        [line.passCmp, line.passAtt] = splitMadeAtt(col("C/ATT"));
        line.passYds = toNum(col("YDS"));
        line.passTD = toNum(col("TD"));
        line.int = toNum(col("INT"));
        break;
      case "rushing":
        line.rushAtt = toNum(col("CAR"));
        line.rushYds = toNum(col("YDS"));
        line.rushTD = toNum(col("TD"));
        break;
      case "receiving":
        line.rec = toNum(col("REC"));
        line.recYds = toNum(col("YDS"));
        line.recTD = toNum(col("TD"));
        line.targets = toNum(col("TGTS"));
        break;
      case "fumbles":
        line.fumLost = toNum(col("LOST"));
        break;
      case "kicking":
        [line.fgMade, line.fgAtt] = splitMadeAtt(col("FG"));
        line.xpMade = splitMadeAtt(col("XP"))[0];
        break;
    }
  }
  return found ? line : null;
}

/**
 * For each followed player: their team's game in the chosen week and their stats so far.
 * `fallbackTeams` is the team saved when they were followed, used only if ESPN's
 * roster lookup fails.
 */
export async function getMyPlayers(
  players: { id: string; team: string | null }[],
  opts: { week?: number; seasonType?: number } = {},
): Promise<MyPlayersResponse> {
  const [board, roster] = await Promise.all([
    getScoreboard(opts),
    getAllPlayers().catch(() => [] as Player[]),
  ]);
  const byId = new Map(roster.map((p) => [p.id, p]));

  // Which game each team plays this week.
  const gameByTeam = new Map<string, Game>();
  for (const g of board.games) {
    gameByTeam.set(g.away.abbr, g);
    gameByTeam.set(g.home.abbr, g);
  }

  // Only download box scores for games that have started and include one of our players.
  const teamFor = (p: { id: string; team: string | null }) => byId.get(p.id)?.teamAbbr ?? p.team;
  const neededGames = new Set<string>();
  for (const p of players) {
    const g = gameByTeam.get(teamFor(p) ?? "");
    if (g && g.state !== "pre") neededGames.add(g.id);
  }
  const summaries = new Map<string, GameSummary>();
  await Promise.all(
    [...neededGames].map(async (id) => {
      const s = await getGameSummary(id).catch(() => null); // one bad game shouldn't break the page
      if (s) summaries.set(id, s);
    }),
  );

  const results: MyPlayerResult[] = players.map((p) => {
    const teamAbbr = teamFor(p);
    const g = teamAbbr ? gameByTeam.get(teamAbbr) : undefined;
    const base = { playerId: p.id, teamAbbr: teamAbbr ?? null, injury: byId.get(p.id)?.injury ?? null };
    if (!g) return { ...base, game: null, stats: null };

    const isHome = g.home.abbr === teamAbbr;
    const us = isHome ? g.home : g.away;
    const them = isHome ? g.away : g.home;
    const summary = summaries.get(g.id);
    const box = summary ? (isHome ? summary.home : summary.away) : null;
    return {
      ...base,
      game: {
        id: g.id,
        state: g.state,
        statusText: g.statusText,
        date: g.date,
        homeAway: isHome ? "home" : "away",
        opponent: { abbr: them.abbr, logo: them.logo },
        teamScore: us.score,
        oppScore: them.score,
        odds: g.odds,
      },
      stats: box ? statLineFor(box, p.id) : null,
    };
  });

  return {
    season: board.season,
    seasonType: board.seasonType,
    week: board.week,
    weekLabel: board.weekLabel,
    weeks: board.weeks,
    players: results,
    feed: buildFeed(players, byId, teamFor, gameByTeam, summaries),
  };
}

function buildFeed(
  players: { id: string; team: string | null }[],
  byId: Map<string, Player>,
  teamFor: (p: { id: string; team: string | null }) => string | null,
  gameByTeam: Map<string, Game>,
  summaries: Map<string, GameSummary>,
): FeedItem[] {
  const feed: FeedItem[] = [];
  for (const p of players) {
    const info = byId.get(p.id);
    const abbr = teamFor(p);
    const g = abbr ? gameByTeam.get(abbr) : undefined;
    const summary = g ? summaries.get(g.id) : undefined;
    if (!info || !g || !summary || !abbr) continue;
    const teamId = g.home.abbr === abbr ? summary.home.team.id : summary.away.team.id;
    feed.push(...feedFor(summary.plays, { id: p.id, name: info.name, teamId, teamAbbr: abbr }, g.id));
  }
  // Newest first. Real-world time when ESPN gives it, otherwise game time.
  feed.sort((a, b) => (b.wallclock ?? "").localeCompare(a.wallclock ?? "") || 0);
  return feed.slice(0, 40);
}
