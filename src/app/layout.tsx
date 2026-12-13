import type { Metadata, Viewport } from "next";
import Link from "next/link";
import AccountMenu from "@/components/AccountMenu";
import { AuthProvider } from "@/components/AuthProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "GameDay Tracker",
  description: "Live NFL scores and a My Players dashboard with live fantasy points.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0d1420",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
        <div className="shell">
          <header className="site-header">
            <Link href="/" className="brand">
              <span className="brand-mark" aria-hidden="true" />
              GameDay Tracker
            </Link>
            <nav aria-label="Main">
              <Link href="/">Scores</Link>
              <Link href="/players">Players</Link>
              <Link href="/my-players">My Players</Link>
              <Link href="/settings">Settings</Link>
            </nav>
            <AccountMenu />
          </header>
          <main>{children}</main>
          <footer className="site-footer">Made for MIS325 · Built with Claude</footer>
        </div>
        </AuthProvider>
      </body>
    </html>
  );
}
