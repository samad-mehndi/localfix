import { Module } from "@nestjs/common";
import { AlertRulesModule } from "../alert-rules/alert-rules.module";
import { WsModule } from "../ws/ws.module";
import { EvaluateAlertsProcessor } from "./evaluate-alerts.processor";
import { MetricsRetentionProcessor } from "./metrics-retention.processor";
import { MetricsRetentionScheduler } from "./metrics-retention.scheduler";
import { OfflineCheckProcessor } from "./offline-check.processor";
import { OfflineCheckScheduler } from "./offline-check.scheduler";
import { QueuesModule } from "./queues.module";

@Module({
  imports: [QueuesModule, WsModule, AlertRulesModule],
  providers: [
    OfflineCheckProcessor,
    OfflineCheckScheduler,
    MetricsRetentionProcessor,
    MetricsRetentionScheduler,
    EvaluateAlertsProcessor,
  ],
})
export class JobsModule {}
