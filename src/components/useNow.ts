"use client";

import { useEffect, useState } from "react";

/**
 * The current time, updated every 30 seconds.
 * Pages use it to notice when kickoff gets close, so auto-refresh turns on by itself
 * even if the page was opened long before the game started.
 */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}
