import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { BullBoardModule } from "@bull-board/nestjs";
import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import Redis from "ioredis";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";
import {
  DEFAULT_JOB_OPTIONS,
  EVALUATE_ALERTS_JOB_OPTIONS,
  QUEUE_EVALUATE_ALERTS,
  QUEUE_METRICS_RETENTION,
  QUEUE_OFFLINE_CHECK,
} from "./jobs.constants";

// The ONE place every queue gets registered. A queue name registered via
// BullModule.registerQueue() a second time in a different module doesn't
// give you a second independent client onto the same queue -- confirmed
// the hard way: doing that for evaluate-alerts (once here, once in
// IngestModule) corrupted its Redis keys (WRONGTYPE errors from Bull
// Board) and silently broke jobId-based dedup. Any module that needs to
// produce or consume a queue imports THIS module instead.
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ENV],
      // A dedicated connection, not the app's shared REDIS_CLIENT --
      // BullMQ's blocking commands can't share a connection with
      // anything else (same reasoning as RedisIoAdapter for socket.io).
      // maxRetriesPerRequest: null is required by BullMQ for any
      // connection used by a Worker/QueueEvents.
      useFactory: (env: Env) => ({
        connection: new Redis(env.REDIS_URL, { maxRetriesPerRequest: null }),
      }),
    }),
    BullModule.registerQueue(
      { name: QUEUE_OFFLINE_CHECK, defaultJobOptions: DEFAULT_JOB_OPTIONS },
      { name: QUEUE_METRICS_RETENTION, defaultJobOptions: DEFAULT_JOB_OPTIONS },
      { name: QUEUE_EVALUATE_ALERTS, defaultJobOptions: EVALUATE_ALERTS_JOB_OPTIONS },
    ),
    // Unauthenticated by design -- fine for a locally-run demo, but this
    // would need an auth gate in front of it before ever being deployed
    // anywhere reachable outside localhost.
    BullBoardModule.forRoot({ route: "/admin/queues", adapter: ExpressAdapter }),
    BullBoardModule.forFeature(
      { name: QUEUE_OFFLINE_CHECK, adapter: BullMQAdapter },
      { name: QUEUE_METRICS_RETENTION, adapter: BullMQAdapter },
      { name: QUEUE_EVALUATE_ALERTS, adapter: BullMQAdapter },
    ),
  ],
  exports: [BullModule],
})
export class QueuesModule {}
