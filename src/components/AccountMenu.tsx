"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "./AuthProvider";

export default function AccountMenu() {
  const { session, profile } = useAuth();
  const pathname = usePathname();

  if (session === undefined) return <span className="account-slot" aria-hidden="true" />;

  if (!session) {
    if (pathname === "/login") return <span className="account-slot" aria-hidden="true" />;
    return (
      <Link className="btn small-btn" href={`/login?next=${encodeURIComponent(pathname)}`}>
        Log in
      </Link>
    );
  }

  const name = profile?.display_name || session.user.email?.split("@")[0] || "Account";
  return (
    <Link href="/settings" className="account-name" title={`${name} · Settings`} aria-label={`${name}: account settings`}>
      <span className="avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
    </Link>
  );
}
