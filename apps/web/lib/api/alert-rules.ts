import type { MetricName, TicketPriority } from "@localfix/shared";
import { apiFetch } from "./client";
import type { ResolvedAlertRule } from "./types";

export function listAlertRules(orgId: string): Promise<ResolvedAlertRule[]> {
  return apiFetch<ResolvedAlertRule[]>(`/orgs/${orgId}/alert-rules`);
}

export interface AlertRuleInput {
  threshold: number;
  sustainedS: number;
  priority: TicketPriority;
  cooldownS: number;
  isEnabled: boolean;
}

export function upsertAlertRule(orgId: string, metric: MetricName, input: AlertRuleInput): Promise<ResolvedAlertRule> {
  return apiFetch<ResolvedAlertRule>(`/orgs/${orgId}/alert-rules/${metric}`, { method: "PUT", body: input });
}

// Reverts the org's override back to the platform default.
export function resetAlertRule(orgId: string, metric: MetricName): Promise<void> {
  return apiFetch<void>(`/orgs/${orgId}/alert-rules/${metric}`, { method: "DELETE" });
}
