import Link from "next/link";
import { notFound } from "next/navigation";
import GameView from "@/components/GameView";
import { EspnError, getGameSummary, type GameSummary } from "@/lib/espn";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const { id } = await params;
  const game = await getGameSummary(id).catch(() => null);
  return { title: game ? `${game.away.team.abbr} at ${game.home.team.abbr} · GameDay Tracker` : "Game · GameDay Tracker" };
}

export default async function GamePage({ params }: Props) {
  const { id } = await params;
  let game: GameSummary | null = null;
  let error: string | null = null;
  try {
    game = await getGameSummary(id);
    if (!game) notFound();
  } catch (e) {
    if (!(e instanceof EspnError)) throw e;
    error = e.message;
  }

  return (
    <>
      <Link href="/" className="back-link">‹ Scores</Link>
      {game ? (
        <GameView initial={game} />
      ) : (
        <div className="card notice" role="alert">
          <strong>This game isn&apos;t loading right now.</strong>
          <p>{error}</p>
          <Link className="btn" href={`/game/${id}`}>Try again</Link>
        </div>
      )}
    </>
  );
}
