"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import { supabaseConfigured } from "@/lib/supabase";
import { useAuth } from "./AuthProvider";

/** Shows the page only to logged-in users; everyone else gets a friendly "log in" card. */
export default function RequireLogin({
  message,
  children,
}: {
  message: string;
  children: (session: Session) => React.ReactNode;
}) {
  const { session } = useAuth();
  const pathname = usePathname();

  if (!supabaseConfigured) {
    return <div className="card notice"><strong>Accounts aren&apos;t set up.</strong><p>The Supabase keys are missing.</p></div>;
  }
  if (session === undefined) return <div className="card muted">Loading…</div>;
  if (!session) {
    return (
      <div className="card notice">
        <strong>Log in to see this.</strong>
        <p>{message}</p>
        <div className="row-btns">
          <Link className="btn" href={`/login?next=${encodeURIComponent(pathname)}`}>Log in</Link>
          <Link className="text-btn link-btn" href={`/login?mode=signup&next=${encodeURIComponent(pathname)}`}>Create an account</Link>
        </div>
      </div>
    );
  }
  return <>{children(session)}</>;
}
