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
