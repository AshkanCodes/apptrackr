// Access token lives in memory only — never localStorage — so it can't be
// read by an XSS payload that persists across page loads. Lost on refresh;
// api-client's silent-refresh-on-boot is what restores it.
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

type SessionExpiredHandler = () => void;
let sessionExpiredHandler: SessionExpiredHandler | null = null;

/** AuthProvider registers itself here once, on mount, so non-React code
 * (api-client's apiFetch) has a way to report "the session is truly dead"
 * back into React state without a global event bus. */
export function setSessionExpiredHandler(handler: SessionExpiredHandler | null): void {
  sessionExpiredHandler = handler;
}

/** Called by apiFetch — and only by apiFetch — when a refresh attempt made
 * in response to a 401 comes back empty. That's the single authority for
 * "the user is logged out"; nothing else in the app should make that call. */
export function notifySessionExpired(): void {
  setAccessToken(null);
  sessionExpiredHandler?.();
}
