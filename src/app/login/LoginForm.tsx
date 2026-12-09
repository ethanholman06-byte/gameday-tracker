"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { checkDisplayName, DISPLAY_NAME_MAX, SCORING_FORMATS, type ScoringFormat } from "@/lib/profile";
import { useAuth } from "@/components/AuthProvider";

/** Turns Supabase's technical errors into plain English. */
function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Wrong email or password.";
  if (m.includes("already registered") || m.includes("already exists")) return "That email already has an account. Log in instead.";
  if (m.includes("password") && m.includes("6")) return "Password must be at least 6 characters.";
  if (m.includes("email") && m.includes("invalid")) return "That email address doesn't look right.";
  if (m.includes("rate limit")) return "Too many tries. Wait a minute and try again.";
  if (m.includes("fetch")) return "Couldn't reach the server. Check your connection.";
  return message;
}

export default function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { session, refreshProfile } = useAuth();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/my-players";

  const [mode, setMode] = useState<"login" | "signup">(params.get("mode") === "signup" ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [format, setFormat] = useState<ScoringFormat>("ppr");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already logged in? Go straight to where they were headed.
  useEffect(() => {
    if (session) router.replace(next);
  }, [session, next, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);

    if (mode === "signup") {
      const nameError = checkDisplayName(displayName);
      if (nameError) return setError(nameError);
      if (password.length < 6) return setError("Password must be at least 6 characters.");
    }

    setBusy(true);
    const { error } =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({
            email: email.trim(),
            password,
            // Saved by the database trigger into the new user's profile row.
            options: { data: { display_name: displayName.trim(), scoring_format: format } },
          });
    setBusy(false);

    if (error) return setError(friendly(error.message));
    await refreshProfile();
    router.replace(next);
  }

  if (!supabaseConfigured) {
    return <div className="card notice"><strong>Accounts aren&apos;t set up.</strong><p>The Supabase keys are missing.</p></div>;
  }

  const isSignup = mode === "signup";
  return (
    <div className="auth-wrap">
      <h1>{isSignup ? "Create your account" : "Welcome back"}</h1>
      <p className="lede">
        {isSignup
          ? "Follow your players and see their fantasy points live."
          : "Log in to see your players."}
      </p>

      <form className="card form" onSubmit={submit} noValidate>
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete={isSignup ? "new-password" : "current-password"}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {isSignup && <span className="hint">At least 6 characters.</span>}
        </label>

        {isSignup && (
          <>
            <label>
              Display name
              <input
                autoComplete="nickname"
                maxLength={DISPLAY_NAME_MAX}
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>
            <fieldset>
              <legend>Fantasy scoring</legend>
              <div className="choice-row">
                {SCORING_FORMATS.map((f) => (
                  <label key={f.value} className={`choice ${format === f.value ? "on" : ""}`}>
                    <input type="radio" name="format" value={f.value} checked={format === f.value} onChange={() => setFormat(f.value)} />
                    <strong>{f.label}</strong>
                    <span className="hint">{f.hint}</span>
                  </label>
                ))}
              </div>
              <span className="hint">You can change this later in Settings.</span>
            </fieldset>
          </>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <button className="btn full" type="submit" disabled={busy}>
          {busy ? "One moment…" : isSignup ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="switch-mode">
        {isSignup ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          className="link-like"
          onClick={() => {
            setMode(isSignup ? "login" : "signup");
            setError(null);
          }}
        >
          {isSignup ? "Log in" : "Create an account"}
        </button>
      </p>
      <p className="switch-mode"><Link href="/">← Back to scores</Link></p>
    </div>
  );
}
