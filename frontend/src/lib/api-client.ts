import { getAccessToken, notifySessionExpired, setAccessToken } from "./auth";

const API_BASE_URL = import.meta.env.VITE_API_URL;

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  created_at: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function loginWithGoogle(): void {
  // Full navigation, not fetch — this has to be a real browser redirect to
  // Google, not an XHR call.
  window.location.href = `${API_BASE_URL}/api/v1/auth/google/login`;
}

async function refreshAccessToken(): Promise<string | null> {
  const response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });

  if (!response.ok) {
    setAccessToken(null);
    return null;
  }

  const body = (await response.json()) as { access_token: string };
  setAccessToken(body.access_token);
  return body.access_token;
}

export async function logout(): Promise<void> {
  await fetch(`${API_BASE_URL}/api/v1/auth/logout`, {
    method: "POST",
    credentials: "include",
    headers: { "X-Requested-With": "XMLHttpRequest" },
  });
  setAccessToken(null);
}

/** Silent refresh on app boot — restores an in-memory access token from the
 * httpOnly refresh cookie, if one is still valid. */
export async function bootstrapSession(): Promise<boolean> {
  const token = await refreshAccessToken();
  return token !== null;
}

async function parseErrorBody(response: Response): Promise<{ message: string; code?: string }> {
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    if (body.error?.message) {
      return { message: body.error.message, code: body.error.code };
    }
  } catch {
    // Body wasn't our JSON error envelope — fall through to the generic message.
  }
  return { message: response.statusText || "Request failed" };
}

/**
 * The single authority on session death. Attaches the in-memory access
 * token, and on a 401 tries exactly one silent refresh + retry. notifySessionExpired()
 * fires — and only fires — when that path conclusively shows the refresh
 * cookie itself is dead: either the refresh call came back empty, or a
 * freshly refreshed access token was *still* rejected with a 401 (which
 * rules out "just an expired access token" and means something's wrong with
 * the session itself, not a one-off glitch). Any other failure (a 500, a
 * network error, a 403) is just an ApiError — callers decide what that
 * means for them; it is never treated as "logged out" here.
 *
 * Returns the parsed JSON body (or undefined for a 204) on success, throws
 * ApiError otherwise. Feature-level api.ts modules layer Zod validation on
 * top of the returned JSON.
 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<unknown> {
  const withAuthHeader = (token: string | null): RequestInit => ({
    ...init,
    headers: {
      ...init.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  let response = await fetch(`${API_BASE_URL}${path}`, withAuthHeader(getAccessToken()));

  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await fetch(`${API_BASE_URL}${path}`, withAuthHeader(refreshed));
    }

    if (response.status === 401) {
      notifySessionExpired();
      const { message, code } = await parseErrorBody(response);
      throw new ApiError(401, message, code);
    }
  }

  if (!response.ok) {
    const { message, code } = await parseErrorBody(response);
    throw new ApiError(response.status, message, code);
  }

  if (response.status === 204) {
    return undefined;
  }

  return response.json();
}

/** Thin apiFetch wrapper — deliberately has no opinion about what an error
 * means. That call is auth-context.tsx's to make, since only it knows the
 * difference between "session confirmed dead" and "transient failure". */
export async function getCurrentUser(): Promise<CurrentUser> {
  return (await apiFetch("/api/v1/auth/me")) as CurrentUser;
}
