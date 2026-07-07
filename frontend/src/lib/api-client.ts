import { getAccessToken, setAccessToken } from "./auth";

const API_BASE_URL = import.meta.env.VITE_API_URL;

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
  created_at: string;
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

/** Fetch wrapper: attaches the in-memory access token, and on a 401 tries
 * exactly one silent refresh + retry before giving up. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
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
  }

  return response;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const response = await apiFetch("/api/v1/auth/me");
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as CurrentUser;
}
