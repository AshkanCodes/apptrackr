// last_activity_at (unlike applied_at) is a real moment in time, written by
// the backend as datetime.now(UTC) whenever an event fires — not a
// calendar-date field. Diffing two instants in epoch milliseconds is
// inherently timezone-agnostic, so this doesn't need the UTC-anchored
// slicing tricks in date-only.ts, just a plain elapsed-time calculation.

/** Whole days elapsed between an ISO datetime and now (default: Date.now()).
 * Clamped to 0 so a just-now timestamp never reads as negative. */
export function daysSince(isoDateTime: string, now: Date = new Date()): number {
  const elapsedMs = now.getTime() - new Date(isoDateTime).getTime();
  return Math.max(0, Math.floor(elapsedMs / (24 * 60 * 60 * 1000)));
}

/** Days elapsed -> a short relative label, e.g. "14d". */
export function formatDaysAgo(days: number): string {
  return `${days}d`;
}
