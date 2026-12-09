import { NextResponse, type NextRequest } from "next/server";
import { EspnError, getGameSummary } from "@/lib/espn";

// The game page calls this every 30 seconds while the game is live.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const game = await getGameSummary(id);
    if (!game) return NextResponse.json({ error: "Game not found." }, { status: 404 });
    return NextResponse.json(game, { headers: { "Cache-Control": "public, s-maxage=15, stale-while-revalidate=30" } });
  } catch (e) {
    const message = e instanceof EspnError ? e.message : "Something went wrong loading this game.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
