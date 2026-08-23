import { Module } from "@nestjs/common";
import { AlertRulesModule } from "./alert-rules/alert-rules.module";
import { EnvModule } from "./config/env.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { HealthModule } from "./health/health.module";
import { AuthModule } from "./auth/auth.module";
import { DevicesModule } from "./devices/devices.module";
import { IngestModule } from "./ingest/ingest.module";
import { OrganizationsModule } from "./organizations/organizations.module";
import { JobsModule } from "./jobs/jobs.module";
import { S3Module } from "./storage/s3.module";
import { TicketsModule } from "./tickets/tickets.module";
import { WsModule } from "./ws/ws.module";

@Module({
  imports: [
    EnvModule,
    PrismaModule,
    RedisModule,
    S3Module,
    HealthModule,
    AuthModule,
    WsModule,
    AlertRulesModule,
    JobsModule,
    OrganizationsModule,
    DevicesModule,
    TicketsModule,
    IngestModule,
  ],
})
export class AppModule {}
