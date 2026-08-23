import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import { METRIC_NAMES } from "@localfix/shared";
import type { Job } from "bullmq";
import { AlertRulesService } from "../alert-rules/alert-rules.service";
import { PrismaService } from "../prisma/prisma.service";
import { metricValue, trailingBreachDurationS } from "./evaluate-alerts.evaluation";
import type { EvaluateAlertsJobData } from "./evaluate-alerts.types";
import { IS_TEST_ENV, QUEUE_EVALUATE_ALERTS } from "./jobs.constants";

// ROADMAP.md Day 13: evaluate only, log what WOULD fire. Day 14 hand-writes
// the actual INSERT-alert / dedup-cooldown / create-ticket logic here.
@Processor(QUEUE_EVALUATE_ALERTS, { autorun: !IS_TEST_ENV })
export class EvaluateAlertsProcessor extends WorkerHost {
  private readonly logger = new Logger(EvaluateAlertsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly alertRules: AlertRulesService,
  ) {
    super();
  }

  async process(job: Job<EvaluateAlertsJobData>): Promise<void> {
    const { deviceId, organizationId } = job.data;

    const rules = await this.alertRules.resolveForOrg(organizationId);
    const enabledRules = [...rules.values()].filter((rule) => rule.isEnabled);
    if (enabledRules.length === 0) {
      return;
    }

    // One query covering every rule's lookback, instead of one per metric.
    const lookbackS = Math.max(...enabledRules.map((rule) => rule.sustainedS), 0);
    const windowStart = new Date(Date.now() - lookbackS * 1000);
    const readings = await this.prisma.metric.findMany({
      where: { deviceId, collectedAt: { gte: windowStart } },
      orderBy: { collectedAt: "asc" },
      select: { collectedAt: true, cpuPct: true, memPct: true, diskPct: true, latencyMs: true },
    });
    if (readings.length === 0) {
      return;
    }

    for (const metric of METRIC_NAMES) {
      const rule = rules.get(metric);
      if (!rule || !rule.isEnabled) {
        continue;
      }

      const timedReadings = readings.map((row) => ({ collectedAt: row.collectedAt, value: metricValue(row, metric) }));
      const latestValue = timedReadings[timedReadings.length - 1].value;
      if (latestValue === null || latestValue < rule.threshold) {
        continue;
      }

      const sustainedForS = trailingBreachDurationS(timedReadings, rule.threshold);
      if (sustainedForS < rule.sustainedS) {
        continue;
      }

      this.logger.warn(
        `would fire: device=${deviceId} metric=${metric} value=${latestValue} threshold=${rule.threshold} ` +
          `sustainedFor=${sustainedForS}s (need ${rule.sustainedS}s) priority=${rule.priority} ` +
          `rule=${rule.ruleId}${rule.isOverride ? " (org override)" : " (platform default)"}`,
      );
    }
  }
}
