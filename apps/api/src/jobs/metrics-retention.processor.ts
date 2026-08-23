import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { PrismaService } from "../prisma/prisma.service";
import { IS_TEST_ENV, METRICS_RETENTION_DAYS, QUEUE_METRICS_RETENTION } from "./jobs.constants";

@Processor(QUEUE_METRICS_RETENTION, { autorun: !IS_TEST_ENV })
export class MetricsRetentionProcessor extends WorkerHost {
  private readonly logger = new Logger(MetricsRetentionProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  // Idempotent by construction: DELETE ... WHERE collected_at < cutoff
  // just deletes zero rows on a second run against the same (or a
  // slightly later) cutoff.
  async process(_job: Job): Promise<void> {
    const cutoff = new Date(Date.now() - METRICS_RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const { count } = await this.prisma.metric.deleteMany({ where: { collectedAt: { lt: cutoff } } });
    this.logger.log(`deleted ${count} metric row(s) older than ${METRICS_RETENTION_DAYS}d`);
  }
}
