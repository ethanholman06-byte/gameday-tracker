import Link from "next/link";

export default function GameNotFound() {
  return (
    <div className="card notice">
      <strong>We couldn&apos;t find that game.</strong>
      <p>It may have been removed, or the link is wrong.</p>
      <Link className="btn" href="/">Back to scores</Link>
    </div>
  );
}
