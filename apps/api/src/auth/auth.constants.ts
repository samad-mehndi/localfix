// ARCHITECTURE.md §5.
export const ACCESS_TOKEN_TTL = "15m";
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const REFRESH_COOKIE_NAME = "refresh_token";
// Scoped to /auth so the refresh token is never sent to unrelated routes.
export const REFRESH_COOKIE_PATH = "/auth";
