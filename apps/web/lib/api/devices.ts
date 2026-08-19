import { apiFetch } from "./client";
import type { DeviceSummary } from "./types";

export function listDevices(orgId: string): Promise<DeviceSummary[]> {
  return apiFetch<DeviceSummary[]>(`/orgs/${orgId}/devices`);
}
