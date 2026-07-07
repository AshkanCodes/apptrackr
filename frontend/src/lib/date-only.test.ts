import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { formatDateOnly, toDateInputValue } from "./date-only";

describe("date-only helpers", () => {
  // A UTC-negative timezone is exactly the scenario where naive local-time
  // formatting shifts a midnight-UTC date back by one day.
  beforeEach(() => {
    vi.stubEnv("TZ", "America/Los_Angeles");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("toDateInputValue extracts the calendar date without any timezone shift", () => {
    expect(toDateInputValue("2026-07-06T00:00:00Z")).toBe("2026-07-06");
  });

  it("toDateInputValue returns an empty string for null/undefined", () => {
    expect(toDateInputValue(null)).toBe("");
    expect(toDateInputValue(undefined)).toBe("");
  });

  it("formatDateOnly displays the same calendar date the user picked, not the local-shifted one", () => {
    // In America/Los_Angeles (UTC-7/8), naive `new Date(...).toLocaleDateString()`
    // would render this as July 5 — the bug this helper exists to prevent.
    expect(formatDateOnly("2026-07-06T00:00:00Z")).toContain("2026");
    expect(formatDateOnly("2026-07-06T00:00:00Z")).toMatch(/Jul(y)? 6/);
  });

  it("formatDateOnly returns an em dash for null/undefined", () => {
    expect(formatDateOnly(null)).toBe("—");
    expect(formatDateOnly(undefined)).toBe("—");
  });
});
