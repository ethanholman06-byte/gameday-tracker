"use client";

import { useState } from "react";

/** Player headshot, or their initials if ESPN has no photo. */
export default function PlayerAvatar({ name, headshot, size = 44 }: { name: string; headshot: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials = name.split(" ").map((w) => w[0]).slice(0, 2).join("");
  return (
    <span className="player-avatar" style={{ width: size, height: size }}>
      {headshot && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={headshot} alt="" width={size} height={size} loading="lazy" onError={() => setBroken(true)} />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}
