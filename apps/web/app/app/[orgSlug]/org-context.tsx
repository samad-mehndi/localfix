"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { MyOrganization } from "@/lib/api/types";

const CurrentOrgContext = createContext<MyOrganization | null>(null);

export function CurrentOrgProvider({ org, children }: { org: MyOrganization; children: ReactNode }) {
  return <CurrentOrgContext.Provider value={org}>{children}</CurrentOrgContext.Provider>;
}

export function useCurrentOrg(): MyOrganization {
  const org = useContext(CurrentOrgContext);
  if (!org) {
    throw new Error("useCurrentOrg must be used within CurrentOrgProvider");
  }
  return org;
}
