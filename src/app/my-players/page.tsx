import { Suspense } from "react";
import MyPlayersView from "./MyPlayersView";

export const metadata = { title: "My Players · GameDay Tracker" };

export default function MyPlayersPage() {
  return (
    <>
      <h1>My Players</h1>
      <p className="lede">Every player you follow, with live stats and fantasy points, on one screen.</p>
      <Suspense fallback={<div className="card muted">Loading…</div>}>
        <MyPlayersView />
      </Suspense>
    </>
  );
}
