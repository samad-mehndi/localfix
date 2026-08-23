import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { METRIC_NAMES, type MetricName } from "@localfix/shared";
import { Prisma, type AlertRule } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { toResolvedAlertRule, type ResolvedAlertRule } from "./alert-rules.types";
import type { UpsertAlertRuleDto } from "./dto/upsert-alert-rule.schema";

@Injectable()
export class AlertRulesService {
  constructor(private readonly prisma: PrismaService) {}

  // One row per metric, always -- org override if the org has set one,
  // otherwise the platform default. See idx_alert_rules_org_metric /
  // idx_alert_rules_default_metric for why "at most one per scope per
  // metric" is safe to assume here.
  async listResolved(orgId: string): Promise<ResolvedAlertRule[]> {
    const rows = await this.prisma.alertRule.findMany({
      where: { OR: [{ organizationId: orgId }, { organizationId: null }] },
    });
    return this.resolve(rows, orgId);
  }

  // Same resolution, keyed for O(1) per-metric lookup -- what
  // evaluate-alerts needs.
  async resolveForOrg(orgId: string): Promise<Map<MetricName, ResolvedAlertRule>> {
    const resolved = await this.listResolved(orgId);
    return new Map(resolved.map((rule) => [rule.metric, rule]));
  }

  async upsertOverride(orgId: string, metric: MetricName, dto: UpsertAlertRuleDto): Promise<ResolvedAlertRule> {
    const existing = await this.prisma.alertRule.findFirst({ where: { organizationId: orgId, metric } });

    try {
      const rule = existing
        ? await this.prisma.alertRule.update({ where: { id: existing.id }, data: dto })
        : await this.prisma.alertRule.create({ data: { organizationId: orgId, metric, ...dto } });
      return toResolvedAlertRule(rule, true);
    } catch (error) {
      // idx_alert_rules_org_metric caught a concurrent create for the
      // same (org, metric) that landed between our read and our write --
      // rare (this is a low-traffic admin form, not a hot path) but real,
      // since we don't hold a lock across the two statements. Surface it
      // as a conflict rather than a generic 500.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("This rule was just changed by another request -- reload and try again");
      }
      throw error;
    }
  }

  async deleteOverride(orgId: string, metric: MetricName): Promise<void> {
    const existing = await this.prisma.alertRule.findFirst({ where: { organizationId: orgId, metric } });
    if (!existing) {
      throw new NotFoundException(`No custom rule set for "${metric}" -- already using the platform default`);
    }
    await this.prisma.alertRule.delete({ where: { id: existing.id } });
  }

  private resolve(rows: AlertRule[], orgId: string): ResolvedAlertRule[] {
    return METRIC_NAMES.map((metric) => {
      const override = rows.find((row) => row.organizationId === orgId && row.metric === metric);
      const fallback = rows.find((row) => row.organizationId === null && row.metric === metric);
      const effective = override ?? fallback;
      if (!effective) {
        // Seed data is supposed to guarantee one platform default per
        // metric (prisma/seed.ts) -- this only fires if that's missing.
        throw new Error(`No platform default alert rule for metric "${metric}" -- check prisma/seed.ts`);
      }
      return toResolvedAlertRule(effective, override !== undefined);
    });
  }
}
