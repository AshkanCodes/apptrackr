import { http, HttpResponse } from "msw";

const API = "http://localhost:8000";

export const TEST_USER_ID = "22222222-2222-2222-2222-222222222222";
export const SAMPLE_APPLICATION_ID = "11111111-1111-1111-1111-111111111111";

export const sampleApplication = {
  id: SAMPLE_APPLICATION_ID,
  user_id: TEST_USER_ID,
  company: "Acme",
  role_title: "Engineer",
  job_url: null,
  location: null,
  source: "referral",
  salary_range: null,
  notes: null,
  status: "applied",
  applied_at: null,
  last_activity_at: "2026-01-01T00:00:00Z",
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
};

export const handlers = [
  http.post(`${API}/api/v1/auth/refresh`, () =>
    HttpResponse.json({ access_token: "test-access-token", token_type: "bearer", expires_in: 900 })
  ),
  http.post(`${API}/api/v1/auth/logout`, () => new HttpResponse(null, { status: 204 })),
  http.get(`${API}/api/v1/auth/me`, () =>
    HttpResponse.json({
      id: TEST_USER_ID,
      email: "test@example.com",
      name: "Test User",
      avatar_url: null,
      created_at: "2026-01-01T00:00:00Z",
    })
  ),

  http.get(`${API}/api/v1/applications`, () =>
    HttpResponse.json({ items: [sampleApplication], total: 1, limit: 100, offset: 0 })
  ),
  http.get(`${API}/api/v1/applications/:id`, () =>
    HttpResponse.json({ ...sampleApplication, event_count: 0, latest_prediction: null })
  ),
  http.post(`${API}/api/v1/applications`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(
      { ...sampleApplication, ...body, id: "new-application-id" },
      { status: 201 }
    );
  }),
  http.patch(`${API}/api/v1/applications/:id`, async ({ request, params }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json({ ...sampleApplication, ...body, id: params.id });
  }),
  http.patch(`${API}/api/v1/applications/:id/status`, async ({ request, params }) => {
    const body = (await request.json()) as { status: string };
    return HttpResponse.json({ ...sampleApplication, id: params.id, status: body.status });
  }),
  http.delete(`${API}/api/v1/applications/:id`, () => new HttpResponse(null, { status: 204 })),

  http.get(`${API}/api/v1/applications/:id/events`, () => HttpResponse.json([])),
  http.post(`${API}/api/v1/applications/:id/events`, async ({ request, params }) => {
    const body = (await request.json()) as { event_type: string; payload: unknown };
    return HttpResponse.json(
      {
        id: "event-1",
        application_id: params.id,
        event_type: body.event_type,
        payload: body.payload,
        occurred_at: "2026-01-01T00:00:00Z",
        created_at: "2026-01-01T00:00:00Z",
      },
      { status: 201 }
    );
  }),
];
