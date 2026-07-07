// applied_at is entered via an HTML <input type="date"> ("YYYY-MM-DD") and
// stored by the backend as midnight UTC ("YYYY-MM-DDT00:00:00Z") — it
// represents a calendar date, not a moment in time. Formatting or reading it
// through local-timezone logic (new Date(...).toLocaleDateString(),
// .getDate(), etc.) can shift the displayed day: midnight UTC renders as the
// previous day in any negative-UTC-offset timezone. Every read/write of a
// date-only field must go through these UTC-anchored helpers instead.

/** ISO datetime ("YYYY-MM-DDT00:00:00Z") -> the exact string an
 * <input type="date"> requires ("YYYY-MM-DD"). Plain slicing, deliberately
 * not routed through a Date object, so there's no local-timezone conversion
 * to go wrong. */
export function toDateInputValue(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return "";
  return isoDateTime.slice(0, 10);
}

/** ISO datetime -> a human-readable date, anchored to UTC so the displayed
 * day always matches what the user originally picked. */
export function formatDateOnly(isoDateTime: string | null | undefined): string {
  if (!isoDateTime) return "—";
  return new Intl.DateTimeFormat(undefined, { timeZone: "UTC", dateStyle: "medium" }).format(
    new Date(isoDateTime)
  );
}
