import type { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";

import { applicationKeys } from "@/lib/query-keys";
import { server } from "@/test/msw/server";
import { createTestQueryClient } from "@/test/test-utils";

import { useApplications, useUpdateApplicationStatus } from "./hooks";
import type { ApplicationRead } from "./schemas";

const API = "http://localhost:8000";

function makeWrapper(queryClient: ReturnType<typeof createTestQueryClient>) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  };
}

describe("useUpdateApplicationStatus", () => {
  it("applies the new status optimistically and keeps it after the mutation succeeds", async () => {
    // Stateful mock: a real backend's list endpoint would reflect the
    // mutation too, once onSettled's invalidation triggers a refetch. A
    // static mock would otherwise "roll back" the optimistic update by
    // serving stale data on that refetch, which isn't what production does.
    let currentStatus = "applied";
    server.use(
      http.get(`${API}/api/v1/applications`, () =>
        HttpResponse.json({
          items: [
            {
              id: "11111111-1111-1111-1111-111111111111",
              user_id: "22222222-2222-2222-2222-222222222222",
              company: "Acme",
              role_title: "Engineer",
              job_url: null,
              location: null,
              source: "referral",
              salary_range: null,
              notes: null,
              status: currentStatus,
              applied_at: null,
              last_activity_at: "2026-01-01T00:00:00Z",
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-01-01T00:00:00Z",
            },
          ],
          total: 1,
          limit: 100,
          offset: 0,
        })
      ),
      http.patch(`${API}/api/v1/applications/:id/status`, async ({ request }) => {
        const body = (await request.json()) as { status: string };
        currentStatus = body.status;
        return HttpResponse.json({
          id: "11111111-1111-1111-1111-111111111111",
          user_id: "22222222-2222-2222-2222-222222222222",
          company: "Acme",
          role_title: "Engineer",
          job_url: null,
          location: null,
          source: "referral",
          salary_range: null,
          notes: null,
          status: currentStatus,
          applied_at: null,
          last_activity_at: "2026-01-01T00:00:00Z",
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-01-01T00:00:00Z",
        });
      })
    );

    const queryClient = createTestQueryClient();
    const wrapper = makeWrapper(queryClient);

    const list = renderHook(() => useApplications(), { wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    expect(list.result.current.data?.items[0].status).toBe("applied");

    const mutation = renderHook(() => useUpdateApplicationStatus(), { wrapper });
    mutation.result.current.mutate({ id: "11111111-1111-1111-1111-111111111111", status: "interview" });

    // Optimistic update should be visible immediately, before the mutation
    // has even resolved.
    await waitFor(() => {
      const cached = queryClient.getQueryData<{ items: ApplicationRead[] }>(
        applicationKeys.list()
      );
      expect(cached?.items[0].status).toBe("interview");
    });

    await waitFor(() => expect(mutation.result.current.isSuccess).toBe(true));

    const cached = queryClient.getQueryData<{ items: ApplicationRead[] }>(applicationKeys.list());
    expect(cached?.items[0].status).toBe("interview");
  });

  it("rolls back to the previous status if the server rejects the update", async () => {
    server.use(
      http.patch(`${API}/api/v1/applications/:id/status`, () =>
        HttpResponse.json(
          { error: { code: "http_error", message: "boom", details: null } },
          { status: 500 }
        )
      )
    );

    const queryClient = createTestQueryClient();
    const wrapper = makeWrapper(queryClient);

    const list = renderHook(() => useApplications(), { wrapper });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));

    const mutation = renderHook(() => useUpdateApplicationStatus(), { wrapper });
    mutation.result.current.mutate({ id: "11111111-1111-1111-1111-111111111111", status: "interview" });

    await waitFor(() => expect(mutation.result.current.isError).toBe(true));

    const cached = queryClient.getQueryData<{ items: ApplicationRead[] }>(applicationKeys.list());
    expect(cached?.items[0].status).toBe("applied");
  });
});
