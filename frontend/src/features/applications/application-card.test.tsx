import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/test/test-utils";

import { ApplicationCard } from "./application-card";
import type { ApplicationRead } from "./schemas";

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

describe("ApplicationCard staleness cue", () => {
  it("shows no cue for a terminal-stage card, however stale", () => {
    const app = application({ status: "rejected", last_activity_at: "2026-01-01T00:00:00Z" });
    renderWithProviders(<ApplicationCard application={app} onRequestDelete={vi.fn()} />);

    expect(screen.queryByText(/^\d+d$/)).not.toBeInTheDocument();
  });

  it("shows the red cue for a stale active-stage card", () => {
    const now = new Date("2026-07-21T00:00:00Z");
    vi.useFakeTimers().setSystemTime(now);

    const app = application({ status: "interview", last_activity_at: "2026-07-01T00:00:00Z" });
    renderWithProviders(<ApplicationCard application={app} onRequestDelete={vi.fn()} />);

    const cue = screen.getByText("20d");
    expect(cue).toBeInTheDocument();
    expect(cue).toHaveClass("text-destructive");

    vi.useRealTimers();
  });
});
