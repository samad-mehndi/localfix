import { Module } from "@nestjs/common";
import { EnvModule } from "./config/env.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { HealthModule } from "./health/health.module";

@Module({
  imports: [EnvModule, PrismaModule, RedisModule, HealthModule],
})
export class AppModule {}
