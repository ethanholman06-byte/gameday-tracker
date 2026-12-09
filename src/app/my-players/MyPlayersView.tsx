"use client";

import RequireLogin from "@/components/RequireLogin";
import { SCORING_FORMATS } from "@/lib/profile";
import { useAuth } from "@/components/AuthProvider";

export default function MyPlayersView() {
  const { profile } = useAuth();
  const format = SCORING_FORMATS.find((f) => f.value === profile?.scoring_format)?.label ?? "PPR";
  return (
    <RequireLogin message="Make an account to follow players and see their fantasy points live.">
      {() => (
        <div className="card">
          Following players is coming next. Your points will use <strong>{format}</strong> scoring.
        </div>
      )}
    </RequireLogin>
  );
}
