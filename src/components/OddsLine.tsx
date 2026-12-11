import type { Odds } from "@/lib/espn";

/** "Spread MIN -4.5 · O/U 39.5" — the betting line for a game, if ESPN has one. */
export default function OddsLine({ odds, showProvider = false }: { odds: Odds | null; showProvider?: boolean }) {
  if (!odds) return null;
  const spread = odds.spread.toUpperCase() === "EVEN" ? "Even" : odds.spread;
  return (
    <span className="odds" title={odds.provider ? `Betting line from ${odds.provider}` : "Betting line"}>
      <span className="odds-label">Spread</span> {spread}
      {odds.overUnder != null && (
        <>
          <span className="odds-sep" aria-hidden="true">·</span>
          <span className="odds-label">O/U</span> {odds.overUnder}
        </>
      )}
      {showProvider && odds.provider && <span className="odds-provider"> ({odds.provider})</span>}
    </span>
  );
}
