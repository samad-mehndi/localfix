import type { JobsOptions } from "bullmq";

// The isolation specs (organizations/devices/tickets) boot the real
// AppModule end to end, JobsModule included -- without this, their
// `beforeAll` would spin up genuine BullMQ workers against the shared
// dev Postgres/Redis and start mutating real seeded devices mid-test-run
// (confirmed: offline-check flipped 21 seeded devices offline during a
// `pnpm test` pass). Jest sets NODE_ENV=test before any spec file
// imports run, so this is stable by the time these decorators evaluate.
export const IS_TEST_ENV = process.env.NODE_ENV === "test";

export const QUEUE_OFFLINE_CHECK = "offline-check";
export const QUEUE_METRICS_RETENTION = "metrics-retention";
export const QUEUE_EVALUATE_ALERTS = "evaluate-alerts";

// The agent's own heartbeat cadence (agent/cmd/agent/main.go's
// heartbeatInterval). offline-check treats a device as stale after 3
// missed heartbeats -- 3 * 30s = 90s, matching ROADMAP.md Day 12's
// "offline on the dashboard within ~90s" demo.
export const HEARTBEAT_INTERVAL_S = 30;
export const OFFLINE_THRESHOLD_S = HEARTBEAT_INTERVAL_S * 3;
export const OFFLINE_CHECK_REPEAT_MS = 60_000;

export const METRICS_RETENTION_DAYS = 14;
// 03:15 local -- off the top of the hour, and well clear of anything else
// that might run at midnight.
export const METRICS_RETENTION_CRON = "15 3 * * *";

// ARCHITECTURE.md §6: "every worker idempotent, retries with exponential
// backoff, failed jobs kept for inspection." removeOnFail is left at its
// BullMQ default (keep everything) so Bull Board still shows a failure
// after retries are exhausted; removeOnComplete is bounded so a queue
// ticking every 60s forever doesn't grow Redis without limit.
export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: "exponential", delay: 2_000 },
  removeOnComplete: { count: 500, age: 24 * 60 * 60 },
};
