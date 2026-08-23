import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { IS_TEST_ENV, QUEUE_EVALUATE_ALERTS } from "./jobs.constants";

// Scaffolding only (ROADMAP.md Day 12) -- the queue, worker, and retry
// policy exist so Day 13 can fill in the actual threshold + sustained_s
// evaluation without any wiring left to do. Nothing enqueues a job here
// yet; Day 13 adds the per-heartbeat enqueue (jobId = deviceId, per
// ARCHITECTURE.md §6, to dedupe bursts) alongside the real logic.
@Processor(QUEUE_EVALUATE_ALERTS, { autorun: !IS_TEST_ENV })
export class EvaluateAlertsProcessor extends WorkerHost {
  private readonly logger = new Logger(EvaluateAlertsProcessor.name);

  async process(job: Job): Promise<void> {
    this.logger.warn(`evaluate-alerts has no evaluation logic yet (Day 13) -- ignoring job ${job.id}`);
  }
}
