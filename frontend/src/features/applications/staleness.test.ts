import { describe, expect, it } from "vitest";

import type { ApplicationRead } from "./schemas";
import { getStalenessTier, needsAttention } from "./staleness";

function application(overrides: Partial<ApplicationRead>): ApplicationRead {
  return {
    id: "1",
    user_id: "u1",
    company: "Acme",
    role_title: "Engineer",
    job_url: null,
    location: null,
    source: null,
    salary_range: null,
    notes: null,
    status: "applied",
    applied_at: null,
    last_activity_at: "2026-01-01T00:00:00Z",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

describe("getStalenessTier", () => {
  it("is fresh under 7 days", () => {
    expect(getStalenessTier(0)).toBe("fresh");
    expect(getStalenessTier(6)).toBe("fresh");
  });

  it("is amber from 7 up to 13 days", () => {
    expect(getStalenessTier(7)).toBe("amber");
    expect(getStalenessTier(13)).toBe("amber");
  });

  it("is red from 14 days on", () => {
    expect(getStalenessTier(14)).toBe("red");
    expect(getStalenessTier(90)).toBe("red");
  });
});

describe("needsAttention", () => {
  const now = new Date("2026-07-21T00:00:00Z");

  it("is true for an active-stage application stale 14+ days", () => {
    const app = application({ status: "interview", last_activity_at: "2026-07-01T00:00:00Z" });
    expect(needsAttention(app, now)).toBe(true);
  });

  it("is false for an active-stage application that's still fresh", () => {
    const app = application({ status: "screening", last_activity_at: "2026-07-19T00:00:00Z" });
    expect(needsAttention(app, now)).toBe(false);
  });

  it("is false for terminal/non-active stages regardless of age", () => {
    for (const status of ["wishlist", "offer", "rejected", "ghosted"] as const) {
      const app = application({ status, last_activity_at: "2026-01-01T00:00:00Z" });
      expect(needsAttention(app, now)).toBe(false);
    }
  });
});
