"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertRuleRow } from "@/components/alert-rules/alert-rule-row";
import { listAlertRules } from "@/lib/api/alert-rules";
import { ApiError } from "@/lib/api/errors";
import type { ResolvedAlertRule } from "@/lib/api/types";
import { useCurrentOrg } from "../org-context";

export default function AlertRulesPage() {
  const org = useCurrentOrg();
  const [rules, setRules] = useState<ResolvedAlertRule[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setRules(await listAlertRules(org.id));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load alert rules.");
    }
  }, [org.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Alert rules</h1>
        <p className="text-sm text-muted-foreground">
          A device fires an alert when a metric stays at or above the threshold for the sustained duration. Every
          metric starts on the platform default -- set a custom rule to override it for this organization.
        </p>
      </div>

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : rules === null ? (
        <p className="py-12 text-center text-muted-foreground">Loading…</p>
      ) : (
        <div className="flex flex-col gap-3">
          {rules.map((rule) => (
            // Keyed by ruleId, not metric -- a reset (or first-ever
            // override) swaps which row is in effect, and the row needs a
            // fresh mount to pick up its new starting values instead of
            // keeping stale local edit state from the row it replaced.
            <AlertRuleRow key={rule.ruleId} orgId={org.id} rule={rule} onChange={reload} />
          ))}
        </div>
      )}
    </div>
  );
}
