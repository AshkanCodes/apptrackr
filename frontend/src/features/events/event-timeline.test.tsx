import { http, HttpResponse } from "msw";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/test-utils";

import { EventTimeline } from "./event-timeline";

const API = "http://localhost:8000";
const APPLICATION_ID = "11111111-1111-1111-1111-111111111111";

describe("EventTimeline", () => {
  it("shows an empty state when there are no events", async () => {
    renderWithProviders(<EventTimeline applicationId={APPLICATION_ID} />);
    await waitFor(() =>
      expect(screen.getByText("No activity logged yet.")).toBeInTheDocument()
    );
  });

  it("renders a server-generated status_change event with its from/to payload", async () => {
    server.use(
      http.get(`${API}/api/v1/applications/:id/events`, () =>
        HttpResponse.json([
          {
            id: "event-1",
            application_id: APPLICATION_ID,
            event_type: "status_change",
            payload: { from: "applied", to: "interview" },
            occurred_at: "2026-01-02T00:00:00Z",
            created_at: "2026-01-02T00:00:00Z",
          },
        ])
      )
    );

    renderWithProviders(<EventTimeline applicationId={APPLICATION_ID} />);

    await waitFor(() => expect(screen.getByText(/status changed/i)).toBeInTheDocument());
    expect(screen.getByText(/Applied → Interview/)).toBeInTheDocument();
  });

  it("renders a manually-logged note event with its text", async () => {
    server.use(
      http.get(`${API}/api/v1/applications/:id/events`, () =>
        HttpResponse.json([
          {
            id: "event-2",
            application_id: APPLICATION_ID,
            event_type: "note",
            payload: { note: "Recruiter called" },
            occurred_at: "2026-01-02T00:00:00Z",
            created_at: "2026-01-02T00:00:00Z",
          },
        ])
      )
    );

    renderWithProviders(<EventTimeline applicationId={APPLICATION_ID} />);

    await waitFor(() => expect(screen.getByText("Recruiter called")).toBeInTheDocument());
  });
});
