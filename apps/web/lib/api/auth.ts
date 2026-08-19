import { setAccessToken } from "../auth/token-store";
import { apiFetch } from "./client";
import type { MyOrganization, PublicUser } from "./types";

interface LoginResponse {
  accessToken: string;
  user: PublicUser;
}

export async function login(email: string, password: string): Promise<PublicUser> {
  const data = await apiFetch<LoginResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
    skipAuthRetry: true,
  });
  setAccessToken(data.accessToken);
  return data.user;
}

export async function logout(): Promise<void> {
  try {
    await apiFetch<void>("/auth/logout", { method: "POST", skipAuthRetry: true });
  } finally {
    setAccessToken(null);
  }
}

export function getMe(): Promise<PublicUser> {
  return apiFetch<PublicUser>("/auth/me");
}

export function getMyOrganizations(): Promise<MyOrganization[]> {
  return apiFetch<MyOrganization[]>("/auth/me/organizations");
}
