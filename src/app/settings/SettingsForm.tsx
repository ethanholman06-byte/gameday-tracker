"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { checkDisplayName, DISPLAY_NAME_MAX, SCORING_FORMATS, type ScoringFormat } from "@/lib/profile";
import { useAuth } from "@/components/AuthProvider";
import RequireLogin from "@/components/RequireLogin";

export default function SettingsForm() {
  return (
    <RequireLogin message="Settings are saved to your account.">
      {(session) => <Form userId={session.user.id} email={session.user.email ?? ""} />}
    </RequireLogin>
  );
}

function Form({ userId, email }: { userId: string; email: string }) {
  const { profile, refreshProfile, signOut } = useAuth();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [format, setFormat] = useState<ScoringFormat>("ppr");
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Fill the form once the profile has loaded.
  useEffect(() => {
    if (profile && !loaded) {
      setDisplayName(profile.display_name ?? "");
      setFormat(profile.scoring_format);
      setLoaded(true);
    }
  }, [profile, loaded]);

  const dirty = loaded && (displayName.trim() !== (profile?.display_name ?? "") || format !== profile?.scoring_format);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    const nameError = checkDisplayName(displayName);
    if (nameError) return setStatus({ ok: false, text: nameError });

    setBusy(true);
    setStatus(null);
    // upsert = update the row, or create it if this account doesn't have one yet
    const { error } = await supabase.from("profiles").upsert({
      id: userId,
      display_name: displayName.trim(),
      scoring_format: format,
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (error) return setStatus({ ok: false, text: "Couldn't save. Check your connection and try again." });
    await refreshProfile();
    setDisplayName(displayName.trim());
    setStatus({ ok: true, text: "Saved." });
  }

  if (!loaded) return <div className="card muted">Loading your settings…</div>;

  return (
    <div className="stack">
    <form className="card form settings-form" onSubmit={save}>
      <label>
        Email
        <input type="email" value={email} disabled readOnly />
      </label>
      <label>
        Display name
        <input
          autoComplete="nickname"
          maxLength={DISPLAY_NAME_MAX}
          value={displayName}
          onChange={(e) => {
            setDisplayName(e.target.value);
            setStatus(null);
          }}
        />
        <span className="hint">Shown in the header.</span>
      </label>
      <fieldset>
        <legend>Fantasy scoring</legend>
        <div className="choice-row">
          {SCORING_FORMATS.map((f) => (
            <label key={f.value} className={`choice ${format === f.value ? "on" : ""}`}>
              <input
                type="radio"
                name="format"
                value={f.value}
                checked={format === f.value}
                onChange={() => {
                  setFormat(f.value);
                  setStatus(null);
                }}
              />
              <strong>{f.label}</strong>
              <span className="hint">{f.hint}</span>
            </label>
          ))}
        </div>
        <span className="hint">Used for the fantasy points on My Players.</span>
      </fieldset>

      {status && <p className={status.ok ? "form-ok" : "form-error"} role="status">{status.text}</p>}

      <button className="btn full" type="submit" disabled={busy || !dirty}>
        {busy ? "Saving…" : dirty ? "Save changes" : "No changes"}
      </button>
    </form>
    <div className="signout-row">
      <span className="muted small">Logged in as {email}</span>
      <button
        type="button"
        className="text-btn"
        onClick={async () => {
          await signOut();
          router.push("/");
        }}
      >
        Log out
      </button>
    </div>
    </div>
  );
}
