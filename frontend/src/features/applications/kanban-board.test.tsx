import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/test-utils";

import { KanbanBoard } from "./kanban-board";
import type { ApplicationRead } from "./schemas";

const API = "http://localhost:8000";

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

describe("KanbanBoard", () => {
  it("groups fetched applications under their status column", async () => {
    renderWithProviders(<KanbanBoard />);

    await waitFor(() => expect(screen.getByText("Acme")).toBeInTheDocument());
    expect(screen.getByText("Engineer")).toBeInTheDocument();
    expect(screen.getByText("Applied")).toBeInTheDocument();
    expect(screen.getByText("Wishlist")).toBeInTheDocument();
  });

  it("shows an empty state with a call to action when there are no applications", async () => {
    server.use(
      http.get(`${API}/api/v1/applications`, () =>
        HttpResponse.json({ items: [], total: 0, limit: 100, offset: 0 })
      )
    );

    renderWithProviders(<KanbanBoard />);

    await waitFor(() => expect(screen.getByText("No applications yet.")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: /add your first application/i })).toBeInTheDocument();
  });

  it("shows a truncation notice when the server reports more than was fetched", async () => {
    server.use(
      http.get(`${API}/api/v1/applications`, () =>
        HttpResponse.json({
          items: [
            {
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
            },
          ],
          total: 143,
          limit: 100,
          offset: 0,
        })
      )
    );

    renderWithProviders(<KanbanBoard />);

    await waitFor(() =>
      expect(screen.getByText("Showing 1 of 143 applications")).toBeInTheDocument()
    );
  });

  describe("needs attention toggle", () => {
    beforeEach(() => {
      // Fake only Date (not timers) so react-query's internal scheduling and
      // userEvent's async waits still progress on real timers.
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-07-21T00:00:00Z"));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("counts stale active-stage applications and filters the board when toggled", async () => {
      const user = userEvent.setup();

      server.use(
        http.get(`${API}/api/v1/applications`, () =>
          HttpResponse.json({
            items: [
              application({
                id: "stale",
                company: "StaleCo",
                status: "interview",
                last_activity_at: "2026-07-01T00:00:00Z", // 20 days quiet
              }),
              application({
                id: "fresh",
                company: "FreshCo",
                status: "applied",
                last_activity_at: "2026-07-20T00:00:00Z", // 1 day quiet
              }),
              application({
                id: "terminal",
                company: "OldRejectCo",
                status: "rejected",
                last_activity_at: "2026-01-01T00:00:00Z", // stale but terminal
              }),
            ],
            total: 3,
            limit: 100,
            offset: 0,
          })
        )
      );

      renderWithProviders(<KanbanBoard />);

      const toggle = await screen.findByRole("button", { name: "Needs attention (1)" });
      expect(screen.getByText("StaleCo")).toBeInTheDocument();
      expect(screen.getByText("FreshCo")).toBeInTheDocument();
      expect(screen.getByText("OldRejectCo")).toBeInTheDocument();

      await user.click(toggle);

      expect(screen.getByText("StaleCo")).toBeInTheDocument();
      expect(screen.queryByText("FreshCo")).not.toBeInTheDocument();
      expect(screen.queryByText("OldRejectCo")).not.toBeInTheDocument();
    });
  });
});
