import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, OnModuleInit } from "@nestjs/common";
import type { Queue } from "bullmq";
import { OFFLINE_CHECK_REPEAT_MS, QUEUE_OFFLINE_CHECK } from "./jobs.constants";

const SCHEDULER_ID = "offline-check-tick";

@Injectable()
export class OfflineCheckScheduler implements OnModuleInit {
  constructor(@InjectQueue(QUEUE_OFFLINE_CHECK) private readonly queue: Queue) {}

  // upsertJobScheduler keys off (schedulerId, repeat options): calling
  // this again on every app restart with the same arguments updates the
  // existing schedule in place rather than creating a duplicate one, so
  // registering it here (instead of a one-off migration/CLI step) is safe.
  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(SCHEDULER_ID, { every: OFFLINE_CHECK_REPEAT_MS });
  }
}
