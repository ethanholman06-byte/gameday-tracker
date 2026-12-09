import { Suspense } from "react";
import LoginForm from "./LoginForm";

export const metadata = { title: "Log in · GameDay Tracker" };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="card muted">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
