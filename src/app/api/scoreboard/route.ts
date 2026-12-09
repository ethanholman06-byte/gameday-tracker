import { NextResponse, type NextRequest } from "next/server";
import { EspnError, getScoreboard } from "@/lib/espn";

// The scoreboard page calls this every 30 seconds while games are live.
export async function GET(req: NextRequest) {
  const week = Number(req.nextUrl.searchParams.get("week")) || undefined;
  const seasonType = Number(req.nextUrl.searchParams.get("seasontype")) || undefined;
  try {
    const data = await getScoreboard({ week, seasonType });
    return NextResponse.json(data, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } });
  } catch (e) {
    const message = e instanceof EspnError ? e.message : "Something went wrong loading scores.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
