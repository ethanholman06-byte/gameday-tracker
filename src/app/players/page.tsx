import PlayerSearch from "./PlayerSearch";
import { getTeams, type TeamInfo } from "@/lib/espn";

export const metadata = { title: "Find players · GameDay Tracker" };

export default async function PlayersPage() {
  let teams: TeamInfo[] = [];
  try {
    teams = await getTeams();
  } catch {
    // The team filter just won't appear; name search still works.
  }
  return (
    <>
      <h1>Find players</h1>
      <p className="lede">Search by name or browse a team, then follow players to track them on My Players.</p>
      <PlayerSearch teams={teams} />
    </>
  );
}
