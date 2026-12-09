import Link from "next/link";
import ScoreboardView from "@/components/ScoreboardView";
import { EspnError, getScoreboard, type Scoreboard } from "@/lib/espn";

// Always fetch fresh scores (never serve a copy built at deploy time).
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ week?: string; seasontype?: string }> };

export default async function ScoresPage({ searchParams }: Props) {
  const sp = await searchParams;
  const week = Number(sp.week) || undefined;
  const seasonType = Number(sp.seasontype) || undefined;

  let data: Scoreboard | null = null;
  let error: string | null = null;
  try {
    data = await getScoreboard({ week, seasonType });
  } catch (e) {
    error = e instanceof EspnError ? e.message : "Something went wrong loading scores.";
  }

  return (
    <>
      <h1>Scores</h1>
      <p className="lede">Every NFL game, updating live while games are on.</p>
      {data ? (
        <ScoreboardView key={`${data.seasonType}-${data.week}`} initial={data} />
      ) : (
        <div className="card notice" role="alert">
          <strong>Scores aren&apos;t loading right now.</strong>
          <p>{error}</p>
          <Link className="btn" href="/">Try again</Link>
        </div>
      )}
    </>
  );
}
