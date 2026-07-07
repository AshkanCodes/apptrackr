import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/test-utils";

import { KanbanBoard } from "./kanban-board";

const API = "http://localhost:8000";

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
});
