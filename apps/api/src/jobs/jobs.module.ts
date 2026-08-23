import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { BullBoardModule } from "@bull-board/nestjs";
import { BullModule } from "@nestjs/bullmq";
import { Module } from "@nestjs/common";
import Redis from "ioredis";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";
import { WsModule } from "../ws/ws.module";
import { EvaluateAlertsProcessor } from "./evaluate-alerts.processor";
import {
  DEFAULT_JOB_OPTIONS,
  QUEUE_EVALUATE_ALERTS,
  QUEUE_METRICS_RETENTION,
  QUEUE_OFFLINE_CHECK,
} from "./jobs.constants";
import { MetricsRetentionProcessor } from "./metrics-retention.processor";
import { MetricsRetentionScheduler } from "./metrics-retention.scheduler";
import { OfflineCheckProcessor } from "./offline-check.processor";
import { OfflineCheckScheduler } from "./offline-check.scheduler";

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
    // Unauthenticated by design -- fine for a locally-run demo, but this
    // would need an auth gate in front of it before ever being deployed
    // anywhere reachable outside localhost.
    BullBoardModule.forRoot({ route: "/admin/queues", adapter: ExpressAdapter }),
    BullModule.registerQueue(
      { name: QUEUE_OFFLINE_CHECK, defaultJobOptions: DEFAULT_JOB_OPTIONS },
      { name: QUEUE_METRICS_RETENTION, defaultJobOptions: DEFAULT_JOB_OPTIONS },
      { name: QUEUE_EVALUATE_ALERTS, defaultJobOptions: DEFAULT_JOB_OPTIONS },
    ),
    BullBoardModule.forFeature(
      { name: QUEUE_OFFLINE_CHECK, adapter: BullMQAdapter },
      { name: QUEUE_METRICS_RETENTION, adapter: BullMQAdapter },
      { name: QUEUE_EVALUATE_ALERTS, adapter: BullMQAdapter },
    ),
    WsModule,
  ],
  providers: [
    OfflineCheckProcessor,
    OfflineCheckScheduler,
    MetricsRetentionProcessor,
    MetricsRetentionScheduler,
    EvaluateAlertsProcessor,
  ],
})
export class JobsModule {}
