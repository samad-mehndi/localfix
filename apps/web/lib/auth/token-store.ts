// The access token lives here, in a plain module-level variable -- NOT
// localStorage/sessionStorage (ARCHITECTURE.md §2.1: "held in memory").
// A page reload always loses it; AuthProvider re-derives a session via
// the httpOnly refresh cookie on mount. Kept outside React state so the
// non-React fetch client (client.ts) can read/write it without hooks.
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

// Fired when a request's 401-refresh-retry cycle definitively fails (the
// refresh token itself is dead) -- lets AuthProvider drop the session
// from anywhere in the app, not just from code that called refresh
// directly. Registered once by AuthProvider on mount.
type UnauthorizedHandler = () => void;
let onUnauthorized: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  onUnauthorized = handler;
}

export function notifyUnauthorized(): void {
  onUnauthorized?.();
}
