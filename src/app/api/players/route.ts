import { NextResponse, type NextRequest } from "next/server";
import { EspnError, searchPlayers } from "@/lib/espn";

// /api/players?q=mahomes&team=KC&position=QB
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get("q") ?? "").slice(0, 50);
  const team = sp.get("team") ?? undefined;
  const position = sp.get("position") ?? undefined;
  if (!q.trim() && !team) {
    return NextResponse.json({ error: "Type a name or pick a team." }, { status: 400 });
  }
  try {
    const result = await searchPlayers({ q, team, position });
    return NextResponse.json(result, { headers: { "Cache-Control": "public, s-maxage=300" } });
  } catch (e) {
    const message = e instanceof EspnError ? e.message : "Something went wrong searching players.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
