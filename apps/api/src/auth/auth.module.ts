import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ENV } from "../config/env.constants";
import type { Env } from "../config/env.schema";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { DeviceApiKeyGuard } from "./guards/device-api-key.guard";
import { OrgGuard } from "./guards/org.guard";
import { OrgOwnerGuard } from "./guards/org-owner.guard";
import { JwtGuard } from "./jwt.guard";
import { RefreshTokenService } from "./refresh-token.service";
import { RolesGuard } from "./roles.guard";

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({ secret: env.JWT_SECRET }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, RefreshTokenService, JwtGuard, RolesGuard, OrgGuard, OrgOwnerGuard, DeviceApiKeyGuard],
  // JwtModule is re-exported alongside the guards -- JwtGuard depends on
  // JwtService, so any module that imports AuthModule just to use JwtGuard
  // needs that dependency resolvable too.
  exports: [JwtModule, JwtGuard, RolesGuard, OrgGuard, OrgOwnerGuard, DeviceApiKeyGuard],
})
export class AuthModule {}
