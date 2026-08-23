import type { AlertRule } from "@prisma/client";

export interface ResolvedAlertRule {
  ruleId: string;
  metric: AlertRule["metric"];
  threshold: number;
  sustainedS: number;
  priority: AlertRule["priority"];
  cooldownS: number;
  isEnabled: boolean;
  // true if this org has its own rule for the metric; false if it's
  // falling back to the platform default (organizationId IS NULL).
  isOverride: boolean;
}

export function toResolvedAlertRule(rule: AlertRule, isOverride: boolean): ResolvedAlertRule {
  return {
    ruleId: rule.id,
    metric: rule.metric,
    threshold: rule.threshold,
    sustainedS: rule.sustainedS,
    priority: rule.priority,
    cooldownS: rule.cooldownS,
    isEnabled: rule.isEnabled,
    isOverride,
  };
}
