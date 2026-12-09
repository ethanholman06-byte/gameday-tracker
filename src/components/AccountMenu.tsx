"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";

export default function AccountMenu() {
  const { session, profile, signOut } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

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
    <div className="account">
      <Link href="/settings" className="account-name" title="Settings">
        <span className="avatar" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
        <span className="account-label">{name}</span>
      </Link>
      <button
        className="text-btn"
        onClick={async () => {
          await signOut();
          router.push("/");
        }}
      >
        Log out
      </button>
    </div>
  );
}
