import { daysSince } from "@/lib/relative-days";

import type { ApplicationRead, ApplicationStatus } from "./schemas";

export type StalenessTier = "fresh" | "amber" | "red";

// A "going quiet" cue is meaningless outside the active pipeline: wishlist
// hasn't been applied to yet, offer is a good outcome, and
// rejected/ghosted are terminal.
export const STALE_ELIGIBLE_STATUSES: ApplicationStatus[] = ["applied", "screening", "interview"];

export const AMBER_THRESHOLD_DAYS = 7;
export const RED_THRESHOLD_DAYS = 14;

export function getStalenessTier(days: number): StalenessTier {
  if (days >= RED_THRESHOLD_DAYS) return "red";
  if (days >= AMBER_THRESHOLD_DAYS) return "amber";
  return "fresh";
}

/** True for active-stage applications that have gone quiet for 14+ days —
 * the single definition shared by the per-card cue and the board's
 * "needs attention" toggle/count, so they can't drift apart. */
export function needsAttention(application: ApplicationRead, now?: Date): boolean {
  if (!STALE_ELIGIBLE_STATUSES.includes(application.status)) return false;
  return getStalenessTier(daysSince(application.last_activity_at, now)) === "red";
}
