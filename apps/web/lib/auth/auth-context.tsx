"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getMe, getMyOrganizations, login as apiLogin, logout as apiLogout } from "../api/auth";
import { refreshAccessToken } from "../api/client";
import type { MyOrganization, PublicUser } from "../api/types";
import { setAccessToken, setUnauthorizedHandler } from "./token-store";

type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: PublicUser | null;
  organizations: MyOrganization[];
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<PublicUser | null>(null);
  const [organizations, setOrganizations] = useState<MyOrganization[]>([]);

  const dropSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    setOrganizations([]);
    setStatus("unauthenticated");
  }, []);

  const hydrate = useCallback(async () => {
    const [me, orgs] = await Promise.all([getMe(), getMyOrganizations()]);
    setUser(me);
    setOrganizations(orgs);
    setStatus("authenticated");
  }, []);

  // Fires from anywhere in the app (see client.ts) if a request's
  // refresh-and-retry cycle definitively fails -- the refresh token
  // itself is dead, so the session ends regardless of which page
  // triggered it.
  useEffect(() => {
    setUnauthorizedHandler(dropSession);
    return () => setUnauthorizedHandler(null);
  }, [dropSession]);

  // A page reload always loses the in-memory access token -- this is
  // what re-establishes a session from the httpOnly refresh cookie
  // without making the user log in again every time.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await refreshAccessToken();
      if (cancelled) return;
      if (!token) {
        setStatus("unauthenticated");
        return;
      }
      try {
        await hydrate();
      } catch {
        if (!cancelled) setStatus("unauthenticated");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrate]);

  const login = useCallback(
    async (email: string, password: string) => {
      await apiLogin(email, password);
      await hydrate();
    },
    [hydrate],
  );

  const logout = useCallback(async () => {
    await apiLogout();
    dropSession();
  }, [dropSession]);

  return (
    <AuthContext.Provider value={{ status, user, organizations, login, logout }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
