import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, OnModuleInit } from "@nestjs/common";
import type { Queue } from "bullmq";
import { METRICS_RETENTION_CRON, QUEUE_METRICS_RETENTION } from "./jobs.constants";

const SCHEDULER_ID = "metrics-retention-nightly";

@Injectable()
export class MetricsRetentionScheduler implements OnModuleInit {
  constructor(@InjectQueue(QUEUE_METRICS_RETENTION) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(SCHEDULER_ID, { pattern: METRICS_RETENTION_CRON });
  }
}
