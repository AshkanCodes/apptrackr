import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";

import { AuthProvider } from "@/features/auth/auth-context";
import { server } from "@/test/msw/server";
import { createTestQueryClient } from "@/test/test-utils";

import { ProtectedRoute } from "./protected-route";
import { PublicOnlyRoute } from "./public-only-route";

const API = "http://localhost:8000";

function renderApp(initialEntry: string) {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthProvider>
          <Routes>
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <div>Board content</div>
                </ProtectedRoute>
              }
            />
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <div>Login page</div>
                </PublicOnlyRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("route guards", () => {
  it("redirects an anonymous visitor away from a protected route to /login", async () => {
    server.use(http.post(`${API}/api/v1/auth/refresh`, () => new HttpResponse(null, { status: 401 })));

    renderApp("/");

    await waitFor(() => expect(screen.getByText("Login page")).toBeInTheDocument());
  });

  it("renders the protected route once the session bootstrap resolves to authenticated", async () => {
    renderApp("/");

    await waitFor(() => expect(screen.getByText("Board content")).toBeInTheDocument());
  });

  it("redirects an authenticated visitor away from the public-only /login route", async () => {
    renderApp("/login");

    await waitFor(() => expect(screen.getByText("Board content")).toBeInTheDocument());
  });

  it("shows an error state (not a login redirect) when /auth/me fails transiently after a valid refresh", async () => {
    server.use(
      http.get(`${API}/api/v1/auth/me`, () =>
        HttpResponse.json(
          { error: { code: "http_error", message: "boom", details: null } },
          { status: 500 }
        )
      )
    );

    renderApp("/");

    await waitFor(() =>
      expect(screen.getByText(/something went wrong checking your session/i)).toBeInTheDocument()
    );
    // Must not have silently treated this as "logged out".
    expect(screen.queryByText("Login page")).not.toBeInTheDocument();
  });
});
