"use client";

import { TICKET_PRIORITIES } from "@localfix/shared";
import type { MetricName, TicketPriority } from "@localfix/shared";
import { useState } from "react";
import { PriorityBadge } from "@/components/tickets/priority-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { resetAlertRule, upsertAlertRule } from "@/lib/api/alert-rules";
import { ApiError } from "@/lib/api/errors";
import type { ResolvedAlertRule } from "@/lib/api/types";

const METRIC_LABELS: Record<MetricName, string> = {
  cpu_pct: "CPU",
  mem_pct: "Memory",
  disk_pct: "Disk",
  latency_ms: "Latency",
};

const METRIC_UNITS: Record<MetricName, string> = {
  cpu_pct: "%",
  mem_pct: "%",
  disk_pct: "%",
  latency_ms: "ms",
};

const PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export function AlertRuleRow({
  orgId,
  rule,
  onChange,
}: {
  orgId: string;
  rule: ResolvedAlertRule;
  onChange: () => Promise<void>;
}) {
  const [threshold, setThreshold] = useState(String(rule.threshold));
  const [sustainedS, setSustainedS] = useState(String(rule.sustainedS));
  const [cooldownS, setCooldownS] = useState(String(rule.cooldownS));
  const [priority, setPriority] = useState<TicketPriority>(rule.priority);
  const [isEnabled, setIsEnabled] = useState(rule.isEnabled);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const dirty =
    Number(threshold) !== rule.threshold ||
    Number(sustainedS) !== rule.sustainedS ||
    Number(cooldownS) !== rule.cooldownS ||
    priority !== rule.priority ||
    isEnabled !== rule.isEnabled;

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await upsertAlertRule(orgId, rule.metric, {
        threshold: Number(threshold),
        sustainedS: Number(sustainedS),
        cooldownS: Number(cooldownS),
        priority,
        isEnabled,
      });
      await onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleReset() {
    setError(null);
    setSaving(true);
    try {
      await resetAlertRule(orgId, rule.metric);
      await onChange();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reset. Please try again.");
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">{METRIC_LABELS[rule.metric]}</span>
          {rule.isOverride ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">Custom</span>
          ) : (
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">Default</span>
          )}
        </div>
        <PriorityBadge priority={rule.priority} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${rule.metric}-threshold`}>Threshold ({METRIC_UNITS[rule.metric]})</Label>
          <Input
            id={`${rule.metric}-threshold`}
            type="number"
            value={threshold}
            onChange={(e) => setThreshold(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${rule.metric}-sustained`}>Sustained (s)</Label>
          <Input
            id={`${rule.metric}-sustained`}
            type="number"
            min={0}
            value={sustainedS}
            onChange={(e) => setSustainedS(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Priority</Label>
          <Select value={priority} onValueChange={(value) => setPriority(value as TicketPriority)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TICKET_PRIORITIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${rule.metric}-cooldown`}>Cooldown (s)</Label>
          <Input
            id={`${rule.metric}-cooldown`}
            type="number"
            min={0}
            value={cooldownS}
            onChange={(e) => setCooldownS(e.target.value)}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="size-4 rounded border-input"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
          />
          Enabled
        </label>

        <div className="flex items-center gap-2">
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          {rule.isOverride ? (
            <Button type="button" variant="outline" size="sm" onClick={handleReset} disabled={saving}>
              Reset to default
            </Button>
          ) : null}
          <Button type="button" size="sm" onClick={handleSave} disabled={saving || !dirty}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>
    </div>
  );
}
