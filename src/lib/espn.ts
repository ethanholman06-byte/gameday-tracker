/**
 * Everything that talks to ESPN lives in this file.
 * ESPN's public feeds are unofficial and can change, so the rest of the app only
 * uses the clean types below. If ESPN changes, this is the only file to fix.
 */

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
    situation?: {
      downDistanceText?: string;
      possession?: string;
      isRedZone?: boolean;
      lastPlay?: { text?: string };
    };
  }[];
};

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
      next: { revalidate: revalidateSeconds },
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
  // Refresh from ESPN at most every 15 seconds; Vercel caches in between.
  const raw = await espnFetch<RawScoreboard>(`/scoreboard${qs ? `?${qs}` : ""}`, 15);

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
export async function getGameSummary(eventId: string): Promise<GameSummary | null> {
  if (!/^\d+$/.test(eventId)) return null;
  let raw: RawSummary;
  try {
    raw = await espnFetch<RawSummary>(`/summary?event=${eventId}`, 15);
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
