import { NextResponse, type NextRequest } from "next/server";
import { EspnError, getMyPlayers } from "@/lib/espn";

// /api/my-players?players=3139477:KC,4362628:CIN&week=13&seasontype=2
// Player ids come from the user's follows; the team after ":" is only a backup.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const players = (sp.get("players") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 60)
    .flatMap((s) => {
      const [id, team] = s.split(":");
      return /^\d+$/.test(id) ? [{ id, team: team && /^[A-Z]{2,4}$/.test(team) ? team : null }] : [];
    });
  const week = Number(sp.get("week")) || undefined;
  const seasonType = Number(sp.get("seasontype")) || undefined;
  try {
    const data = await getMyPlayers(players, { week, seasonType });
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } });
  } catch (e) {
    const message = e instanceof EspnError ? e.message : "Something went wrong loading your players.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
