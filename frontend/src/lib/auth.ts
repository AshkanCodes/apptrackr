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
