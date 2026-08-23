import { getAccessToken, notifyUnauthorized, setAccessToken } from "../auth/token-store";
import { API_BASE_URL } from "./config";
import { ApiError, type ProblemDetails } from "./errors";

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  // Skip the 401 refresh-and-retry cycle. Used for the auth endpoints
  // themselves (login/logout/refresh), where a 401 means something other
  // than "the access token expired."
  skipAuthRetry?: boolean;
}

// De-duped: several requests can 401 around the same moment (e.g. a page
// firing multiple fetches after the access token expires), and they must
// all share ONE /auth/refresh call, not one each -- concurrent refreshes
// would race the rotation and revoke each other.
let refreshPromise: Promise<string | null> | null = null;

export function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${API_BASE_URL}/auth/refresh`, { method: "POST", credentials: "include" })
      .then(async (res) => {
        if (!res.ok) {
          setAccessToken(null);
          return null;
        }
        const data = (await res.json()) as { accessToken: string };
        setAccessToken(data.accessToken);
        return data.accessToken;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function toApiError(res: Response, path: string): Promise<ApiError> {
  try {
    const problem = (await res.json()) as ProblemDetails;
    return new ApiError(problem);
  } catch {
    return new ApiError({ type: "about:blank", title: res.statusText, status: res.status, instance: path });
  }
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, skipAuthRetry = false } = options;

  const doFetch = (): Promise<Response> => {
    const token = getAccessToken();
    const headers: Record<string, string> = {};
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = `Bearer ${token}`;

    return fetch(`${API_BASE_URL}${path}`, {
      method,
      credentials: "include",
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  let res = await doFetch();

  if (res.status === 401 && !skipAuthRetry) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await doFetch();
    }
    if (res.status === 401) {
      notifyUnauthorized();
    }
  }

  if (!res.ok) {
    throw await toApiError(res, path);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}
