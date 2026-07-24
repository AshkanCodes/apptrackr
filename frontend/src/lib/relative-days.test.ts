import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { daysSince, formatDaysAgo } from "./relative-days";

describe("relative-days helpers", () => {
  // Elapsed-ms diffing is timezone-agnostic by construction, but we stub a
  // UTC-negative timezone anyway to prove no local-time conversion sneaks in,
  // matching the convention in date-only.test.ts.
  beforeEach(() => {
    vi.stubEnv("TZ", "America/Los_Angeles");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("daysSince computes whole days elapsed", () => {
    const now = new Date("2026-07-21T12:00:00Z");
    expect(daysSince("2026-07-21T00:00:00Z", now)).toBe(0);
    expect(daysSince("2026-07-15T12:00:00Z", now)).toBe(6);
    expect(daysSince("2026-07-14T12:00:00Z", now)).toBe(7);
    expect(daysSince("2026-07-01T12:00:00Z", now)).toBe(20);
  });

  it("daysSince clamps future timestamps to 0", () => {
    const now = new Date("2026-07-21T12:00:00Z");
    expect(daysSince("2026-07-22T12:00:00Z", now)).toBe(0);
  });

  it("formatDaysAgo renders a short relative label", () => {
    expect(formatDaysAgo(0)).toBe("0d");
    expect(formatDaysAgo(14)).toBe("14d");
  });
});
