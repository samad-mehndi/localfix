import { Module } from "@nestjs/common";
import { EnvModule } from "./config/env.module";
import { PrismaModule } from "./prisma/prisma.module";
import { RedisModule } from "./redis/redis.module";
import { HealthModule } from "./health/health.module";
import { AuthModule } from "./auth/auth.module";
import { OrganizationsModule } from "./organizations/organizations.module";

@Module({
  imports: [EnvModule, PrismaModule, RedisModule, HealthModule, AuthModule, OrganizationsModule],
})
export class AppModule {}
